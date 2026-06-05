"use client";

import { useEffect, useState } from "react";
import type { Contact, MasterProfile } from "@/lib/types";
import { validateProfile } from "@/lib/profile";
import { CONTACT_STORAGE } from "@/lib/keys";

// In-app edit of the master profile. The committed data/master-profile.json
// ships with empty contact fields; real contact details live in localStorage
// only (same privacy posture as the Groq key). Profile-body edits are also
// persisted locally and override the shipped JSON.

const PROFILE_OVERRIDE_STORAGE = "revengine.resume-autopilot.profile-override.v1";

export function loadContact(): Contact {
  if (typeof window === "undefined") return { name: "", email: "", phone: "", location: "" };
  try {
    const raw = window.localStorage.getItem(CONTACT_STORAGE);
    if (raw) return JSON.parse(raw) as Contact;
  } catch {
    // fall through to empty
  }
  return { name: "", email: "", phone: "", location: "" };
}

export function loadProfileOverride(): MasterProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_OVERRIDE_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateProfile(parsed).ok ? (parsed as MasterProfile) : null;
  } catch {
    return null;
  }
}

interface Props {
  shipped: MasterProfile;
  onProfileChange: (p: MasterProfile) => void;
  onContactChange: (c: Contact) => void;
}

export default function ProfileEditor({ shipped, onProfileChange, onContactChange }: Props) {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState<Contact>({ name: "", email: "", phone: "", location: "" });
  const [json, setJson] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const c = loadContact();
    setContact(c);
    onContactChange(c);
    const override = loadProfileOverride();
    if (override) onProfileChange(override);
    setJson(JSON.stringify(override ?? shipped, null, 2));
  }, [shipped, onContactChange, onProfileChange]);

  const saveContact = (next: Contact) => {
    setContact(next);
    window.localStorage.setItem(CONTACT_STORAGE, JSON.stringify(next));
    onContactChange(next);
  };

  const saveProfile = () => {
    try {
      const parsed = JSON.parse(json);
      const result = validateProfile(parsed);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      window.localStorage.setItem(PROFILE_OVERRIDE_STORAGE, json);
      onProfileChange(parsed as MasterProfile);
      setErrors([]);
      setOpen(false);
    } catch (e) {
      setErrors([`JSON parse error: ${e instanceof Error ? e.message : String(e)}`]);
    }
  };

  return (
    <div className="text-sm">
      <button className="underline" onClick={() => setOpen(!open)}>
        {open ? "Close profile editor" : "Edit profile"}
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded border border-neutral-300 bg-white p-3">
          <div className="grid grid-cols-2 gap-2">
            {(["name", "email", "phone", "location"] as const).map((field) => (
              <input
                key={field}
                placeholder={field + " (stays in this browser)"}
                className="rounded border border-neutral-300 px-2 py-1"
                value={contact[field]}
                onChange={(e) => saveContact({ ...contact, [field]: e.target.value })}
              />
            ))}
          </div>
          <textarea
            className="h-64 w-full rounded border border-neutral-300 p-2 font-mono text-xs"
            value={json}
            onChange={(e) => setJson(e.target.value)}
            spellCheck={false}
          />
          {errors.length > 0 && (
            <ul className="text-red-700">
              {errors.map((er, i) => (
                <li key={i}>{er}</li>
              ))}
            </ul>
          )}
          <button className="rounded bg-[var(--accent)] px-3 py-1 text-white" onClick={saveProfile}>
            Save profile
          </button>
        </div>
      )}
    </div>
  );
}
