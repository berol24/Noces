import { ImageResponse } from "next/og";
import { coupleLine, fullDate } from "@/lib/text";
import { paletteOf } from "@/lib/theme";
import type { WeddingConfig } from "@/wedding.config";

export async function shareCard(config: WeddingConfig | null) {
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
          justifyContent: "center",
          background: colors.background,
          color: colors.text,
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 8, color: colors.accent }}>SAVE THE DATE</div>
        <div style={{ display: "flex", fontSize: 84, marginTop: 18 }}>{names}</div>
        <div style={{ display: "flex", fontSize: 32, marginTop: 16, color: colors.accent }}>{when}</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
  return Buffer.from(await image.arrayBuffer());
}
