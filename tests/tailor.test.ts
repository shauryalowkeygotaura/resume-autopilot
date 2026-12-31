import { afterEach, describe, expect, it, vi } from "vitest";
import { buildReviseMessages, buildTailorMessages, tailor } from "../lib/tailor";
import { BANNED_WORDS } from "../lib/humanizeCheck";
import { cleanTailoredFixture, profileFixture } from "./fixtures";

describe("tailor prompt construction", () => {
  it("puts the static rules block first and the role last (Groq cache prefix)", () => {
    const messages = buildTailorMessages(profileFixture, "ML intern at Zomato");
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("TRUTHFULNESS");
    expect(messages[0].content).toContain("HUMAN TONE");
    // Role only appears in the last message, after the profile.
    expect(messages[0].content).not.toContain("Zomato");
    const user = messages[messages.length - 1].content;
    expect(user.indexOf("MASTER PROFILE")).toBeLessThan(user.indexOf("TARGET ROLE"));
    expect(user).toContain("ML intern at Zomato");
  });

  it("embeds the banned-word list so prompt and lint cannot drift", () => {
    const messages = buildTailorMessages(profileFixture, "x");
    for (const word of ["spearheaded", "leveraging", "passionate", "testament"]) {
      expect(BANNED_WORDS).toContain(word);
      expect(messages[0].content).toContain(word);
    }
  });

  it("never sends contact details to the LLM", () => {
    const messages = buildTailorMessages(profileFixture, "x");
    const all = messages.map((m) => m.content).join("\n");
    expect(all).not.toContain(profileFixture.contact.email);
    expect(all).not.toContain(profileFixture.contact.phone);
  });

  it("revise prompt lists every flagged pattern and keeps the rules block", () => {
    const warnings = [
      { location: "summary", pattern: 'banned word "passionate"', snippet: "passionate builder" },
    ];
    const messages = buildReviseMessages(cleanTailoredFixture(), warnings);
    expect(messages[0].content).toContain("HUMAN TONE");
    expect(messages[1].content).toContain('banned word "passionate"');
    expect(messages[1].content).toContain("Rewrite ONLY the flagged lines");
  });
});

describe("model fallback", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([404, 429])("moves to the next model on %i", async (status) => {
    const tried: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      tried.push(JSON.parse(init.body as string).model);
      return tried.length === 1
        ? new Response("{}", { status })
        : Response.json({ choices: [{ message: { content: JSON.stringify(cleanTailoredFixture()) } }] });
    });
    const resume = await tailor("test-key", profileFixture, "x");
    expect(resume.summary).toBe(cleanTailoredFixture().summary);
    expect(new Set(tried).size).toBe(2);
    expect(tried).toHaveLength(2);
  });
});

describe("stalled Groq", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("gives up with a readable error instead of spinning forever", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason))));
    let outcome = "still waiting";
    tailor("test-key", profileFixture, "x").then(
      () => (outcome = "resolved"),
      (e: Error) => (outcome = e.message),
    );
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(outcome).toMatch(/took too long/i);
  });
});
