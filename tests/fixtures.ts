import type { MasterProfile, TailoredResume } from "../lib/types";

export const profileFixture: MasterProfile = {
  contact: { name: "Test Person", email: "t@example.com", phone: "123", location: "Delhi" },
  summary: "Student who ships things.",
  education: [{ school: "Test School", credential: "High school", year: "2027", highlights: [] }],
  projects: [
    {
      name: "Voice Agents",
      role: "Builder",
      stack: ["VAPI", "Twilio"],
      bullets: ["Built two voice agents for dental clinics", "Designed the call state machine"],
      metrics: { agents_live: 2 },
      link: "",
    },
    {
      name: "Portfolio",
      role: "Developer",
      stack: ["Next.js"],
      bullets: ["Site rewrites its own copy daily", "Auto-rollback at 10% regression"],
      metrics: { rollback_threshold: "10%" },
      link: "",
    },
    {
      name: "Shorts Factory",
      role: "Developer",
      stack: ["Python", "FFmpeg"],
      bullets: ["Renders 3 shorts per cycle"],
      metrics: { shorts_per_cycle: 3 },
      link: "",
    },
  ],
  skills: { languages: ["Python"], frameworks: ["Next.js"], tools: ["Git"], other: [] },
  achievements: ["Two agents live in production"],
  links: { github: "github.com/test", portfolio: "", linkedin: "" },
};

export function cleanTailoredFixture(): TailoredResume {
  return {
    role: "ML intern at Zomato",
    summary: "Student in Delhi with two voice agents live for dental clinics.",
    education: profileFixture.education,
    projects: [
      {
        name: "Voice Agents",
        role: "Builder",
        stack: ["VAPI", "Twilio"],
        bullets: [
          { text: "Built two voice agents that answer real patient calls for dental clinics", relevance: 0.9 },
          { text: "Designed the call state machine so failures hand off to a human", relevance: 0.7 },
        ],
        link: "",
        relevance: 0.9,
      },
      {
        name: "Portfolio",
        role: "Developer",
        stack: ["Next.js"],
        bullets: [
          { text: "Site reads its own analytics daily and rewrites its copy", relevance: 0.6 },
          { text: "Auto-rollback restores the last good version at 10% regression", relevance: 0.5 },
        ],
        link: "",
        relevance: 0.6,
      },
      {
        name: "Shorts Factory",
        role: "Developer",
        stack: ["Python", "FFmpeg"],
        bullets: [{ text: "Pipeline renders 3 shorts per cycle on a nightly cron", relevance: 0.4 }],
        link: "",
        relevance: 0.4,
      },
    ],
    skills: ["Python", "Next.js", "Git"],
    achievements: ["Two agents live in production"],
    keywords: ["ML", "Python", "data"],
    keywordMatches: ["Python"],
  };
}
