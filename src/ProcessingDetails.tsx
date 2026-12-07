import React from "react";
import { Loader, Disclosure } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { fieldMap } from "./draft";
import { steps } from "./flow";
import { isFieldId } from "./types";
import { issueHint, processingSummary } from "./processing-feedback";
import type { FieldErrors, ProcessingReport } from "./types";
function label(field: string | undefined): string {
  return field ? isFieldId(field) ? fieldMap[field].label : field : "Обработка";
}
export function ProcessingDetails({ report, busy = false, validation = {} }: { report: ProcessingReport | null; busy?: boolean; validation?: FieldErrors }) {
  if (!report && !busy && !Object.values(validation).some(Boolean)) return null;
  const processing = busy || report?.status === "processing";
  const globalErrors = report?.issues.filter((issue) => !isFieldId(issue.field || "") && issue.severity === "error" &&
    issue.message !== "Новых значений для заполнения не найдено. Известное не выдумывалось и не перезаписывалось.") || [];
  // File/OCR errors are already visible in the document picker. Inference errors
  // (with a method) and other global failures must remain visible here.
  const documentError = report?.source === "OCR" && !report.method;
  return (
    <section className="processing-report" aria-label="Отчёт обработки">
      <div className="processing-summary" role="status" aria-busy={processing}>
        {processing && <div aria-hidden="true"><Loader size="s" /></div>}
        <span>{busy ? "Обрабатываем сообщение…" : processingSummary(report, validation)}</span>
        {!processing && report?.method && (
          <span className="caption" aria-label="Способ последней операции">
            {report.method === "rules" ? "без LLM" : "LLM"}
          </span>
        )}
      </div>
      {!documentError && globalErrors.map((issue, index) => (
        <p key={index} role="alert" className="field-error">{issueHint(issue)}</p>
      ))}
      {report && (
        <Disclosure className="processing-technical app-disclosure" size="l" keepMounted summary="Технические подробности">
          <div className="disclosure-body">
          <p className="caption">{report.engine} · шаг «{steps[report.step].title}» · {report.intent}</p>
          {report.tokens && <p className="caption">
            Фактические токены: максимальный вход {report.tokens.input}, выход суммарно {report.tokens.output}; окно {report.tokens.contextWindow}.
            Вызовов: {report.tokens.calls || 1}. История: {report.tokens.historyMessages}.
          </p>}
          {!!report.metaChanges.length && <p>Параметры: {report.metaChanges.join(", ")}.</p>}
          {!!report.filled.length && <ul>{report.filled.map((item) => <li key={item.field}>{label(item.field)}: {item.value}</li>)}</ul>}
          {!!report.review.length && <p>На сверке: {report.review.map((item) => label(item.field)).join(", ")}.</p>}
          {!!report.issues.length && <ul className="processing-issues">{report.issues.map((issue, index) => <li key={index}>
            {issue.field && <strong>{label(issue.field)}: </strong>}{issue.message}
            {issue.value && !issue.message.includes(`«${issue.value}»`) && <span> Отклонённое значение: «{issue.value}».</span>}
          </li>)}</ul>}
          {!!report.missing.length && <p>Не заполнено: {report.missing.map(label).join(", ")}.</p>}
          <div className="label-with-help"><span>Об отчёте</span><InfoHelp label="Диагностика обработки"><p>Это результат последней операции, не гарантия точности. Перенесённые сведения нужно сверить перед подтверждением блока. Способ операции не меняется после последующей загрузки модели.</p></InfoHelp></div>
          </div>
        </Disclosure>
      )}
    </section>
  );
}
