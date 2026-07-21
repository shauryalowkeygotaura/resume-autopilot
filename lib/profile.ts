import type { MasterProfile } from "./types";

// Hand-rolled validation instead of a JSON Schema dependency: the schema is
// small and stable, and the error message must point at the failing field,
// which ajv makes harder to read, not easier.

export interface ValidationResult {
  ok: boolean;
  errors: string[]; // each: "<path>: <problem>"
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

// evidence maps are optional (older profiles predate receipts), but when
// present every value must be a URL-ish string.
function isStringRecord(v: unknown): v is Record<string, string> {
  return (
    !!v &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    Object.values(v).every((x) => typeof x === "string")
  );
}

export function validateProfile(data: unknown): ValidationResult {
  const errors: string[] = [];
  const p = data as Partial<MasterProfile> | null;

  if (!p || typeof p !== "object") {
    return { ok: false, errors: ["root: not an object"] };
  }

  if (!p.contact || typeof p.contact !== "object") {
    errors.push("contact: missing object");
  } else {
    for (const k of ["name", "email", "phone", "location"] as const) {
      if (typeof p.contact[k] !== "string") errors.push(`contact.${k}: missing string`);
    }
  }

  if (typeof p.summary !== "string") errors.push("summary: missing string");

  if (!Array.isArray(p.education)) {
    errors.push("education: missing array");
  } else {
    p.education.forEach((e, i) => {
      if (typeof e?.school !== "string") errors.push(`education[${i}].school: missing string`);
      if (typeof e?.credential !== "string") errors.push(`education[${i}].credential: missing string`);
      if (typeof e?.year !== "string") errors.push(`education[${i}].year: missing string`);
      if (!isStringArray(e?.highlights)) errors.push(`education[${i}].highlights: missing string array`);
    });
  }

  if (!Array.isArray(p.projects) || p.projects.length === 0) {
    errors.push("projects: missing non-empty array");
  } else {
    p.projects.forEach((pr, i) => {
      if (typeof pr?.name !== "string") errors.push(`projects[${i}].name: missing string`);
      if (typeof pr?.role !== "string") errors.push(`projects[${i}].role: missing string`);
      if (!isStringArray(pr?.stack)) errors.push(`projects[${i}].stack: missing string array`);
      if (!isStringArray(pr?.bullets) || pr.bullets.length === 0)
        errors.push(`projects[${i}].bullets: missing non-empty string array`);
      if (!pr?.metrics || typeof pr.metrics !== "object" || Array.isArray(pr.metrics))
        errors.push(`projects[${i}].metrics: missing object`);
      if (typeof pr?.link !== "string") errors.push(`projects[${i}].link: missing string`);
      if (pr?.evidence !== undefined && !isStringRecord(pr.evidence))
        errors.push(`projects[${i}].evidence: must map claim keys to URL strings`);
    });
  }

  if (!p.skills || typeof p.skills !== "object") {
    errors.push("skills: missing object");
  } else {
    for (const k of ["languages", "frameworks", "tools", "other"] as const) {
      if (!isStringArray(p.skills[k])) errors.push(`skills.${k}: missing string array`);
    }
  }

  if (!isStringArray(p.achievements)) errors.push("achievements: missing string array");

  if (p.evidence !== undefined && !isStringRecord(p.evidence))
    errors.push("evidence: must map claim keys to URL strings");

  if (!p.links || typeof p.links !== "object") {
    errors.push("links: missing object");
  } else {
    for (const k of ["github", "portfolio", "linkedin"] as const) {
      if (typeof p.links[k] !== "string") errors.push(`links.${k}: missing string`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export function loadProfile(data: unknown): MasterProfile {
  const result = validateProfile(data);
  if (!result.ok) {
    throw new Error("Invalid master profile:\n" + result.errors.join("\n"));
  }
  return data as MasterProfile;
}
