"use client";

import { useLayoutEffect, useRef, useState } from "react";
import verifiedClaimsJson from "@/data/verified-claims.json";
import { attachReceipts, buildAppendix } from "@/lib/receipts";
import type { Contact, MasterProfile, TailoredResume, VerifiedClaims } from "@/lib/types";
import { maxTrimLevel, trimToLevel } from "@/lib/trim";

// One-page ATS-safe layout: single column, no tables, no graphics, standard
// headers, Education first (student strongest credential), Projects leading
// the body. Owns page-fit trimming: measures rendered height and raises the
// trim level until the sheet fits one printed page (10in content height at
// 0.5in margins on Letter).
//
// Receipts Mode: bullets and achievements backed by a public artifact get a
// superscript footnote pointing at a print-visible Evidence appendix. The
// appendix lives inside .resume-sheet, so its height is part of the same
// page-fit measurement, and receipts are recomputed from the TRIMMED resume
// so footnote indices always match what is actually on the page.

const PAGE_HEIGHT_IN = 10;

// Baked at build time by scripts/verify-claims.mjs (public GitHub REST API).
const verifiedClaims = verifiedClaimsJson as VerifiedClaims;

// PR receipts get a "verified <date>" stamp; other receipts (live demos,
// repos) are checkable by clicking, so they print without one.
function verificationStamp(url: string): string {
  const claim = verifiedClaims.claims[url];
  if (!claim) return "";
  const date = claim.checkedAt.slice(0, 10);
  if (claim.merged) return `; merged, verified ${date}`;
  if (claim.state === "open") return `; open PR, verified ${date}`;
  return `; ${claim.state} unmerged, verified ${date}`;
}

interface Props {
  resume: TailoredResume;
  contact: Contact;
  profile: MasterProfile;
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-3 mb-1 border-b border-neutral-400 pb-0.5 text-[11pt] font-bold uppercase tracking-wide">
      {children}
    </h2>
  );
}

// Superscript footnote markers pointing into the Evidence appendix.
function Footnotes({ markers }: { markers?: number[] }) {
  if (!markers || markers.length === 0) return null;
  return <sup className="evidence-marker">{markers.join(",")}</sup>;
}

export default function ResumeView({ resume, contact, profile }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [trimLevel, setTrimLevel] = useState(0);

  // Re-measure after every render; raise trim level while overflowing.
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const pagePx = PAGE_HEIGHT_IN * 96; // CSS in -> px is fixed at 96
    if (el.scrollHeight > pagePx && trimLevel < maxTrimLevel(resume)) {
      setTrimLevel((l) => l + 1);
    }
  }, [resume, trimLevel]);

  // New tailor output starts untrimmed.
  const roleKey = resume.role + resume.summary;
  const lastKey = useRef(roleKey);
  if (lastKey.current !== roleKey) {
    lastKey.current = roleKey;
    setTrimLevel(0);
  }

  const r = trimToLevel(resume, trimLevel);
  const { links } = profile;
  const linkParts = [links.github, links.portfolio, links.linkedin].filter(Boolean);

  // Receipts come from the TRIMMED resume so the location keys (and therefore
  // the footnote numbers) always match the lines actually on the page.
  const appendix = buildAppendix(attachReceipts(r, profile));

  return (
    <div ref={sheetRef} className="resume-sheet mx-auto px-8 py-7 shadow-lg">
      {/* Contact */}
      <header className="text-center">
        <h1 className="text-[16pt] font-bold">{contact.name || "Your Name"}</h1>
        <p className="text-[9.5pt]">
          {[contact.location, contact.email, contact.phone].filter(Boolean).join(" | ")}
        </p>
        {linkParts.length > 0 && (
          <p className="text-[9.5pt]">{linkParts.join(" | ")}</p>
        )}
      </header>

      {r.summary && <p className="mt-2">{r.summary}</p>}

      <SectionHeader>Education</SectionHeader>
      {r.education.map((e, i) => (
        <div key={i} className="mb-1">
          <div className="flex justify-between">
            <span className="font-semibold">{e.school}</span>
            <span>{e.year}</span>
          </div>
          <div>{e.credential}</div>
          {e.highlights.length > 0 && (
            <ul className="ml-5 list-disc">
              {e.highlights.map((h, j) => (
                <li key={j}>{h}</li>
              ))}
            </ul>
          )}
        </div>
      ))}

      <SectionHeader>Projects</SectionHeader>
      {r.projects.map((p, i) => (
        <div key={i} className="mb-1.5">
          <div className="flex justify-between">
            <span>
              <span className="font-semibold">{p.name}</span>
              {p.role ? <span> | {p.role}</span> : null}
            </span>
            {p.stack.length > 0 && <span className="italic">{p.stack.join(", ")}</span>}
          </div>
          <ul className="ml-5 list-disc">
            {p.bullets.map((b, j) => (
              <li key={j}>
                {b.text}
                <Footnotes markers={appendix.markersByLocation[`projects[${i}].bullets[${j}]`]} />
              </li>
            ))}
          </ul>
        </div>
      ))}

      {r.achievements.length > 0 && (
        <>
          <SectionHeader>Experience</SectionHeader>
          <ul className="ml-5 list-disc">
            {r.achievements.map((a, i) => (
              <li key={i}>
                {a}
                <Footnotes markers={appendix.markersByLocation[`achievements[${i}]`]} />
              </li>
            ))}
          </ul>
        </>
      )}

      {r.skills.length > 0 && (
        <>
          <SectionHeader>Skills</SectionHeader>
          <p>{r.skills.join(", ")}</p>
        </>
      )}

      {appendix.entries.length > 0 && (
        <>
          <SectionHeader>Evidence</SectionHeader>
          <ol className="evidence-appendix ml-5 list-decimal text-[8.5pt]">
            {appendix.entries.map((e) => (
              <li key={e.index}>
                {e.label}: <a href={e.url}>{e.url}</a>
                {verificationStamp(e.url)}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
