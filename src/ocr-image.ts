import type { Crop } from "./types";
export function canvasContext(
  canvas: HTMLCanvasElement,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D недоступен в браузере.");
  return context;
}
interface PrepareOptions {
  grayscale?: boolean;
  scale?: boolean;
  crop?: Crop;
}
export function prepareOcrImage(
  source: HTMLCanvasElement,
  {
    grayscale = true,
    scale = true,
    crop = { x: 0, y: 0, width: 100, height: 100 },
  }: PrepareOptions = {},
): HTMLCanvasElement {
  const values = [crop.x, crop.y, crop.width, crop.height];
  if (
    values.some((value) => !Number.isFinite(value)) ||
    crop.x < 0 ||
    crop.y < 0 ||
    crop.width <= 0 ||
    crop.height <= 0 ||
    crop.x + crop.width > 100 ||
    crop.y + crop.height > 100
  )
    throw new Error(
      "Область должна быть внутри изображения: X/Y от 0, ширина/высота больше 0, сумма не больше 100%.",
    );
  const sx = (source.width * crop.x) / 100,
    sy = (source.height * crop.y) / 100,
    sw = (source.width * crop.width) / 100,
    sh = (source.height * crop.height) / 100;
  const output = document.createElement("canvas"),
    longest = Math.max(sw, sh),
    factor = Math.min(
      scale ? 4 : 1,
      2400 / longest,
      Math.sqrt(6_000_000 / (sw * sh)),
    );
  output.width = Math.max(1, Math.round(sw * factor));
  output.height = Math.max(1, Math.round(sh * factor));
  const ctx = canvasContext(output);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, output.width, output.height);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, output.width, output.height);
  if (grayscale) {
    const image = ctx.getImageData(0, 0, output.width, output.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const gray = Math.round(
        image.data[i] * 0.299 +
          image.data[i + 1] * 0.587 +
          image.data[i + 2] * 0.114,
      );
      image.data[i] = gray;
      image.data[i + 1] = gray;
      image.data[i + 2] = gray;
    }
    ctx.putImageData(image, 0, 0);
  }
  return output;
}
