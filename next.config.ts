import type { NextConfig } from "next";

// Static export, deployed free to GitHub Pages (command-center pattern).
// Everything runs client-side: the Groq key lives in localStorage, the
// master profile ships as static JSON, and the PDF is window.print().
// For a project page at https://<user>.github.io/resume-autopilot,
// CI sets NEXT_PUBLIC_BASE_PATH=/resume-autopilot.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
};

export default nextConfig;
