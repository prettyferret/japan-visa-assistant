import { getDocument, PDFWorker, AnnotationMode } from "pdfjs-dist";
import type { RenderTask, PDFDocumentLoadingTask } from "pdfjs-dist";
import workerURL from "pdfjs-dist/build/pdf.worker.min.mjs?url";

/** Two local raster previews; no PDF scripts, annotation UI or external links. */
export async function renderApplicationPreview(bytes: Uint8Array, signal: AbortSignal): Promise<Blob[]> {
  signal.throwIfAborted();
  const port = new Worker(workerURL,{type:"module"});
  let worker: PDFWorker | undefined, loading: PDFDocumentLoadingTask | undefined, render: RenderTask | undefined;
  const canvases: HTMLCanvasElement[]=[];
  let rejectFailure: (error:Error)=>void = ()=>{};
  const failure=new Promise<never>((_,reject)=>{rejectFailure=reject;});
  const abort=()=>{render?.cancel();rejectFailure(new Error("Предпросмотр отменён."));};
  const workerError=()=>rejectFailure(new Error("Не удалось запустить обработку PDF."));
  signal.addEventListener("abort",abort,{once:true});port.addEventListener("error",workerError);
  const timer=setTimeout(()=>rejectFailure(new Error("Предпросмотр не подготовлен за 30 секунд. Повторите попытку.")),30000);
  try {
    worker=PDFWorker.create({port,verbosity:0});
    loading=getDocument({data:bytes.slice(),worker,verbosity:0,enableXfa:false,useSystemFonts:true,
      standardFontDataUrl:`${import.meta.env.BASE_URL}pdfjs/standard_fonts/`,cMapUrl:`${import.meta.env.BASE_URL}pdfjs/cmaps/`,cMapPacked:true,wasmUrl:`${import.meta.env.BASE_URL}pdfjs/wasm/`});
    const doc=await Promise.race([loading.promise,failure]);
    if(doc.numPages!==2) throw new Error("Ожидались две страницы анкеты.");
    const blobs:Blob[]=[];
    for(let i=1;i<=2;i++) {
      signal.throwIfAborted();
      const page=await Promise.race([doc.getPage(i),failure]);
      const viewport=page.getViewport({scale:1.6});
      const canvas=document.createElement("canvas");canvases.push(canvas);
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      render=page.render({canvas,viewport,annotationMode:AnnotationMode.DISABLE,background:"#ffffff"});
      await Promise.race([render.promise,failure]);
      const blob=await Promise.race([new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Не удалось отобразить страницу.")),"image/png")),failure]);
      blobs.push(blob);page.cleanup();
    }
    signal.throwIfAborted();return blobs;
  } finally {
    clearTimeout(timer);signal.removeEventListener("abort",abort);port.removeEventListener("error",workerError);
    render?.cancel();void loading?.destroy().catch(()=>{});worker?.destroy();port.terminate();
    for(const canvas of canvases)canvas.width=canvas.height=0;
  }
}
