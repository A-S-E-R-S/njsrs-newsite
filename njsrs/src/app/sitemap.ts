import type { MetadataRoute } from "next";

const routes = [
  "",
  "/about",
  "/competition",
  "/competition/rules",
  "/judging",
  // Temporarily hidden while Nationals is paused for this year.
  "/register",
  "/donate",
];

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return routes.map((route) => ({
    url: "https://nj.asers.org" + route,
    lastModified: new Date(),
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.7,
  }));
}
