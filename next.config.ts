import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "@electric-sql/pglite-pgvector",
    "@huggingface/transformers",
    "onnxruntime-node",
    "sharp",
  ],
  // The embedding model ships with the app and runs inside the server functions that
  // embed text. Other pages stay small so they start quickly.
  outputFileTracingIncludes: Object.fromEntries(
    ["/ask", "/ask/[id]", "/api/documents", "/api/widget/[key]/message", "/evals", "/settings"].map((route) => [
      route,
      [
        "./models/**/*",
        "./node_modules/onnxruntime-node/{package.json,dist/**/*,lib/**/*}",
        "./node_modules/onnxruntime-common/**/*",
        "./node_modules/onnxruntime-node/bin/napi-v*/linux/x64/*",
      ],
    ]),
  ),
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
  // Tailwind CSS v4 through Turbopack (set up by create-next-app).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
