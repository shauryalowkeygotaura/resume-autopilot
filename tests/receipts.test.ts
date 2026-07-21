import { describe, expect, it } from "vitest";
import { attachReceipts, buildAppendix } from "../lib/receipts";
import type { MasterProfile, TailoredResume } from "../lib/types";
import { cleanTailoredFixture, profileFixture } from "./fixtures";

// Receipts matching is deliberately conservative: a wrong receipt reads worse
// than none, so these tests pin the "no evidence -> no footnote" default as
// hard as the happy path.

const ASPIRE_18064 = "https://github.com/microsoft/aspire/pull/18064";
const ASPIRE_18067 = "https://github.com/microsoft/aspire/pull/18067";
const ASPIRE_18089 = "https://github.com/microsoft/aspire/pull/18089";
const PYTORCH_178373 = "https://github.com/pytorch/pytorch/pull/178373";
const CLINIC_DEMO = "https://clinic-demo-blond.vercel.app";

function profileWithEvidence(): MasterProfile {
  const p: MasterProfile = structuredClone(profileFixture);
  p.projects[0].evidence = {
    "voice agents dental clinics demo": CLINIC_DEMO,
  };
  p.evidence = {
    "agents live production": CLINIC_DEMO,
  };
  return p;
}

// Mirrors the real Open Source Contributions entry: one bullet naming three
// merged aspire PRs, one naming the open PyTorch PR.
function ossProfile(): MasterProfile {
  const p: MasterProfile = structuredClone(profileFixture);
  p.projects.push({
    name: "Open Source Contributions",
    role: "Contributor",
    stack: ["C#", "Python"],
    bullets: [],
    metrics: {},
    link: "",
    evidence: {
      "aspire PR 18064 merged": ASPIRE_18064,
      "aspire PR 18067 merged": ASPIRE_18067,
      "aspire PR 18089 security fix merged": ASPIRE_18089,
      "PyTorch documentation PR 178373": PYTORCH_178373,
    },
  });
  return p;
}

function ossResume(): TailoredResume {
  const r = cleanTailoredFixture();
  r.projects.push({
    name: "Open Source Contributions",
    role: "Contributor",
    stack: ["C#", "Python"],
    bullets: [
      {
        text: "Authored three pull requests merged into Microsoft's open-source aspire repository (#18064, #18067, #18089), including a security fix",
        relevance: 0.9,
      },
      {
        text: "Contributed a documentation pull request (#178373) to PyTorch through the full review pipeline",
        relevance: 0.7,
      },
    ],
    link: "",
    relevance: 0.9,
  });
  return r;
}

describe("attachReceipts", () => {
  it("attaches nothing when the profile has no evidence maps", () => {
    expect(attachReceipts(cleanTailoredFixture(), profileFixture)).toEqual([]);
  });

  it("attaches project evidence to the bullet that states the claim", () => {
    const receipts = attachReceipts(cleanTailoredFixture(), profileWithEvidence());
    expect(receipts).toContainEqual({
      location: "projects[0].bullets[0]",
      url: CLINIC_DEMO,
      label: "voice agents dental clinics demo",
    });
  });

  it("leaves a bullet with weak keyword overlap unfootnoted", () => {
    // "Designed the call state machine..." shares no content words with the
    // claim key even though its own project has evidence.
    const receipts = attachReceipts(cleanTailoredFixture(), profileWithEvidence());
    expect(receipts.filter((r) => r.location === "projects[0].bullets[1]")).toEqual([]);
  });

  it("never hands another project's receipt to an unrelated bullet", () => {
    // Shorts Factory has no evidence; nothing from Voice Agents or the
    // profile-level pool may leak onto its bullet.
    const receipts = attachReceipts(cleanTailoredFixture(), profileWithEvidence());
    expect(receipts.filter((r) => r.location.startsWith("projects[2]"))).toEqual([]);
  });

  it("matches achievements against profile-level evidence", () => {
    const receipts = attachReceipts(cleanTailoredFixture(), profileWithEvidence());
    expect(receipts).toContainEqual({
      location: "achievements[0]",
      url: CLINIC_DEMO,
      label: "agents live production",
    });
  });

  it("attaches all three merged aspire PRs to the bullet that cites them", () => {
    const receipts = attachReceipts(ossResume(), ossProfile());
    const prBullet = receipts.filter((r) => r.location === "projects[3].bullets[0]");
    expect(prBullet.map((r) => r.url).sort()).toEqual([
      ASPIRE_18064,
      ASPIRE_18067,
      ASPIRE_18089,
    ]);
  });

  it("keeps the PyTorch receipt on the PyTorch bullet only", () => {
    const receipts = attachReceipts(ossResume(), ossProfile());
    const withPytorch = receipts.filter((r) => r.url === PYTORCH_178373);
    expect(withPytorch).toEqual([
      {
        location: "projects[3].bullets[1]",
        url: PYTORCH_178373,
        label: "PyTorch documentation PR 178373",
      },
    ]);
  });

  it("is deterministic across runs", () => {
    const a = attachReceipts(ossResume(), ossProfile());
    const b = attachReceipts(ossResume(), ossProfile());
    expect(a).toEqual(b);
  });

  it("survives trimming: locations index the resume object passed in", () => {
    // Simulate a trim that dropped the first Voice Agents bullet; the receipt
    // must follow the surviving bullet's NEW index, not the original one.
    const r = cleanTailoredFixture();
    r.projects[0].bullets = [r.projects[0].bullets[1]];
    const receipts = attachReceipts(r, profileWithEvidence());
    expect(receipts.filter((x) => x.location.startsWith("projects[0]"))).toEqual([]);
  });
});

describe("buildAppendix", () => {
  it("returns an empty appendix for no receipts", () => {
    expect(buildAppendix([])).toEqual({ entries: [], markersByLocation: {} });
  });

  it("numbers entries in first-citation order and dedupes by URL", () => {
    const appendix = buildAppendix(attachReceipts(ossResume(), ossProfile()));
    const urls = appendix.entries.map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(appendix.entries.map((e) => e.index)).toEqual(
      appendix.entries.map((_, i) => i + 1)
    );
    // The PR bullet carries three markers, the PyTorch bullet exactly one.
    expect(appendix.markersByLocation["projects[3].bullets[0]"]).toHaveLength(3);
    expect(appendix.markersByLocation["projects[3].bullets[1]"]).toHaveLength(1);
  });

  it("reuses one footnote number when two lines cite the same URL", () => {
    const appendix = buildAppendix([
      { location: "projects[0].bullets[0]", url: CLINIC_DEMO, label: "demo" },
      { location: "achievements[0]", url: CLINIC_DEMO, label: "demo again" },
    ]);
    expect(appendix.entries).toHaveLength(1);
    expect(appendix.markersByLocation["projects[0].bullets[0]"]).toEqual([1]);
    expect(appendix.markersByLocation["achievements[0]"]).toEqual([1]);
  });
});
