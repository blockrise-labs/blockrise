import type { NextConfig } from "next";
import { join } from "node:path";

// RainbowKit's connector graph references the Base Account SDK; Blockrise does not offer it, so it resolves to a stub.
const ALIASES = { "@base-org/account": "./src/stubs/base-account.mjs" };

const config: NextConfig = {
  turbopack: { resolveAlias: ALIASES },
  output: "standalone",
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
  transpilePackages: ["@blockrise/shared", "@blockrise/db"],
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],
  poweredByHeader: false,
  reactStrictMode: true,
  images: { formats: ["image/avif", "image/webp"] },
  experimental: { optimizePackageImports: ["lucide-react", "framer-motion"] },
};

export default config;
