import path from "node:path";
import { fileURLToPath } from "node:url";

// Monorepo root: standalone output must include the root node_modules.
const monorepoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  // Assets are served under the app's public path (e.g. /study/auth), see Dockerfile
  assetPrefix: process.env.ASSET_PREFIX || undefined,
  output: "standalone",
  outputFileTracingRoot: monorepoRoot,
  transpilePackages: ["@radar/shared"],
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
