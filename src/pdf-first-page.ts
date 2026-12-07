import { AnnotationMode, getDocument, PDFWorker } from "pdfjs-dist";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

/** Imported only for a PDF. No viewer, links, annotation layer or scripting UI. */
export async function renderPdfFirstPage(file: File, signal: AbortSignal): Promise<{
  canvas: HTMLCanvasElement;
  pageCount: number;
}> {
  signal.throwIfAborted();
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  const launchError = "Не удалось запустить локальную обработку PDF. Повторите попытку или выберите PNG/JPEG.";
  let port: Worker;
  try { port = new Worker(workerUrl, { type: "module" }); }
  catch { throw new Error(launchError); }
  let worker: PDFWorker;
  try { worker = PDFWorker.create({ port, verbosity: 0 }); }
  catch { port.terminate(); throw new Error(launchError); }
  const canvas = document.createElement("canvas");
  let loading: PDFDocumentLoadingTask | undefined;
  let rendering: RenderTask | undefined;
  let succeeded = false;
  let rejectFailure: ((reason: unknown) => void) | undefined;
  const failed = new Promise<never>((_, reject) => { rejectFailure = reject; });
  const abort = () => {
    rendering?.cancel();
    rejectFailure?.(new DOMException("Импорт отменён.", "AbortError"));
  };
  const workerError = (event: ErrorEvent) => {
    event.preventDefault();
    rejectFailure?.(new Error("PDF_WORKER_ERROR"));
  };
  port.addEventListener("error", workerError);
  signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(() => rejectFailure?.(new Error("PDF_TIMEOUT")), 30_000);
  try {
    signal.throwIfAborted();
    loading = getDocument({
      data,
      worker,
      verbosity: 0,
      enableXfa: false,
      stopAtErrors: true,
      maxImageSize: 20_000_000,
      canvasMaxAreaInBytes: 24_000_000,
      cMapUrl: `${import.meta.env.BASE_URL}pdfjs/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`,
      wasmUrl: `${import.meta.env.BASE_URL}pdfjs/wasm/`,
      iccUrl: `${import.meta.env.BASE_URL}pdfjs/iccs/`,
      useWorkerFetch: true,
      useSystemFonts: true,
    });
    const document = await Promise.race([loading.promise, failed]);
    // Encrypted PDFs with an empty user password can open without prompting.
    if ((await Promise.race([document.getPermissions(), failed])) !== null)
      throw new Error("PASSWORD_PDF");
    if (document.numPages < 1) throw new Error("EMPTY_PDF");
    const page = await Promise.race([document.getPage(1), failed]);
    const base = page.getViewport({ scale: 1 });
    if (![base.width, base.height].every((value) => Number.isFinite(value) && value > 0))
      throw new Error("INVALID_PAGE");
    const viewport = page.getViewport({ scale: Math.min(3, 2400 / Math.max(base.width, base.height)) });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    if (canvas.width * canvas.height > 6_000_000) throw new Error("INVALID_PAGE");
    rendering = page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE, background: "#ffffff" });
    await Promise.race([rendering.promise, failed]);
    signal.throwIfAborted();
    const pageCount = document.numPages;
    page.cleanup();
    succeeded = true;
    return { canvas, pageCount };
  } catch (error) {
    if (signal.aborted) throw new DOMException("Импорт отменён.", "AbortError");
    if (error instanceof Error && error.message === "PDF_WORKER_ERROR") throw new Error(launchError);
    if (error instanceof Error && error.message === "PDF_TIMEOUT")
      throw new Error("PDF не удалось обработать за 30 секунд. Попробуйте PNG/JPEG основной страницы загранпаспорта.");
    if (error instanceof Error && (error.name === "PasswordException" || error.message === "PASSWORD_PDF"))
      throw new Error("PDF защищён паролем. Используйте PNG/JPEG основной страницы загранпаспорта или PDF без защиты.");
    throw new Error("Не удалось прочитать первую страницу PDF. Файл повреждён или не поддерживается. Попробуйте PNG/JPEG или другой PDF.");
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
    port.removeEventListener("error", workerError);
    if (!succeeded) rendering?.cancel();
    // Terminate even if parsing/rendering was interrupted. Do not retain the PDF.
    try {
      if (!succeeded) void loading?.destroy().catch(() => {});
      else await loading?.destroy();
    } catch { /* Cleanup must not replace a useful, sanitized import error. */ }
    worker.destroy();
    port.terminate();
    if (!succeeded) canvas.width = canvas.height = 0;
  }
}
