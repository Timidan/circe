import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: lets a second host name reach the dev server, which gives a signed-out browser session beside localhost.
  allowedDevOrigins: ["127.0.0.1"],
  // The dev badge sits on top of the phone tab bar and gets into every screenshot.
  devIndicators: false,
  // Coin logos are resized to the size drawn (src/components/ui.tsx). Only Coingecko's image host is allowed through.
  images: { remotePatterns: [{ protocol: "https", hostname: "coin-images.coingecko.com" }] },
  // Every page here depends on the request (the player's cookie and the clock), so nothing is prerendered or cached.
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
