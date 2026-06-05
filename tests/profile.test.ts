import { describe, expect, it } from "vitest";
import { validateProfile } from "../lib/profile";
import { profileFixture } from "./fixtures";
import shipped from "../data/master-profile.json";

describe("profile validation", () => {
  it("accepts a valid profile", () => {
    expect(validateProfile(profileFixture).ok).toBe(true);
  });

  it("accepts the shipped master-profile.json", () => {
    const result = validateProfile(shipped);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("rejects a profile with a missing field, pointing at it", () => {
    const broken = JSON.parse(JSON.stringify(profileFixture));
    delete broken.projects[0].name;
    const result = validateProfile(broken);
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("projects[0].name");
  });

  it("rejects non-objects", () => {
    expect(validateProfile(null).ok).toBe(false);
    expect(validateProfile("hi").ok).toBe(false);
  });
});
