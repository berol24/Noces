import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Noces";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f6f1e6",
        }}
      >
        <div
          style={{
            display: "flex",
            width: 280,
            height: 280,
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            color: "#1b2a4a",
            fontSize: 168,
            fontFamily: "Georgia",
          }}
        >
          <div style={{ display: "flex", marginTop: 24 }}>N</div>
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 28,
              right: 36,
              width: 78,
              height: 78,
              borderRadius: 78,
              border: "7px solid #a9b4ee",
            }}
          />
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 18,
              right: 86,
              width: 78,
              height: 78,
              borderRadius: 78,
              border: "7px solid #8e97d8",
            }}
          />
        </div>
      </div>
    ),
    size,
  );
}
