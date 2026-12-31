import path from "node:path";
import { fileURLToPath } from "node:url";

// Monorepo root: standalone output must include the root node_modules.
const monorepoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @type {import('next').NextConfig} */
const githubOrg = process.env.GITHUB_ORG || "RADAR-base";
const githubRepo = process.env.GITHUB_REPO_NAME || "radar-self-enrolment-definitions";
const githubBranch = process.env.GITHUB_REPO_BRANCH_NAME || "main";

const nextConfig = {
  reactStrictMode: false,
  assetPrefix: process.env.ASSET_PREFIX || undefined,
  poweredByHeader: false,
  output: "standalone",
  outputFileTracingRoot: monorepoRoot,
  transpilePackages: ["@radar/shared"],
  env: {
    NEXT_PUBLIC_STUDY_DEFINITION_REPOSITORY: process.env.STUDY_DEFINITION_REPOSITORY || "GITHUB",
    NEXT_PUBLIC_GITHUB_RAW_BASE_URL: `https://raw.githubusercontent.com/${githubOrg}/${githubRepo}/refs/heads/${githubBranch}`,
  },
  images: {
    path: `${process.env.ASSET_PREFIX || ""}/_next/image`,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        port: "",
        pathname: "/u/**",
      },
    ],
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ],
    },
    {
      source: "/api/:path*",
      headers: [{ key: "Cache-Control", value: "no-store" }],
    },
  ],
};

export default nextConfig;
