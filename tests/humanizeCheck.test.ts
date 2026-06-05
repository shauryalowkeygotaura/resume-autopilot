import { describe, expect, it } from "vitest";
import { humanizeCheck, lintFragment } from "../lib/humanizeCheck";
import { cleanTailoredFixture } from "./fixtures";

describe("humanizeCheck", () => {
  it("passes a clean human-toned resume with zero warnings", () => {
    expect(humanizeCheck(cleanTailoredFixture())).toEqual([]);
  });

  it("flags banned AI vocabulary", () => {
    const r = cleanTailoredFixture();
    r.projects[0].bullets[0].text = "Spearheaded an innovative voice agent rollout";
    const warnings = humanizeCheck(r);
    expect(warnings.some((w) => w.pattern.includes("spearheaded"))).toBe(true);
    expect(warnings[0].location).toBe("projects[0].bullets[0]");
  });

  it("flags em dashes", () => {
    const r = cleanTailoredFixture();
    r.summary = "Built voice agents — they answer calls";
    expect(humanizeCheck(r).some((w) => w.pattern === "em dash")).toBe(true);
  });

  it("flags participial tack-on endings", () => {
    const warnings = lintFragment(
      "x",
      "Built a pipeline that runs nightly, demonstrating strong automation skills"
    );
    expect(warnings.some((w) => w.pattern.includes("tack-on"))).toBe(true);
  });

  it("does not flag a legitimate mid-sentence gerund", () => {
    const warnings = lintFragment("x", "Cut render time by caching images and running jobs in parallel");
    expect(warnings).toEqual([]);
  });

  it("flags rule-of-three overuse across bullets but not a single triad", () => {
    const r = cleanTailoredFixture();
    r.projects[0].bullets[0].text = "Built the scraper, parser, and uploader";
    expect(humanizeCheck(r).some((w) => w.pattern.includes("rule-of-three"))).toBe(false);

    r.projects[0].bullets[1].text = "Wrote the docs, tests, and config";
    r.projects[1].bullets[0].text = "Shipped the site, cron, and rollback";
    expect(humanizeCheck(r).some((w) => w.pattern.includes("rule-of-three"))).toBe(true);
  });

  it("flags filler phrases", () => {
    const warnings = lintFragment("x", "Responsible for managing the deployment process");
    expect(warnings.some((w) => w.pattern.includes("responsible for"))).toBe(true);
  });

  it("flags negative parallelism", () => {
    const warnings = lintFragment("x", "Not only built the agent but also deployed it");
    expect(warnings.some((w) => w.pattern.includes("parallelism"))).toBe(true);
  });

  it("flags curly quotes", () => {
    const warnings = lintFragment("x", "Built the “smart” router");
    expect(warnings.some((w) => w.pattern === "curly quote")).toBe(true);
  });
});
