import React, { useEffect, useRef, useState } from "react";
import { Button, Select, TextArea, Loader, Disclosure } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { prepareOcrImage, canvasContext } from "./ocr-image";
import { loadPassportPage } from "./passport-file";
import type { Worker as TesseractWorker } from "tesseract.js";
import type { Crop } from "./types";
interface OcrProps {
  onRecognized: (text: string, options: { retry: boolean }) => void;
  onText: (text: string) => void;
  onStart: () => void;
  onBusy: (value: boolean) => void;
  onError?: (message: string) => void;
  aiBusy: boolean;
  active?: boolean;
  extracting?: boolean;
  inline?: boolean;
  children?: React.ReactNode;
}
export default function OcrPanel({
  onRecognized,
  onText,
  onStart,
  onBusy,
  aiBusy,
  active = true,
  inline = false,
  extracting = false,
  children,
  onError,
}: OcrProps) {
  const original = useRef<HTMLCanvasElement | null>(null),
    prepared = useRef<HTMLCanvasElement | null>(null),
    worker = useRef<TesseractWorker | null>(null),
    alive = useRef(true),
    input = useRef<HTMLInputElement | null>(null),
    autoRun = useRef(false),
    loading = useRef<AbortController | null>(null);
  const callbacks = useRef<Pick<OcrProps, "onRecognized" | "onText" | "onStart" | "onBusy" | "onError">>({
    onRecognized,
    onText,
    onStart,
    onBusy,
    onError,
  });
  callbacks.current = { onRecognized, onText, onStart, onBusy, onError };
  const [hasChosen, setHasChosen] = useState(false);
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [text, setText] = useState(""),
    [notice, setNotice] = useState(""),
    [documentInfo, setDocumentInfo] = useState(""),
    [error, setError] = useState("");
  const [mode, setMode] = useState<"page" | "fields" | "mrz">("page"),
    [crop, setCrop] = useState<Crop>({ x: 0, y: 0, width: 100, height: 100 }),
    [cropError, setCropError] = useState(""),
    [dimensions, setDimensions] = useState("");
  const blocked = busy || aiBusy;
  useEffect(() => {
    if (!active) {
      setError("");
      setCropError("");
    }
  }, [active]);
  function processing(value: boolean) {
    setBusy(value);
    callbacks.current.onBusy?.(value);
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      autoRun.current = false;
      loading.current?.abort();
      loading.current = null;
      const current = worker.current;
      worker.current = null;
      void current?.terminate().catch(() => {});
      callbacks.current.onBusy?.(false);
      if (original.current) {
        original.current.width = 0;
        original.current.height = 0;
      }
      if (prepared.current) {
        prepared.current.width = 0;
        prepared.current.height = 0;
      }
    };
  }, []);
  function clearText() {
    setText("");
    callbacks.current.onText?.("");
  }
  function reset() {
    autoRun.current = false;
    loading.current?.abort();
    loading.current = null;
    setDocumentInfo("");
    for (const canvas of [original.current, prepared.current])
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    setReady(false);
    setHasChosen(false);
    clearText();
    setNotice("");
    setError("");
    setCropError("");
    if (input.current) input.current.value = "";
  }
  useEffect(() => {
    if (!ready || !original.current || !prepared.current) return;
    clearText();
    try {
      const image = prepareOcrImage(original.current, { crop });
      const target = prepared.current;
      target.width = image.width;
      target.height = image.height;
      canvasContext(target).drawImage(image, 0, 0);
      image.width = 0;
      setDimensions(`${target.width} × ${target.height}`);
      setCropError("");
      if (autoRun.current) {
        autoRun.current = false;
        void recognize();
      }
    } catch (e) {
      if (prepared.current) prepared.current.width = 0;
      setCropError(
        e instanceof Error ? e.message : "Не удалось подготовить область.",
      );
      const queued = autoRun.current;
      autoRun.current = false;
      if (queued) processing(false);
    }
  }, [crop, ready, mode]);
  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    if (blocked) { event.target.value = ""; return; }
    const file = event.target.files?.[0];
    if (!file) return;
    reset();
    setHasChosen(true);
    callbacks.current.onStart?.();
    processing(true);
    const controller = new AbortController();
    loading.current = controller;
    let page: Awaited<ReturnType<typeof loadPassportPage>> | undefined;
    let queued = false;
    try {
      setNotice("Открываем страницу документа на устройстве…");
      page = await loadPassportPage(file, controller.signal);
      if (!alive.current || controller.signal.aborted || loading.current !== controller || !original.current) return;
      const canvas = original.current;
      canvas.width = page.canvas.width;
      canvas.height = page.canvas.height;
      canvasContext(canvas).drawImage(page.canvas, 0, 0);
      setDocumentInfo(page.description);
      setCrop({ x: 0, y: 0, width: 100, height: 100 });
      autoRun.current = true;
      queued = true;
      setReady(true);
      setNotice(`${canvas.width} × ${canvas.height}.${Math.max(canvas.width, canvas.height) < 1000 ? " Низкое разрешение: мелкие символы могут быть потеряны." : ""}`);
    } catch (e) {
      if (alive.current && !controller.signal.aborted && loading.current === controller) {
        const message = e instanceof Error ? e.message : "Не удалось открыть документ.";
        setNotice("");
        setError(message);
        callbacks.current.onError?.(message);
      }
    } finally {
      if (page) page.canvas.width = page.canvas.height = 0;
      if (loading.current === controller) {
        loading.current = null;
        if (alive.current) {
          if (!queued) processing(false);
          if (input.current) input.current.value = "";
        }
      }
    }
  }
  function rotate() {
    const source = original.current;
    if (!source) return;
    const temp = document.createElement("canvas");
    temp.width = source.height;
    temp.height = source.width;
    const ctx = canvasContext(temp);
    ctx.translate(temp.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(source, 0, 0);
    source.width = temp.width;
    source.height = temp.height;
    canvasContext(source).drawImage(temp, 0, 0);
    temp.width = 0;
    setCrop({ x: 0, y: 0, width: 100, height: 100 });
    clearText();
  }
  async function recognize() {
    const image = prepared.current;
    if (!image || !image.width) return;
    processing(true);
    setError("");
    clearText();
    try {
      // Keep an immutable snapshot: clearing/unmounting may zero the canvas
      // while worker resources load. Tesseract's live-canvas path cannot safely
      // handle a null toBlob callback after that cleanup.
      const snapshot = await new Promise<Blob>((resolve, reject) => {
        image.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Область распознавания очищена. Выберите документ заново.")), "image/png");
      });
      if (!alive.current) return;
      const { createWorker, PSM } = await import("tesseract.js");
      if (!alive.current) return;
      const instance = await createWorker(
        mode === "mrz" ? "eng" : ["eng", "rus"],
        1,
        {
          workerPath: `${import.meta.env.BASE_URL}ocr/worker.min.js`,
          corePath: `${import.meta.env.BASE_URL}ocr/core`,
          langPath: `${import.meta.env.BASE_URL}ocr/lang`,
          cacheMethod: "none",
          logger: (message) => {
            if (alive.current) {
              const statuses: Record<string, string> = {
                "loading tesseract core": "Подключаем распознавание…",
                "initializing tesseract": "Запускаем распознавание…",
                "loading language traineddata": "Подключаем языковые файлы…",
                "initializing api": "Готовим распознавание…",
                "recognizing text": "Распознаём текст на устройстве",
              };
              setNotice((statuses[message.status] || "Обрабатываем документ на устройстве…") +
                (message.status === "recognizing text" ? ` · ${Math.round(message.progress * 100)}%` : ""));
            }
          },
        },
      );
      if (!alive.current) {
        await instance.terminate();
        return;
      }
      worker.current = instance;
      await instance.setParameters({
        tessedit_pageseg_mode:
          mode === "fields"
            ? PSM.SPARSE_TEXT
            : mode === "mrz"
              ? PSM.SINGLE_BLOCK
              : PSM.AUTO,
        ...(mode === "mrz"
          ? { tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<" }
          : {}),
      });
      const { data } = await instance.recognize(snapshot);
      if (alive.current) {
        setText(data.text);
        callbacks.current.onText?.(data.text);
        setNotice(
          `Текст прочитан на устройстве. Сверьте данные с загранпаспортом. Confidence ${data.confidence} не гарантирует точности.${mode === "mrz" ? " Контрольные цифры MRZ не проверяются." : ""}`,
        );
        if (data.text.trim())
          callbacks.current.onRecognized?.(data.text, { retry: false });
        else {
          const message =
            "Текст не найден. Попробуйте другую область или заполните поля.";
          setNotice("");
          setError(message);
          callbacks.current.onError?.(message);
        }
      }
    } catch {
      if (alive.current) {
        const message =
          "Не удалось прочитать страницу. Можно исправить область или заполнить поля самостоятельно.";
        setNotice("");
        setError(message);
        callbacks.current.onError?.(message);
      }
    } finally {
      const current = worker.current;
      worker.current = null;
      if (current) await current.terminate().catch(() => {});
      if (alive.current) processing(false);
    }
  }
  return (
    <section className="ocr-panel">
      <div className="heading-with-help">{inline ? <span>Извлечение для анкеты</span> : <h3>Загранпаспорт</h3>}<InfoHelp label="Импорт загранпаспорта" qa="help-passport"><p>Выберите основную страницу с фото: прочитаем на устройстве и предложим поля для сверки. Ручной ввод равноправен.</p><p>Текущий импорт предлагает фамилию, имена, дату рождения, номер и срок действия загранпаспорта. Один файл заполняет поддерживаемые личные и паспортные сведения — повторно загружать его для другой группы не нужно. Остальные графы заполняются вручную.</p><p>PNG/JPEG или PDF до 10 MiB, изображения до 20 MP. У PDF читается только первая страница — страница с фото должна быть первой. Защищённые PDF и HEIC не поддерживаются; внутренний паспорт РФ загранпаспорт не заменяет.</p><p>Файл и OCR-текст только в памяти: после reload/очистки исчезнут. Поля анкеты могут сохраняться по отдельному согласию над формой; файл и текст в сохранение не входят. Полный аудит безопасности ещё не выполнен.</p></InfoHelp></div>
      <div className="passport-picker">
        <Button className="passport-picker-button" view="outlined" disabled={blocked}
          onClick={() => input.current?.click()}>
          {hasChosen ? "Загрузить другой паспорт" : "Загрузить и извлечь"}
        </Button>
        <input ref={input} hidden type="file" accept="image/png,image/jpeg,application/pdf,.pdf"
          aria-label="Файл загранпаспорта" onChange={choose} disabled={blocked} />
        <div role="status" className="caption document-status" aria-busy={busy || extracting}>
          {(busy || extracting) && <span aria-hidden="true"><Loader size="s" /></span>}
          <span>{extracting ? "Предлагаем данные…" : busy ? notice : notice.includes("Низкое разрешение") ? notice : text.trim() ? "Текст распознан" : ready ? "Файл открыт" : notice}</span>
        </div>
      </div>
      {(documentInfo || (!busy && notice)) && <div className="label-with-help"><span>Файл</span><InfoHelp label="Сведения о файле"><p>{documentInfo}</p><p>{notice}</p></InfoHelp></div>}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {children}
      <canvas
        ref={original}
        width="0"
        height="0"
        hidden={!ready}
        className="passport-preview"
        aria-label="Загруженная страница загранпаспорта"
      />
      {ready && (
        <>
          <Button view="flat" disabled={busy} onClick={reset}>
            Удалить файл и текст
          </Button>
          <Disclosure className="ocr-advanced app-disclosure" size="l" keepMounted summary="Исправить область или проверить распознавание">
            <div className="disclosure-body ocr-advanced-content">
            <div className="label-with-help"><span>Режим OCR</span><InfoHelp label="Исправление распознавания"><p>Дополнительные средства для плохого распознавания. MRZ не проверяет подлинность или контрольные цифры. Поворот/обрезка не меняют оригинал на диске. Увеличение до 4× не восстанавливает потерянных деталей.</p></InfoHelp></div>
            <Select
              aria-label="Режим OCR"
              value={[mode]}
              onUpdate={(v) => {
                const value = v[0];
                if (value === "page" || value === "fields" || value === "mrz")
                  setMode(value);
              }}
              disabled={blocked}
              options={[
                { value: "page", content: "Страница: русский + английский" },
                { value: "fields", content: "Разрозненные поля" },
                { value: "mrz", content: "MRZ: латиница" },
              ]}
            />
            <Button view="outlined" disabled={blocked} onClick={rotate}>
              Повернуть 90°
            </Button>
            <div className="crop-inputs">
              {(
                Object.entries({
                  x: "X",
                  y: "Y",
                  width: "Ширина",
                  height: "Высота",
                }) as [keyof Crop, string][]
              ).map(([key, label]) => (
                <label key={key}>
                  {label}, %
                  <input
                    className="app-native-input"
                    type="number"
                    min={key === "x" || key === "y" ? 0 : 1}
                    max="100"
                    value={Number.isNaN(crop[key]) ? "" : crop[key]}
                    disabled={blocked}
                    onChange={(e) =>
                      setCrop({ ...crop, [key]: e.target.valueAsNumber })
                    }
                  />
                </label>
              ))}
            </div>
            <Button
              view="flat"
              disabled={blocked}
              onClick={() => setCrop({ x: 0, y: 0, width: 100, height: 100 })}
            >
              Всё изображение
            </Button>
            <div className="label-with-help"><span>Область</span><InfoHelp label="Выбранная область"><p>{dimensions}. Диагностика относится к этому фрагменту; исходный файл не изменён.</p></InfoHelp></div>
            <canvas
              ref={prepared}
              width="0"
              height="0"
              hidden={!ready || Boolean(cropError)}
              className="prepared-preview"
              aria-label="Подготовленная область OCR"
            />
            {cropError && (
              <p role="alert" className="field-error">
                {cropError}
              </p>
            )}
            <Button
              view="outlined"
              disabled={blocked || Boolean(cropError)}
              onClick={() => {
                callbacks.current.onStart?.();
                recognize();
              }}
            >
              Обработать выбранную область
            </Button>
            {text && (
              <div className="ocr-text">
                <label htmlFor="ocr-text">
                  Текст для проверки — можно исправить
                </label>
                <TextArea
                  className="ocr-textarea"
                  id="ocr-text"
                  value={text}
                  controlProps={{ maxLength: 12000, style: { resize: "vertical" } }}
                  rows={6}
                  disabled={blocked}
                  onUpdate={(value) => {
                    setText(value);
                    callbacks.current.onText?.(value);
                  }}
                />
                <Button
                  view="outlined"
                  disabled={blocked || !text.trim()}
                  onClick={() => {
                    callbacks.current.onStart?.();
                    callbacks.current.onRecognized?.(text, { retry: true });
                  }}
                >
                  Повторить извлечение из исправленного текста
                </Button>
              </div>
            )}
            </div>
          </Disclosure>
        </>
      )}
      {!ready && <canvas ref={prepared} width="0" height="0" hidden />}
    </section>
  );
}
