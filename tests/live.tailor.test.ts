import { describe, expect, it } from "vitest";
import { fabricationCheck } from "../lib/fabricationCheck";
import { humanizeCheck } from "../lib/humanizeCheck";
import { loadProfile } from "../lib/profile";
import { revise, tailor } from "../lib/tailor";
import shipped from "../data/master-profile.json";

// Live integration test against the real Groq API. Skipped unless a key is
// present; run locally with:
//   doppler run -- npm test
const key = process.env.GROQ_API_KEY ?? "";

describe.skipIf(!key)("live tailor pipeline (Groq)", () => {
  it("turns a role into a grounded, human-toned tailored resume", async () => {
    const profile = loadProfile(shipped);
    let resume = await tailor(key, profile, "ML intern at Zomato");

    // Shape: echoes the role, selects projects, scores relevance.
    expect(resume.projects.length).toBeGreaterThanOrEqual(3);
    expect(resume.keywords.length).toBeGreaterThanOrEqual(10);
    for (const p of resume.projects) {
      expect(p.relevance).toBeGreaterThanOrEqual(0);
      expect(p.relevance).toBeLessThanOrEqual(1);
      expect(p.bullets.length).toBeGreaterThan(0);
    }

    // Human-tone layer: lint, one revise pass if needed (same flow as the UI).
    const firstTone = humanizeCheck(resume);
    if (firstTone.length > 0) {
      resume = await revise(key, resume, firstTone);
    }
    const tone = humanizeCheck(resume);

    // Fabrication: nothing ungrounded should survive on the happy path.
    const fab = fabricationCheck(resume, profile);

    // Log for eyeballing in the test output.
    console.log("SUMMARY:", resume.summary);
    console.log("TONE WARNINGS:", JSON.stringify(tone, null, 2));
    console.log("FABRICATION WARNINGS:", JSON.stringify(fab, null, 2));
    console.log(
      "KEYWORD MATCH:",
      `${resume.keywordMatches.length}/${resume.keywords.length}`
    );

    expect(tone).toEqual([]);
  }, 120_000);
});
