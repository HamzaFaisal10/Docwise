import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "@electric-sql/pglite-pgvector",
    "@huggingface/transformers",
    "onnxruntime-node",
    "sharp",
  ],
  // The embedding model ships with the app and runs inside the server functions.
  outputFileTracingIncludes: {
    "/**": [
      "./models/**/*",
      "./node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/{package.json,dist/**/*,lib/**/*}",
      "./node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v*/linux/x64/*",
    ],
  },
  // Keep functions small: Linux x64 runtime only, and no browser/WASM or local-dev database builds.
  outputFileTracingExcludes: {
    "/**": [
      "**/onnxruntime-node/bin/napi-v*/darwin/**",
      "**/onnxruntime-node/bin/napi-v*/win32/**",
      "**/onnxruntime-node/bin/napi-v*/linux/arm64/**",
      "**/onnxruntime-web/**",
      "**/@electric-sql/**",
    ],
  },
};

export default nextConfig;
