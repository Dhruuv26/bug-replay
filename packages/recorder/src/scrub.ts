const typed = new Set<string>();
export const remember = (v: string) => { if (v.trim().length >= 3) typed.add(v.trim()); };

/** Removes typed values, emails, tokens and long numbers from free text. */
export function scrub(text: string): string {
  for (const v of typed) {
    const safe = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(safe, "gi"), "[typed]");
  }
  return text
    // parse errors quote the response body, which may hold private data
    .replace(/"[\s\S]*" is not valid JSON/, "[response] is not valid JSON")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\b(?=[\w-]*\d)[\w-]{24,}\b/g, "[token]")
    .replace(/\d{6,}/g, "[number]")
    .slice(0, 1000);
}

/** Keeps the path and query names, drops query values and the hash. */
export function scrubUrl(raw: string): string {
  try {
    const u = new URL(raw, location.href);
    const keys = [...u.searchParams.keys()].map((k) => `${k}=…`).join("&");
    return u.origin + scrub(u.pathname) + (keys ? `?${keys}` : "");
  } catch { return "[invalid url]"; }
}

/** "Asha K-12" becomes "aaaa a-99": same shape, none of the content. */
export const shape = (v: string) =>
  v.slice(0, 100).replace(/\p{L}/gu, "a").replace(/\p{N}/gu, "9");
