import type { NextApiRequest, NextApiResponse } from "next";
import { shareCard } from "@/lib/share-card";
import type { WeddingConfig } from "@/wedding.config";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const slug = typeof req.query.slug === "string" ? req.query.slug : "";
  let config: WeddingConfig | null = null;
  try {
    const response = await fetch(`${api}/api/weddings/public/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (response.ok) {
      const body = (await response.json()) as { config?: WeddingConfig };
      config = body.config ?? null;
    }
  } catch {
    config = null;
  }
  const png = await shareCard(config);
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Content-Length", String(png.length));
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
  res.status(200).end(png);
}
