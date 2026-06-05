// Shared shapes. master-profile.json is the only place facts live; the
// tailored resume is a per-role selection/reframing of those facts and is
// never persisted.

export interface Contact {
  name: string;
  email: string;
  phone: string;
  location: string;
}

export interface Education {
  school: string;
  credential: string;
  year: string;
  highlights: string[];
}

export interface Project {
  name: string;
  role: string;
  stack: string[];
  bullets: string[];
  // Real, defensible numbers only (agents live, uptime, repos shipped...).
  // Nothing outside this object may appear as a number in output without
  // tripping the fabrication check.
  metrics: Record<string, string | number>;
  link: string;
}

export interface MasterProfile {
  contact: Contact; // localStorage only, never committed with real values
  summary: string;
  education: Education[];
  projects: Project[];
  skills: {
    languages: string[];
    frameworks: string[];
    tools: string[];
    other: string[];
  };
  achievements: string[];
  links: { github: string; portfolio: string; linkedin: string };
}

// ---- tailor output ----------------------------------------------------

export interface TailoredBullet {
  text: string;
  relevance: number; // 0-1, used for page-fit trimming
}

export interface TailoredProject {
  name: string;
  role: string;
  stack: string[];
  bullets: TailoredBullet[];
  link: string;
  relevance: number; // 0-1, project-level, used for whole-project drops
}

export interface TailoredResume {
  role: string; // the typed target role, echoed back
  summary: string;
  education: Education[];
  projects: TailoredProject[];
  skills: string[]; // flat, ordered by JD relevance
  achievements: string[];
  keywords: string[]; // 15-25 extracted from the role/JD
  keywordMatches: string[]; // subset found in the profile
}

export interface CheckWarning {
  location: string; // e.g. "projects[1].bullets[2]" or "summary"
  pattern: string; // which rule fired
  snippet: string; // the offending text
}
