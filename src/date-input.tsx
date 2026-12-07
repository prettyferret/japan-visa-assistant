import React, { useLayoutEffect, useRef, useState } from "react";
import { Calendar, DatePicker } from "@gravity-ui/date-components";
import { dateTimeUtc } from "@gravity-ui/date-utils";
import type { DateTime } from "@gravity-ui/date-utils";
import { Xmark } from "@gravity-ui/icons";
import { Button } from "./ui";
import { today, validDate } from "./storage";

import { DATE_DISPLAY_FORMAT, cleanDateText as clean, pickerTextToISO, toPickerDate } from "./date-codec";
const formatMessage = (text: string) => `Дата «${text.slice(0,40)}» некорректна или неполна. Введите ДД.ММ.ГГГГ либо выберите календарём.`;
interface Props {
  id: string;
  label: string;
  value: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  hasClear?: boolean;
  onUpdate: (value: string) => void;
  onFormatError: (message: string) => void;
  onFocus?: () => void;
  onDirty?: () => void;
}
/** Date-only adapter: canonical ISO in app state, public Gravity controls in UI. */
export function DateInput({ id, label, value, invalid, describedBy, disabled, hasClear = true, onUpdate, onFormatError, onFocus, onDirty }: Props) {
  const [selected, setSelected] = useState(() => toPickerDate(value));
  const [placeholder] = useState(() => dateTimeUtc({ input: new Date(`${today()}T00:00:00Z`) }));
  const [revision, setRevision] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [open, setOpen] = useState(false);
  const currentEpoch = useRef(0);
  function advanceEpoch() { currentEpoch.current++; setEpoch(currentEpoch.current); }
  const lastSent = useRef(value), invalidRaw = useRef<string | null>(null);
  const rejectBlurCorrection = useRef(false), calendarAction = useRef(false);
  useLayoutEffect(() => {
    if (lastSent.current === value) {
      if (value && !validDate(value)) onFormatError(formatMessage(value));
      return;
    }
    advanceEpoch();
    setOpen(false);
    lastSent.current = value;
    invalidRaw.current = null;
    rejectBlurCorrection.current = false;
    setSelected(toPickerDate(value));
    setRevision((n) => n + 1);
    onFormatError(value && !validDate(value) ? formatMessage(value) : "");
  }, [value]);
  function commit(raw: string, date: DateTime | null) {
    advanceEpoch();
    setOpen(false);
    const wasInvalid = invalidRaw.current !== null;
    lastSent.current = raw;
    invalidRaw.current = null;
    rejectBlurCorrection.current = false;
    setSelected(date);
    // Clearing a null/invalid segmented field or selecting the previous good
    // date needs a reset of Gravity's internal incomplete-date display.
    if (!date || (wasInvalid && selected?.isSame(date))) {
      setRevision((n) => n + 1);
      requestAnimationFrame(() => {
        const input = document.getElementById(id);
        const modal = document.querySelector('[aria-modal="true"]');
        if (!modal || (input && modal.contains(input))) input?.focus();
      });
    }
    onUpdate(raw);
    onFormatError("");
  }
  function rejectText(raw: string) {
    const text = clean(raw).slice(0, 80); // A rejected paste must not turn a date field into a document buffer.
    invalidRaw.current = text;
    rejectBlurCorrection.current = true;
    lastSent.current = text;
    onUpdate(text);
    onFormatError(formatMessage(text));
  }
  function update(date: DateTime | null) {
    if (epoch !== currentEpoch.current) return; // A late blur callback from the previous editor must not resurrect a cleared date.
    if (date === null) { commit("", null); return; }
    // Gravity constrains an invalid complete date on blur. Do not silently
    // accept that correction; only an actual calendar selection may replace it.
    if (rejectBlurCorrection.current && !calendarAction.current) return;
    const iso = date.format("YYYY-MM-DD");
    if (validDate(iso)) commit(iso, toPickerDate(iso));
  }
  return (
    <div className="app-date-control" onKeyDownCapture={(event) => {
      // Do not interpret an unidentified key as a calendar command; composition
      // text still arrives through beforeinput. Binding probes may use code=Minus.
      if (event.key === "Unidentified") { event.stopPropagation(); return; }
      if (event.target instanceof HTMLInputElement && event.target.id === id && !event.altKey && !event.metaKey && !event.ctrlKey &&
        (/^[0-9]$/.test(event.key) || ["Backspace", "Delete", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key))) onDirty?.();
    }} onPasteCapture={(event) => {
      if (event.target instanceof HTMLInputElement && event.target.id === id) onDirty?.();
    }} onBeforeInputCapture={(event) => {
      if (event.target instanceof HTMLInputElement && event.target.id === id) onDirty?.();
    }} onFocusCapture={(event) => {
      if (event.target instanceof HTMLInputElement && event.target === document.getElementById(id)) {
        if (invalidRaw.current) advanceEpoch();
        rejectBlurCorrection.current = false;
      }
    }} onBlurCapture={(event) => {
      if (!(event.target instanceof HTMLInputElement) || event.target !== document.getElementById(id) || epoch !== currentEpoch.current) return;
      const raw = clean(event.target.value);
      // No invented day/year from placeholders, and no automatic Feb 31 -> Feb 28.
      if (!raw || !/[0-9]/.test(raw)) {
        if (invalidRaw.current) commit("", null);
      } else if (!pickerTextToISO(raw)) rejectText(raw);
    }}>
      <DatePicker className="app-date-picker" key={revision} id={id} aria-label={label} aria-describedby={describedBy}
        size="xl" value={selected} open={open} onOpenChange={setOpen} placeholderValue={placeholder} format={DATE_DISPLAY_FORMAT} timeZone="UTC"
        disabled={disabled} validationState={invalid ? "invalid" : undefined}
        onFocus={onFocus} onUpdate={update}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            const raw = clean(event.target.value);
            if (/[0-9]/.test(raw) && !pickerTextToISO(raw)) { event.preventDefault(); rejectText(raw); }
          }
        }}
        parseDateFromString={(text) => {
          const iso = pickerTextToISO(text);
          const date = iso ? toPickerDate(iso) : null;
          if (iso && date) { commit(iso, date); return date; }
          rejectText(text);
          return dateTimeUtc({ input: "" });
        }}>
        {(props) => <div onKeyDownCapture={(event) => {
          // Popup content can live in a separate portal/event root.
          if (event.key === "Unidentified") event.stopPropagation();
        }}><Calendar {...props} size="l" defaultMode="days" modes={{ days: true, months: true, years: true }} onUpdate={(date) => {
          calendarAction.current = true;
          try { props.onUpdate?.(date); } finally { calendarAction.current = false; }
        }} /></div>}
      </DatePicker>
      {hasClear && value && <Button view="flat" disabled={disabled} aria-label={`Очистить: ${label}`} onClick={() => commit("", null)}>
        <Xmark width={16} height={16} />
      </Button>}
    </div>
  );
}
