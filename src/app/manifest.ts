import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

// Lets a phone add longball to its home screen and open it like an app. On iPhone, reminders only work from there.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "longball",
    short_name: "longball",
    description: "Pick five from coins, stocks and gold, name a captain, and beat your friends. Free, every week.",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.night,
    theme_color: BRAND.night,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
