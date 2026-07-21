import type { CheckWarning, MasterProfile, TailoredResume } from "./types";

// Advisory scan: flag any number or capitalized named entity in the tailored
// output whose normalized form is absent from the master profile. Heuristic
// by design; false positives are fine (the user dismisses them). The goal is
// catching an accidental invented "40%" before an interviewer does.

export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^\w\s%.]/g, " ").replace(/\s+/g, " ").trim();
}

// Collect every string and number in the profile into one normalized blob,
// plus a set of individual number tokens.
export function buildGroundTruth(profile: MasterProfile): { blob: string; numbers: Set<string> } {
  const parts: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") parts.push(v);
    else if (typeof v === "number") parts.push(String(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(profile);
  const blob = normalize(parts.join(" \n "));
  const numbers = new Set(blob.match(/\d+(?:\.\d+)?%?/g) ?? []);
  return { blob, numbers };
}

const NUMBER_RE = /\d+(?:\.\d+)?%?/g;
// Two+ consecutive capitalized words mid-text, or one capitalized word that
// is not sentence-initial: likely a named entity (company, product, place).
// Dots are allowed only between alphanumerics (Node.js), never word-final,
// so a match cannot leak across a sentence boundary ("Zomato. Built").
const ENTITY_RE =
  /(?<!^)(?<![.!?]\s)\b[A-Z][a-zA-Z0-9-]*(?:\.[a-zA-Z0-9-]+)*(?:\s+[A-Z][a-zA-Z0-9-]*(?:\.[a-zA-Z0-9-]+)*)*/g;

// Years near the present are usually date framing, not fabricated metrics.
function isPlausibleYear(token: string): boolean {
  const n = Number(token.replace("%", ""));
  return Number.isInteger(n) && n >= 2018 && n <= 2030;
}

export function checkFragment(
  location: string,
  text: string,
  truth: { blob: string; numbers: Set<string> }
): CheckWarning[] {
  const warnings: CheckWarning[] = [];

  for (const m of text.matchAll(NUMBER_RE)) {
    const token = m[0];
    if (isPlausibleYear(token)) continue;
    if (!truth.numbers.has(token.toLowerCase())) {
      warnings.push({
        location,
        pattern: `ungrounded number "${token}"`,
        snippet: text.slice(Math.max(0, (m.index ?? 0) - 30), (m.index ?? 0) + 30).trim(),
      });
    }
  }

  for (const m of text.matchAll(ENTITY_RE)) {
    const entity = normalize(m[0]);
    if (!entity || entity.length < 3) continue;
    if (!truth.blob.includes(entity)) {
      warnings.push({
        location,
        pattern: `ungrounded entity "${m[0]}"`,
        snippet: text.slice(Math.max(0, (m.index ?? 0) - 30), (m.index ?? 0) + 30).trim(),
      });
    }
  }

  return warnings;
}

export function fabricationCheck(resume: TailoredResume, profile: MasterProfile): CheckWarning[] {
  const truth = buildGroundTruth(profile);
  // The target role string is user input, so its nouns are legitimate in the
  // output (e.g. "Zomato" in the summary when applying to Zomato).
  const roleBlob = normalize(resume.role);
  const truthWithRole = { blob: truth.blob + " \n " + roleBlob, numbers: truth.numbers };

  const warnings: CheckWarning[] = [];
  warnings.push(...checkFragment("summary", resume.summary, truthWithRole));
  resume.projects.forEach((p, pi) => {
    p.bullets.forEach((b, bi) =>
      warnings.push(...checkFragment(`projects[${pi}].bullets[${bi}]`, b.text, truthWithRole))
    );
  });
  resume.achievements.forEach((a, i) =>
    warnings.push(...checkFragment(`achievements[${i}]`, a, truthWithRole))
  );
  return warnings;
}
