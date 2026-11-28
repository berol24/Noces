import { ImageResponse } from "next/og";
import { coupleLine, fullDate } from "@/lib/text";
import { paletteOf } from "@/lib/theme";
import type { WeddingConfig } from "@/wedding.config";

export const revalidate = 3600;

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function weddingFor(slug: string) {
  try {
    const response = await fetch(`${api}/api/weddings/public/${encodeURIComponent(slug)}`, { next: { revalidate: 3600 } });
    if (!response.ok) return null;
    const body = (await response.json()) as { config?: WeddingConfig };
    return body.config ?? null;
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await weddingFor(slug);
  const colors = config ? paletteOf(config) : { background: "#0f1a33", text: "#ffffff", accent: "#c6a15b" };
  const names = config ? coupleLine(config) : "Noces";
  const place = config ? [config.date.city, config.date.country].filter(Boolean).join(", ") : "";
  const when = config ? [fullDate(config), place].filter(Boolean).join(" · ") : "";

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
          background: colors.background,
          color: colors.text,
          paddingTop: 72,
        }}
      >
        <div style={{ display: "flex", fontSize: 36, letterSpacing: 10, color: colors.accent }}>SAVE THE DATE</div>
        <div style={{ display: "flex", fontSize: 92, marginTop: 28, lineHeight: 1.05 }}>{names}</div>
        <div style={{ display: "flex", fontSize: 40, marginTop: 28, color: colors.accent }}>{when}</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );

  const bytes = await image.arrayBuffer();
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
