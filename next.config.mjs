export default {
  distDir: process.env.NEXT_DIST || ".next",
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["node:sqlite"],
  outputFileTracingRoot: process.cwd(),
};
