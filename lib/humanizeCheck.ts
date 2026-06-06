import type { CheckWarning, TailoredResume } from "./types";

// Deterministic AI-tell lint (design-spec Section 7b), distilled from the
// humanizer skill / Wikipedia's "Signs of AI writing". No LLM call: a wordlist
// and a handful of regexes. Advisory, like fabricationCheck, but its output
// also drives the single auto-revise Groq pass in tailor.ts.

// Post-2023 AI-frequency vocabulary, resume edition. Lowercase, matched on
// word boundaries against lowercased text. Stems cover inflections
// (spearhead -> spearheaded/spearheading).
export const BANNED_WORDS = [
  "spearhead", "spearheaded", "spearheading",
  "leverage", "leveraged", "leveraging",
  "orchestrate", "orchestrated", "orchestrating",
  "champion", "championed", "championing",
  "hone", "honed", "honing",
  "delve", "delved", "delving",
  "showcase", "showcased", "showcasing",
  "foster", "fostered", "fostering",
  "underscore", "underscored", "underscoring",
  "pivotal", "crucial", "vital", "seamless", "seamlessly", "robust",
  "innovative", "cutting-edge", "dynamic", "passionate", "results-driven",
  "detail-oriented", "synergy", "utilize", "utilized", "utilizing",
  "garner", "garnered", "intricate", "holistic", "comprehensive",
  "transformative", "testament", "tapestry",
  "elevate", "elevated", "elevating",
  "empower", "empowered", "empowering",
  // Merged from the stop-slop skill (hardikpandya/stop-slop), resume-register
  // subset: business jargon + emphasis-crutch adverbs that survive into AI
  // resume prose. "just"/"actually" stay allowed: too common in legitimate
  // technical wording for an auto-revise trigger.
  "navigate", "navigated", "navigating",
  "game-changer", "game-changing",
  "landscape",
  "really", "literally", "genuinely", "honestly", "truly", "deeply",
  "fundamentally", "inherently", "crucially", "importantly", "interestingly",
  "simply",
];

// Participial tack-on endings: ", demonstrating the value of..." appended to
// a bullet to add fake depth. Only these tell-words fire; a legitimate
// gerund like "using" or "running" does not.
const TACKON_WORDS = [
  "demonstrating", "showcasing", "highlighting", "ensuring", "underscoring",
  "emphasizing", "reflecting", "symbolizing", "contributing", "fostering",
  "illustrating", "signaling", "solidifying", "cementing", "resulting",
];

const FILLER_PHRASES = [
  "in order to",
  "responsible for",
  "the ability to",
  "a wide range of",
  "proven track record",
  "at this point in time",
  "due to the fact that",
  // Merged from the stop-slop skill: multi-word fillers an LLM reaches for in
  // summaries ("At its core, I am a builder who...").
  "at its core",
  "it's worth noting",
  "when it comes to",
  "at the end of the day",
  "in a world where",
  "the reality is",
  "deep dive",
  "moving forward",
];

const TACKON_RE = new RegExp(`,\\s+(?:${TACKON_WORDS.join("|")})\\b[^.]*$`, "i");
const TRIAD_RE = /\b[\w-]+, [\w-]+, and [\w-]+\b/;
const NEGATIVE_PARALLELISM_RE = /not (?:only|just|merely)\b.*\bbut\b/i;
const EM_DASH_RE = /—/;
const CURLY_QUOTE_RE = /[‘’“”]/;

const BANNED_RE = new RegExp(`\\b(?:${BANNED_WORDS.join("|")})\\b`, "i");

function snippetAround(text: string, index: number): string {
  const start = Math.max(0, index - 30);
  return text.slice(start, index + 40).trim();
}

// Lint one text fragment. Triads are handled separately (pattern overuse
// across bullets, not a single instance).
export function lintFragment(location: string, text: string): CheckWarning[] {
  const warnings: CheckWarning[] = [];

  const banned = text.match(BANNED_RE);
  if (banned && banned.index !== undefined) {
    warnings.push({
      location,
      pattern: `banned word "${banned[0].toLowerCase()}"`,
      snippet: snippetAround(text, banned.index),
    });
  }

  const emDash = text.match(EM_DASH_RE);
  if (emDash && emDash.index !== undefined) {
    warnings.push({ location, pattern: "em dash", snippet: snippetAround(text, emDash.index) });
  }

  const curly = text.match(CURLY_QUOTE_RE);
  if (curly && curly.index !== undefined) {
    warnings.push({ location, pattern: "curly quote", snippet: snippetAround(text, curly.index) });
  }

  const tackon = text.match(TACKON_RE);
  if (tackon && tackon.index !== undefined) {
    warnings.push({
      location,
      pattern: "participial tack-on ending",
      snippet: snippetAround(text, tackon.index),
    });
  }

  const negPar = text.match(NEGATIVE_PARALLELISM_RE);
  if (negPar && negPar.index !== undefined) {
    warnings.push({
      location,
      pattern: 'negative parallelism ("not only... but")',
      snippet: snippetAround(text, negPar.index),
    });
  }

  const lower = text.toLowerCase();
  for (const phrase of FILLER_PHRASES) {
    const i = lower.indexOf(phrase);
    if (i >= 0) {
      warnings.push({
        location,
        pattern: `filler phrase "${phrase}"`,
        snippet: snippetAround(text, i),
      });
    }
  }

  return warnings;
}

export function humanizeCheck(resume: TailoredResume): CheckWarning[] {
  const warnings: CheckWarning[] = [];
  let triadCount = 0;
  const triadLocations: string[] = [];

  const scan = (location: string, text: string) => {
    warnings.push(...lintFragment(location, text));
    if (TRIAD_RE.test(text)) {
      triadCount++;
      triadLocations.push(location);
    }
  };

  scan("summary", resume.summary);
  resume.projects.forEach((p, pi) => {
    p.bullets.forEach((b, bi) => scan(`projects[${pi}].bullets[${bi}]`, b.text));
  });
  resume.achievements.forEach((a, i) => scan(`achievements[${i}]`, a));

  // A single "X, Y, and Z" is normal English; the AI tell is the pattern
  // repeating. Flag when 3+ fragments each carry a triad.
  if (triadCount >= 3) {
    warnings.push({
      location: triadLocations.join(", "),
      pattern: `rule-of-three overuse (${triadCount} bullets with "X, Y, and Z" triads)`,
      snippet: "",
    });
  }

  return warnings;
}
