import { canvasContext } from "./ocr-image";

export const MAX_PASSPORT_BYTES = 10 * 1024 * 1024;
export async function loadPassportPage(file: File, signal: AbortSignal): Promise<{
  canvas: HTMLCanvasElement;
  description: string;
}> {
  signal.throwIfAborted();
  if (file.size > MAX_PASSPORT_BYTES) throw new Error("Файл больше 10 MiB.");
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  signal.throwIfAborted();
  const pdf = [37, 80, 68, 70, 45].every((value, index) => header[index] === value);
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  if (pdf) {
    const { renderPdfFirstPage } = await import("./pdf-first-page");
    signal.throwIfAborted();
    const result = await renderPdfFirstPage(file, signal);
    return { canvas: result.canvas, description: `PDF: обработана только первая страница из ${result.pageCount}. Остальные страницы не передаются в OCR.` };
  }
  if (!png && !jpeg) throw new Error("Выберите PNG/JPEG или PDF с основной страницей загранпаспорта. HEIC пока не поддерживается.");
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); }
  catch { throw new Error("Изображение повреждено или не поддерживается."); }
  const canvas = document.createElement("canvas");
  let succeeded = false;
  try {
    signal.throwIfAborted();
    if (image.width * image.height > 20_000_000) throw new Error("Изображение больше 20 мегапикселей.");
    canvas.width = image.width;
    canvas.height = image.height;
    canvasContext(canvas).drawImage(image, 0, 0);
    succeeded = true;
    return { canvas, description: "" };
  } finally {
    image.close();
    if (!succeeded) canvas.width = canvas.height = 0;
  }
}
