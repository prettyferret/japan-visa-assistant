import React, { useRef, useState } from "react";
import { HelpMark } from "./ui";

export { compactLabel } from "./label-presentation";

/** Informational content only; never wrap a checkbox label or an action. */
export function InfoHelp({label, children, qa}: {label:string;children:React.ReactNode;qa?:string}) {
  const path = location.pathname + location.hash;
  const [state, setState] = useState({path, open:false});
  const content = useRef<HTMLDivElement>(null);
  const open = state.path === path && state.open;
  const setOpen = (next:boolean) => setState({path, open:next});
  // Escape belongs to the inner help, not to a surrounding assistant Modal.
  function onKeyDownCapture(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }
  return <HelpMark key={path} size="xl" className="info-help" aria-label={`Справка: ${label}`} qa={qa}
    onKeyDownCapture={onKeyDownCapture}
    popoverProps={{open,onOpenChange:setOpen,trigger:"click",placement:"bottom-start",initialFocus:content,returnFocus:true,"aria-label":label}}
    sheetProps={{title:label}}>
    <div ref={content} tabIndex={-1} onKeyDownCapture={onKeyDownCapture} className="help-content"><h4>{label}</h4>{children}</div>
  </HelpMark>;
}
