import { ImageResponse } from "next/og";
import { loadShared } from "./load";

export const alt = "A year-in-review video made with Yearmark";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The renderer requires flex layout on every element.
const box = (style: React.CSSProperties): React.CSSProperties => ({
  display: "flex",
  ...style,
});

// Social cards show the cover slide so a posted link previews the video.
export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const recap = await loadShared((await params).id).catch(() => null);
  const year = String(recap?.year ?? new Date().getFullYear());
  const title = recap?.title ?? "A year, in perspective";
  return new ImageResponse(
    <div
      style={box({
        width: "100%",
        height: "100%",
        background: "#1268f3",
        color: "white",
        padding: 72,
        position: "relative",
      })}
    >
      <div
        style={box({
          position: "absolute",
          right: 100,
          top: 70,
          width: 270,
          height: 270,
          borderRadius: 999,
          background: "white",
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        <div
          style={box({
            width: 180,
            height: 180,
            borderRadius: 999,
            background: "#1268f3",
          })}
        />
      </div>
      <div
        style={box({
          position: "absolute",
          right: 300,
          top: 100,
          width: 160,
          height: 52,
          background: "#f08a3c",
          transform: "rotate(-8deg)",
        })}
      />
      <div
        style={box({
          position: "absolute",
          right: -60,
          bottom: -130,
          width: 430,
          height: 430,
          borderRadius: 999,
          background: "#121314",
        })}
      />
      <div
        style={box({
          flexDirection: "column",
          justifyContent: "center",
          width: 720,
        })}
      >
        <div style={box({ fontSize: 30, fontWeight: 700, opacity: 0.85 })}>
          Yearmark
        </div>
        <div
          style={box({
            fontSize: 200,
            fontWeight: 800,
            letterSpacing: -10,
            lineHeight: 1,
          })}
        >
          {year}
        </div>
        <div
          style={box({
            fontSize: 44,
            fontWeight: 700,
            lineHeight: 1.15,
            marginTop: 18,
          })}
        >
          {title}
        </div>
        <div style={box({ fontSize: 26, marginTop: 30, opacity: 0.85 })}>
          Watch the year-in-review video
        </div>
      </div>
    </div>,
    size,
  );
}
