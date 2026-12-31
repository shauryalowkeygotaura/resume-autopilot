import type { CheckWarning, MasterProfile, TailoredResume } from "./types";
import { BANNED_WORDS } from "./humanizeCheck";

// Groq call, browser-direct via the OpenAI-compatible endpoint. The key comes
// from localStorage (KeysPanel), never from the bundle. Prompt order matters
// for Groq prompt caching: the static rules block sits first, the profile
// (static per user) second, and the role (the only thing that changes between
// calls) last, so the cache prefix matches across calls.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// Tried in order. Groq retires models (404) and caps each one separately (429),
// so either error moves on to the next model.
const MODELS = ["qwen/qwen3.8-27b", "openai/gpt-oss-120b"];
// Per attempt, all models together. A full resume normally takes seconds.
const TIMEOUT_MS = 60_000;

// ---- static rules block (cache prefix, never interpolated) -------------

const RULES = `You tailor a one-page student resume to a target role. You receive a master profile (the only source of facts) and a target role.

OUTPUT: a single JSON object, nothing else, with this exact shape:
{
  "role": "<the target role, echoed>",
  "summary": "<max 2 sentences>",
  "education": [<copied from profile, unchanged>],
  "projects": [{"name","role","stack":[],"bullets":[{"text","relevance":0..1}],"link","relevance":0..1}],
  "skills": ["<flat list, ordered by relevance to the role>"],
  "achievements": ["<selected from profile>"],
  "keywords": ["<15-25 keywords extracted from the role>"],
  "keywordMatches": ["<the subset of keywords actually present in the profile>"]
}

TRUTHFULNESS (hard rule): you reshape, select, reorder, and reframe facts that exist in the profile. You never invent employers, titles, dates, degrees, numbers, or tools. Every number in your output must appear in the profile's metrics or text. If the profile has no number for a claim, write the claim without a number.

SELECTION: pick the 3-5 most relevant projects for the role. Score every project and bullet with a relevance value (0-1) for the role; these drive page-fit trimming later. Rewrite bullets in XYZ form (verb + what + measurable result) using the exact wording of the role description for keywords that genuinely match profile facts. No keyword stuffing.

HUMAN TONE (hard rules, the output must read like a person wrote it):
- Banned words, never use any of these in any form: ${BANNED_WORDS.join(", ")}.
- Use plain verbs real engineers use: built, shipped, wrote, designed, automated, cut, reduced, fixed, debugged, deployed, migrated, scraped, trained, tested, measured, integrated, ran, set up, maintained.
- Never end a bullet with a participial tack-on like ", demonstrating ..." / ", ensuring ..." / ", showcasing ...". State results as the main clause.
- Avoid "X, Y, and Z" triads; a bullet carries one or two concrete facts.
- Prefer "is/has/uses" over "serves as / features / boasts".
- No em dashes, no curly quotes, no emojis, no boldface, no exclamation marks.
- Vary bullet shape: 1-2 bullets per project lead with the artifact or constraint instead of a verb (e.g. "Pipeline runs nightly on a free GitHub Actions cron; ...").
- Summary: max 2 sentences, no adjectives about character (passionate, driven), only shipped facts plus the role's own nouns.`;

// ---- call helpers -------------------------------------------------------

async function groqChat(apiKey: string, messages: { role: string; content: string }[]): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const send = (model: string) =>
    fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
  try {
    let res = await send(MODELS[0]);
    for (const model of MODELS.slice(1)) {
      if (res.status !== 404 && res.status !== 429) break;
      res = await send(model);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Groq ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("Groq returned no content");
    return content;
  } catch (e) {
    if (controller.signal.aborted) throw new Error("Groq took too long to answer. Try again in a minute.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function parseTailored(raw: string): TailoredResume {
  const parsed = JSON.parse(raw) as TailoredResume;
  // Shape guard: enough to render safely; relevance defaults keep trimming sane.
  if (typeof parsed.summary !== "string" || !Array.isArray(parsed.projects)) {
    throw new Error("Tailored output missing summary/projects");
  }
  parsed.education = Array.isArray(parsed.education) ? parsed.education : [];
  parsed.skills = Array.isArray(parsed.skills) ? parsed.skills : [];
  parsed.achievements = Array.isArray(parsed.achievements) ? parsed.achievements : [];
  parsed.keywords = Array.isArray(parsed.keywords) ? parsed.keywords : [];
  parsed.keywordMatches = Array.isArray(parsed.keywordMatches) ? parsed.keywordMatches : [];
  parsed.projects = parsed.projects.map((p) => ({
    ...p,
    relevance: typeof p.relevance === "number" ? p.relevance : 0.5,
    stack: Array.isArray(p.stack) ? p.stack : [],
    bullets: (Array.isArray(p.bullets) ? p.bullets : []).map((b) =>
      typeof b === "string"
        ? { text: b, relevance: 0.5 }
        : { text: b.text ?? "", relevance: typeof b.relevance === "number" ? b.relevance : 0.5 }
    ),
  }));
  return parsed;
}

export function buildTailorMessages(profile: MasterProfile, role: string) {
  // Contact stays local; the LLM neither needs nor receives it. Evidence
  // maps stay out too: receipts attach deterministically after tailoring
  // (lib/receipts.ts), and a model that sees the URLs starts pasting them
  // into bullets.
  const { contact: _contact, evidence: _evidence, ...rest } = profile;
  const profileForLlm = {
    ...rest,
    projects: rest.projects.map(({ evidence: _e, ...p }) => p),
  };
  return [
    { role: "system", content: RULES },
    { role: "user", content: `MASTER PROFILE:\n${JSON.stringify(profileForLlm, null, 2)}\n\nTARGET ROLE:\n${role}` },
  ];
}

export async function tailor(apiKey: string, profile: MasterProfile, role: string): Promise<TailoredResume> {
  const attempt = async () => parseTailored(await groqChat(apiKey, buildTailorMessages(profile, role)));
  try {
    return await attempt();
  } catch {
    // One retry, then surface a clean error (spec Section 9).
    return await attempt();
  }
}

// ---- single auto-revise pass (spec 7b, layer 2) -------------------------

export function buildReviseMessages(resume: TailoredResume, warnings: CheckWarning[]) {
  const flagged = warnings
    .map((w) => `- at ${w.location}: ${w.pattern}${w.snippet ? ` ("...${w.snippet}...")` : ""}`)
    .join("\n");
  return [
    { role: "system", content: RULES },
    {
      role: "user",
      content: `Here is a tailored resume JSON you produced:\n${JSON.stringify(resume, null, 2)}\n\nA lint flagged these AI-sounding patterns:\n${flagged}\n\nRewrite ONLY the flagged lines. Same facts, same approximate length, same JSON shape. Remove every flagged pattern. Return the full corrected JSON object.`,
    },
  ];
}

export async function revise(apiKey: string, resume: TailoredResume, warnings: CheckWarning[]): Promise<TailoredResume> {
  return parseTailored(await groqChat(apiKey, buildReviseMessages(resume, warnings)));
}
