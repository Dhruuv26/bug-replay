import { remember, scrub, shape } from "./scrub";

export type Locator =
  | { by: "testid"; value: string }
  | { by: "role"; role: "button" | "link"; name: string }
  | { by: "label"; value: string }
  | { by: "css"; value: string };
export type Step = { at: number; action: "click" | "fill" | "check" | "select"; target: Locator;
  value?: string; checked?: boolean };

const MASKED = "[data-mask], [data-block], [contenteditable]:not([contenteditable=false])";

function cssPath(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const parent = el.parentElement;
  if (!parent) return el.tagName.toLowerCase();
  const n = [...parent.children].indexOf(el) + 1;
  return `${cssPath(parent)} > ${el.tagName.toLowerCase()}:nth-child(${n})`;
}

function labelText(el: Element): string {
  const label = (el as HTMLInputElement).labels?.[0];
  if (!label) return "";
  const copy = label.cloneNode(true) as Element;
  copy.querySelectorAll("input, select, textarea").forEach((n) => n.remove());
  return copy.textContent?.trim() ?? "";
}

function locate(el: Element): Locator {
  const id = el.getAttribute("data-testid");
  if (id) return { by: "testid", value: id };
  if (!el.closest(MASKED)) {
    const aria = el.getAttribute("aria-label");
    const role = el.matches("button") ? "button" : el.matches("a[href]") ? "link" : null;
    const name = scrub(aria ?? el.textContent?.trim() ?? "");
    if (role && name) return { by: "role", role, name };
    const label = aria ?? labelText(el);
    if (label) return { by: "label", value: scrub(label) };
  }
  return { by: "css", value: cssPath(el) };
}

export function watchSteps(keepShape: boolean, push: (s: Step) => void) {
  addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const el = e.target.closest("button, a, [role=button], [data-testid]") ??
      (e.target.matches("input, select, textarea, label") ? null : e.target);
    if (el) push({ at: Date.now(), action: "click", target: locate(el) });
  }, true);

  const onValue = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement)) return;
    const at = Date.now(), target = locate(el);
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      push({ at, action: "check", target, checked: el.checked });
      return;
    }
    if (el instanceof HTMLSelectElement) {
      push({ at, action: "select", target });
      return;
    }
    remember(el.value);
    const secret = !keepShape || el.matches("[type=password], [data-mask]");
    push({ at, action: "fill", target, value: secret ? "[masked]" : shape(el.value) });
  };
  // "input" rather than "change", so a value is logged even if Enter submits at once
  addEventListener("input", onValue, true);
}
