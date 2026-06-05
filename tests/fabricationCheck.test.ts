import { describe, expect, it } from "vitest";
import { fabricationCheck } from "../lib/fabricationCheck";
import { cleanTailoredFixture, profileFixture } from "./fixtures";

describe("fabricationCheck", () => {
  it("passes a clean grounded output", () => {
    expect(fabricationCheck(cleanTailoredFixture(), profileFixture)).toEqual([]);
  });

  it("catches an injected fake number", () => {
    const r = cleanTailoredFixture();
    r.projects[0].bullets[0].text =
      "Built two voice agents that cut missed calls by 40% for dental clinics";
    const warnings = fabricationCheck(r, profileFixture);
    expect(warnings.some((w) => w.pattern.includes('"40%"'))).toBe(true);
  });

  it("catches an injected fake company", () => {
    const r = cleanTailoredFixture();
    r.projects[0].bullets[0].text = "Built voice agents during an internship at Infosys Bangalore";
    const warnings = fabricationCheck(r, profileFixture);
    expect(warnings.some((w) => w.pattern.includes("Infosys"))).toBe(true);
  });

  it("does not flag nouns that come from the typed role", () => {
    const r = cleanTailoredFixture();
    r.summary = "Student targeting an ML role at Zomato with two live voice agents.";
    const warnings = fabricationCheck(r, profileFixture);
    expect(warnings.filter((w) => w.pattern.includes("Zomato"))).toEqual([]);
  });

  it("does not flag grounded numbers", () => {
    const r = cleanTailoredFixture();
    r.projects[1].bullets[1].text = "Auto-rollback fires at 10% regression";
    const warnings = fabricationCheck(r, profileFixture);
    expect(warnings.filter((w) => w.pattern.includes('"10%"'))).toEqual([]);
  });
});
