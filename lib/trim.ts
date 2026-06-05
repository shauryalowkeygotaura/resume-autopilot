import type { TailoredResume } from "./types";

// Deterministic page-fit trimming (design-spec Section 6). No second LLM
// call: relevance scores from the tailor drive everything. ResumeView owns
// the MEASUREMENT (rendered height vs one printed page) and calls this with
// an increasing level until the content fits or levels are exhausted.
//
// Level 0: untrimmed.
// Level 1: within each project keep only its top-3 bullets by relevance.
// Level 2+: additionally drop whole projects in ascending relevance order
//           (level 2 drops the least relevant project, level 3 the two least
//           relevant, ...), never going below MIN_PROJECTS. Education,
//           Contact, summary, and skills are never trimmed.

export const MIN_PROJECTS = 2;
const BULLETS_PER_PROJECT = 3;

export function maxTrimLevel(resume: TailoredResume): number {
  return 1 + Math.max(0, resume.projects.length - MIN_PROJECTS);
}

export function trimToLevel(resume: TailoredResume, level: number): TailoredResume {
  if (level <= 0) return resume;

  // Level 1: tighten bullets, preserving original bullet order.
  let projects = resume.projects.map((p) => {
    const keep = new Set(
      [...p.bullets]
        .map((b, i) => ({ i, r: b.relevance }))
        .sort((a, b) => b.r - a.r)
        .slice(0, BULLETS_PER_PROJECT)
        .map((x) => x.i)
    );
    return { ...p, bullets: p.bullets.filter((_, i) => keep.has(i)) };
  });

  // Level 2+: drop whole projects, least relevant first, keep display order.
  const drops = Math.min(level - 1, Math.max(0, projects.length - MIN_PROJECTS));
  if (drops > 0) {
    const dropped = new Set(
      [...projects]
        .map((p, i) => ({ i, r: p.relevance }))
        .sort((a, b) => a.r - b.r)
        .slice(0, drops)
        .map((x) => x.i)
    );
    projects = projects.filter((_, i) => !dropped.has(i));
  }

  return { ...resume, projects };
}
