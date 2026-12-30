import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure bundled gzipped public price catalogs are included in serverless traces
  outputFileTracingIncludes: {
    "/api/compare": ["./data/**/*", "./store_ratings.json"],
    "/api/catalog-meta": ["./data/**/*", "./store_ratings.json"],
    "/api/suggest": ["./data/**/*", "./store_ratings.json"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
