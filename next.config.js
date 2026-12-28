/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: __dirname,
  },
  // The Title Investigation Report AI route reads the open-source skill files at run time.
  outputFileTracingIncludes: {
    "/api/title-search/tir-ai": ["./skills/wolfgang-rush/**/*"],
  },
};

module.exports = nextConfig;
