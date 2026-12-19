import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
} from "mediabunny";
import type { Deck } from "../deck";
import { sizes, timeline, type Format } from "./render";

const fps = 30;

// Renders every frame on a canvas and encodes it in the browser, faster than real time.
export async function exportDeckVideo(
  deck: Deck,
  format: Format,
  onProgress: (fraction: number) => void,
) {
  const [width, height] = sizes[format];
  await Promise.all(
    [450, 500, 700, 800].map((weight) =>
      document.fonts.load(`${weight} 64px "Space Grotesk Variable"`),
    ),
  );
  const mp4 = await getFirstEncodableVideoCodec(["avc", "hevc"], {
    width,
    height,
  });
  const webm = mp4
    ? null
    : await getFirstEncodableVideoCodec(["vp9", "vp8", "av1"], {
        width,
        height,
      });
  const codec = mp4 ?? webm;
  if (!codec)
    throw new Error(
      "This browser can't encode video. Try Chrome, Edge or Safari.",
    );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const target = new BufferTarget();
  const output = new Output({
    format: mp4
      ? new Mp4OutputFormat({ fastStart: "in-memory" })
      : new WebMOutputFormat(),
    target,
  });
  const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();

  const plan = timeline(deck, format, window.location.host);
  const frames = Math.ceil(plan.seconds * fps);
  for (let frame = 0; frame < frames; frame++) {
    plan.draw(ctx, frame / fps);
    await source.add(frame / fps, 1 / fps);
    if (frame % 15 === 0) onProgress(frame / frames);
  }
  await output.finalize();
  onProgress(1);
  if (!target.buffer) throw new Error("The video could not be created.");
  return {
    blob: new Blob([target.buffer], { type: mp4 ? "video/mp4" : "video/webm" }),
    extension: mp4 ? "mp4" : "webm",
    seconds: plan.seconds,
  };
}
