/** Keep legal questions intact; move incidental hints out of short labels. */
export function compactLabel(label:string): string {
  return label.includes("?") ? label : label.replace(/\s*\([^)]*\)/g, "").replace(/:.*$/, "").trim();
}
