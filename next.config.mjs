/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // three is published as ESM; transpile its examples/jsm helpers.
  transpilePackages: ["three"],
  experimental: {
    // Keep the heavy WebGL bundle out of the initial server payload.
    optimizePackageImports: ["@react-three/drei"],
  },
};

export default nextConfig;
