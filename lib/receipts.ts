import type { MasterProfile, Receipt, TailoredResume } from "./types";
import { normalize } from "./fabricationCheck";

// Receipts Mode: attach a public, checkable artifact (merged PR, live demo)
// to each tailored bullet it backs, rendered as a numbered Evidence appendix
// in the printed resume. Inverse of fabricationCheck: instead of flagging
// claims with no provenance, this attaches provenance to claims that have it.
//
// Design rule: a WRONG receipt reads worse than no receipt, so matching is
// deliberately conservative. Deterministic keyword overlap, no LLM calls:
// a claim key from the profile evidence map attaches to a line only when
// most of its content words appear in that line. Project-scoped evidence is
// tried first and wins outright, so a tie can never hand a bullet another
// project's receipt; profile-level evidence is a fallback only.

const MATCH_THRESHOLD = 0.6; // fraction of claim-key tokens found in the line
const MIN_MATCHED_TOKENS = 2; // one shared word is never enough
const MAX_RECEIPTS_PER_LINE = 3; // "three merged PRs" gets three footnotes

// Words too generic to count as evidence of a match.
const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "but", "by", "for", "from", "had",
  "has", "have", "in", "into", "is", "it", "its", "no", "not", "now", "of",
  "on", "one", "or", "our", "out", "over", "own", "per", "so", "that", "the",
  "this", "to", "two", "via", "was", "were", "with",
]);

function tokenize(s: string): Set<string> {
  const out = new Set<string>();
  for (let t of normalize(s).split(" ")) {
    t = t.replace(/[.%]+$/, ""); // normalize() keeps word-final dots and %
    if (!t || STOPWORDS.has(t)) continue;
    if (t.length > 3 && t.endsWith("s")) t = t.slice(0, -1); // crude singular
    if (STOPWORDS.has(t)) continue;
    if (t.length < 3 && !/\d/.test(t)) continue; // keep short PR-number tokens
    out.add(t);
  }
  return out;
}

interface Candidate {
  label: string;
  url: string;
  tokens: Set<string>;
}

function candidatesFrom(evidence: Record<string, string> | undefined): Candidate[] {
  return Object.entries(evidence ?? {}).map(([label, url]) => ({
    label,
    url,
    tokens: tokenize(label),
  }));
}

// All pool entries whose claim key clears the threshold against the line,
// best score first (stable, so pool order breaks exact ties), capped.
function qualifying(text: string, pool: Candidate[]): Candidate[] {
  const lineTokens = tokenize(text);
  const scored: Array<{ c: Candidate; score: number }> = [];
  for (const c of pool) {
    if (c.tokens.size === 0) continue;
    let matched = 0;
    for (const t of c.tokens) if (lineTokens.has(t)) matched++;
    const score = matched / c.tokens.size;
    if (matched >= MIN_MATCHED_TOKENS && score >= MATCH_THRESHOLD) {
      scored.push({ c, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>(); // same URL may sit in two pools
  const out: Candidate[] = [];
  for (const { c } of scored) {
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    out.push(c);
    if (out.length >= MAX_RECEIPTS_PER_LINE) break;
  }
  return out;
}

// Map every bullet and achievement in the (already trimmed) resume to the
// evidence URLs that back it. Locations use the CheckWarning addressing
// scheme, so callers index against the exact resume object they passed in.
export function attachReceipts(resume: TailoredResume, profile: MasterProfile): Receipt[] {
  const globalPool = candidatesFrom(profile.evidence);
  const poolByProject = new Map<string, Candidate[]>();
  for (const p of profile.projects) {
    poolByProject.set(normalize(p.name), candidatesFrom(p.evidence));
  }
  const allProjectPool = profile.projects.flatMap((p) => candidatesFrom(p.evidence));

  const receipts: Receipt[] = [];
  const push = (location: string, hits: Candidate[]) => {
    for (const h of hits) receipts.push({ location, url: h.url, label: h.label });
  };

  resume.projects.forEach((p, pi) => {
    // TailoredProject.name is copied from the profile, so a normalized
    // lookup finds the owning project's evidence.
    const own = poolByProject.get(normalize(p.name)) ?? [];
    p.bullets.forEach((b, bi) => {
      const hits = own.length > 0 ? qualifying(b.text, own) : [];
      push(
        `projects[${pi}].bullets[${bi}]`,
        hits.length > 0 ? hits : qualifying(b.text, globalPool)
      );
    });
  });

  // Achievements are cross-project summaries, so they may cite anything.
  resume.achievements.forEach((a, i) => {
    push(`achievements[${i}]`, qualifying(a, [...globalPool, ...allProjectPool]));
  });

  return receipts;
}

// ---- appendix numbering --------------------------------------------------

export interface AppendixEntry {
  index: number; // 1-based footnote number
  label: string;
  url: string;
}

export interface Appendix {
  entries: AppendixEntry[]; // in first-citation order, deduped by URL
  markersByLocation: Record<string, number[]>; // location -> footnote numbers
}

export function buildAppendix(receipts: Receipt[]): Appendix {
  const indexByUrl = new Map<string, number>();
  const entries: AppendixEntry[] = [];
  const markersByLocation: Record<string, number[]> = {};

  for (const r of receipts) {
    let index = indexByUrl.get(r.url);
    if (index === undefined) {
      index = entries.length + 1;
      indexByUrl.set(r.url, index);
      entries.push({ index, label: r.label, url: r.url });
    }
    const markers = (markersByLocation[r.location] ??= []);
    if (!markers.includes(index)) markers.push(index);
  }
  for (const markers of Object.values(markersByLocation)) {
    markers.sort((a, b) => a - b);
  }
  return { entries, markersByLocation };
}
