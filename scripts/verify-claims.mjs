#!/usr/bin/env node
// Receipts Mode claim verifier. Reads every GitHub PR URL out of the
// evidence maps in data/master-profile.json, asks the public GitHub REST
// API whether each PR is really merged, and writes data/verified-claims.json
// so ResumeView can stamp "merged, verified <date>" into the printed
// Evidence appendix.
//
// Zero cost: unauthenticated REST, a handful of calls, anon limit 60/hr.
// GITHUB_TOKEN is honored when present (e.g. Actions' built-in token or
// `doppler run --`); never hardcode one here.
//
// Fail-soft: a failed check keeps the previous good entry for that URL and
// does not advance the top-level checkedAt, so the next run retries instead
// of caching the failure. Re-runs within 24h are skipped unless --force.
//
// Usage: node scripts/verify-claims.mjs [--force]

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const profilePath = path.join(root, "data", "master-profile.json");
const outPath = path.join(root, "data", "verified-claims.json");

const PR_RE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)$/;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

// Only PR URLs are checkable via the API; other receipts (live demos,
// repos) print in the appendix without a verification stamp.
function prUrls(profile) {
  const maps = [profile.evidence ?? {}, ...(profile.projects ?? []).map((p) => p.evidence ?? {})];
  const urls = new Set();
  for (const map of maps) {
    for (const url of Object.values(map)) {
      if (typeof url === "string" && PR_RE.test(url)) urls.add(url);
    }
  }
  return [...urls];
}

async function checkPr(url) {
  const [, owner, repo, number] = url.match(PR_RE);
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "resume-autopilot-verify-claims",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${number}`, {
    headers,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error("unparseable JSON body");
  }
  if (typeof data?.state !== "string") throw new Error("unexpected response shape");

  return {
    url,
    state: data.state,
    merged: data.merged === true,
    mergedAt: data.merged_at ?? null,
    checkedAt: new Date().toISOString(),
  };
}

async function main() {
  const force = process.argv.includes("--force");

  const profile = readJson(profilePath);
  if (!profile) {
    console.error(`verify-claims: cannot read ${profilePath}`);
    process.exit(1);
  }

  const previous = readJson(outPath) ?? { checkedAt: null, claims: {} };
  if (!force && previous.checkedAt && Date.now() - Date.parse(previous.checkedAt) < MAX_AGE_MS) {
    console.log(
      `verify-claims: last clean check ${previous.checkedAt} is under 24h old, skipping (use --force).`
    );
    return;
  }

  const urls = prUrls(profile);
  if (urls.length === 0) {
    console.log("verify-claims: no GitHub PR URLs found in the profile evidence maps.");
  }

  // Rebuilt from the current profile so removed receipts drop out; a failed
  // check falls back to the previous entry for that URL.
  const claims = {};
  let failures = 0;

  for (const url of urls) {
    try {
      const claim = await checkPr(url);
      claims[url] = claim;
      console.log(`  ${claim.merged ? "MERGED" : claim.state.toUpperCase()}  ${url}`);
      if (!claim.merged && claim.state === "closed") {
        console.error(`  WARNING: ${url} is closed WITHOUT merge. Remove or reword this receipt.`);
      }
    } catch (e) {
      failures++;
      if (previous.claims?.[url]) {
        claims[url] = previous.claims[url];
        console.error(
          `  FAILED  ${url}: ${e instanceof Error ? e.message : e} (keeping check from ${previous.claims[url].checkedAt})`
        );
      } else {
        console.error(`  FAILED  ${url}: ${e instanceof Error ? e.message : e} (no previous check to keep)`);
      }
    }
  }

  const out = {
    checkedAt: failures === 0 ? new Date().toISOString() : previous.checkedAt,
    claims,
  };
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `verify-claims: wrote ${path.relative(root, outPath)} (${Object.keys(claims).length} claims, ${failures} failures)`
  );
  if (failures > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(`verify-claims: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
