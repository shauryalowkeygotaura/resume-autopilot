// Local-only Groq key (command-center pattern). Lives purely in this
// browser's localStorage; never committed, never sent anywhere except the
// Groq API call itself.

export const KEY_STORAGE = "revengine.resume-autopilot.groq-key.v1";
export const CONTACT_STORAGE = "revengine.resume-autopilot.contact.v1";

export function loadGroqKey(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY_STORAGE) ?? "";
}

export function saveGroqKey(key: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY_STORAGE, key.trim());
}

export function maskValue(value: string): string {
  if (value.length <= 8) return "•".repeat(value.length);
  return value.slice(0, 4) + "•".repeat(Math.max(4, value.length - 8)) + value.slice(-4);
}
