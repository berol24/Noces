import { ImageResponse } from "next/og";
import { loadPublicWedding } from "@/lib/public-wedding";
import { coupleLine, fullDate } from "@/lib/text";
import { paletteOf } from "@/lib/theme";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Invitation";

export default async function InvitationOpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await loadPublicWedding(slug);
  const colors = config ? paletteOf(config) : { background: "#0f1a33", text: "#ffffff", accent: "#c6a15b" };
  const names = config ? coupleLine(config) : "Noces";
  const place = config ? [config.date.city, config.date.country].filter(Boolean).join(", ") : "";
  const when = config ? [fullDate(config), place].filter(Boolean).join(" · ") : "";

  return new ImageResponse(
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
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 8, color: colors.accent }}>SAVE THE DATE</div>
        <div style={{ display: "flex", fontSize: 84, marginTop: 18 }}>{names}</div>
        <div style={{ display: "flex", fontSize: 32, marginTop: 16, color: colors.accent }}>{when}</div>
      </div>
    ),
    size,
  );
}
