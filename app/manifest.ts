import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SkyPlan Planner",
    short_name: "SkyPlan",
    description: "Monthly goals, weekly targets and daily time-blocked plans with alarms.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#f0f9ff",
    theme_color: "#0ea5e9",
    categories: ["productivity", "lifestyle"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon to jump straight to a view
    shortcuts: [
      { name: "Today", short_name: "Day", url: "/", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "This week", short_name: "Week", url: "/week", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "This month", short_name: "Month", url: "/month", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Notepad", short_name: "Notes", url: "/notes", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Alarm sounds & settings", short_name: "Settings", url: "/settings" },
    ],
  };
}
