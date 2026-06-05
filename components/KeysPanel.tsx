"use client";

import { useEffect, useState } from "react";
import { loadGroqKey, maskValue, saveGroqKey } from "@/lib/keys";

// Local-only Groq key entry. The key never leaves this browser except in the
// Authorization header of the Groq call itself.

export default function KeysPanel({ onChange }: { onChange: (key: string) => void }) {
  const [stored, setStored] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const k = loadGroqKey();
    setStored(k);
    onChange(k);
  }, [onChange]);

  const save = () => {
    saveGroqKey(draft);
    setStored(draft.trim());
    onChange(draft.trim());
    setDraft("");
    setEditing(false);
  };

  if (!editing && stored) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="text-neutral-500">GROQ_API_KEY</span>
        <code className="rounded bg-neutral-100 px-2 py-0.5">{maskValue(stored)}</code>
        <button className="underline" onClick={() => setEditing(true)}>
          change
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <input
        type="password"
        placeholder="gsk_... (stored in this browser only)"
        className="w-72 rounded border border-neutral-300 px-2 py-1"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button
        className="rounded bg-[var(--accent)] px-3 py-1 text-white disabled:opacity-40"
        disabled={!draft.trim()}
        onClick={save}
      >
        Save key
      </button>
      {stored && (
        <button className="underline" onClick={() => setEditing(false)}>
          cancel
        </button>
      )}
    </div>
  );
}
