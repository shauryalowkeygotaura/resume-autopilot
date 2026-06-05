import { describe, expect, it } from "vitest";
import { maxTrimLevel, trimToLevel } from "../lib/trim";
import { cleanTailoredFixture } from "./fixtures";

describe("page-fit trimming", () => {
  it("level 0 is untrimmed", () => {
    const r = cleanTailoredFixture();
    expect(trimToLevel(r, 0)).toBe(r);
  });

  it("level 1 keeps at most 3 bullets per project, highest relevance, original order", () => {
    const r = cleanTailoredFixture();
    r.projects[0].bullets = [
      { text: "a", relevance: 0.1 },
      { text: "b", relevance: 0.9 },
      { text: "c", relevance: 0.8 },
      { text: "d", relevance: 0.7 },
    ];
    const trimmed = trimToLevel(r, 1);
    expect(trimmed.projects[0].bullets.map((b) => b.text)).toEqual(["b", "c", "d"]);
  });

  it("level 2 drops the least relevant project but never below 2 projects", () => {
    const r = cleanTailoredFixture(); // relevances 0.9, 0.6, 0.4
    const trimmed = trimToLevel(r, 2);
    expect(trimmed.projects.map((p) => p.name)).toEqual(["Voice Agents", "Portfolio"]);

    const floor = trimToLevel(r, 99);
    expect(floor.projects.length).toBe(2);
  });

  it("never trims education, summary, or skills", () => {
    const r = cleanTailoredFixture();
    const trimmed = trimToLevel(r, 99);
    expect(trimmed.education).toEqual(r.education);
    expect(trimmed.summary).toBe(r.summary);
    expect(trimmed.skills).toEqual(r.skills);
  });

  it("maxTrimLevel accounts for droppable projects", () => {
    expect(maxTrimLevel(cleanTailoredFixture())).toBe(2); // 3 projects, floor 2 -> 1 drop + tighten
  });
});
