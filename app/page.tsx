"use client";

import { useCallback, useMemo, useState } from "react";
import KeysPanel from "@/components/KeysPanel";
import ProfileEditor from "@/components/ProfileEditor";
import ResumeView from "@/components/ResumeView";
import shippedProfileJson from "@/data/master-profile.json";
import { fabricationCheck } from "@/lib/fabricationCheck";
import { humanizeCheck } from "@/lib/humanizeCheck";
import { loadProfile } from "@/lib/profile";
import { revise, tailor } from "@/lib/tailor";
import type { CheckWarning, Contact, MasterProfile, TailoredResume } from "@/lib/types";

export default function Home() {
  const shipped = useMemo(() => {
    try {
      return loadProfile(shippedProfileJson);
    } catch {
      return null;
    }
  }, []);

  const [profile, setProfile] = useState<MasterProfile | null>(shipped);
  const [contact, setContact] = useState<Contact>({ name: "", email: "", phone: "", location: "" });
  const [apiKey, setApiKey] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resume, setResume] = useState<TailoredResume | null>(null);
  const [fabWarnings, setFabWarnings] = useState<CheckWarning[]>([]);
  const [toneWarnings, setToneWarnings] = useState<CheckWarning[]>([]);

  const onProfileChange = useCallback((p: MasterProfile) => setProfile(p), []);
  const onContactChange = useCallback((c: Contact) => setContact(c), []);
  const onKeyChange = useCallback((k: string) => setApiKey(k), []);

  const generate = async () => {
    if (!profile || !apiKey || !role.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      let tailored = await tailor(apiKey, profile, role.trim());

      // Single auto-revise pass if the human-tone lint fires (spec 7b).
      const firstTone = humanizeCheck(tailored);
      if (firstTone.length > 0) {
        try {
          tailored = await revise(apiKey, tailored, firstTone);
        } catch {
          // Revision is best-effort: fall back to the unrevised resume and
          // let the remaining warnings show.
        }
      }

      setResume(tailored);
      setToneWarnings(humanizeCheck(tailored));
      setFabWarnings(fabricationCheck(tailored, profile));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tailoring failed");
    } finally {
      setBusy(false);
    }
  };

  const keywordPct =
    resume && resume.keywords.length > 0
      ? Math.round((resume.keywordMatches.length / resume.keywords.length) * 100)
      : null;

  return (
    <div className="mx-auto max-w-[8.5in] space-y-4 p-6 print:p-0">
      <div className="space-y-3 print:hidden">
        <h1 className="text-2xl font-bold" style={{ color: "var(--accent)" }}>
          resume-autopilot
        </h1>

        {!shipped && (
          <p className="rounded bg-red-50 p-2 text-sm text-red-800">
            Shipped master profile is invalid. Open the profile editor and fix it.
          </p>
        )}

        <KeysPanel onChange={onKeyChange} />
        {shipped && (
          <ProfileEditor
            shipped={shipped}
            onProfileChange={onProfileChange}
            onContactChange={onContactChange}
          />
        )}

        <div className="flex gap-2">
          <input
            className="flex-1 rounded border border-neutral-300 px-3 py-2"
            placeholder='Target role, e.g. "ML intern at Zomato" (paste the JD for better keywords)'
            value={role}
            onChange={(e) => setRole(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && generate()}
          />
          <button
            className="rounded bg-[var(--accent)] px-4 py-2 text-white disabled:opacity-40"
            disabled={!apiKey || !role.trim() || busy || !profile}
            onClick={generate}
          >
            {busy ? "Tailoring..." : "Tailor"}
          </button>
          {resume && (
            <button
              className="rounded border border-[var(--accent)] px-4 py-2"
              style={{ color: "var(--accent)" }}
              onClick={() => window.print()}
            >
              Download PDF
            </button>
          )}
        </div>

        {!apiKey && (
          <p className="text-sm text-neutral-500">Add your Groq key above to start.</p>
        )}
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}

        {keywordPct !== null && (
          <p className="text-sm">
            Keyword match: <span className="font-semibold">{keywordPct}%</span> (
            {resume!.keywordMatches.length}/{resume!.keywords.length}; target 65-75%+)
          </p>
        )}

        {fabWarnings.length > 0 && (
          <div className="rounded bg-amber-50 p-2 text-sm">
            <p className="font-semibold">Fabrication check (verify before sending):</p>
            <ul className="ml-5 list-disc">
              {fabWarnings.map((w, i) => (
                <li key={i}>
                  {w.pattern} at {w.location}: <em>{w.snippet}</em>
                </li>
              ))}
            </ul>
          </div>
        )}

        {toneWarnings.length > 0 && (
          <div className="rounded bg-orange-50 p-2 text-sm">
            <p className="font-semibold">Still reads AI-ish after one revision pass:</p>
            <ul className="ml-5 list-disc">
              {toneWarnings.map((w, i) => (
                <li key={i}>
                  {w.pattern} at {w.location}: <em>{w.snippet}</em>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {resume && profile && (
        <ResumeView resume={resume} contact={contact} links={profile.links} />
      )}
    </div>
  );
}
