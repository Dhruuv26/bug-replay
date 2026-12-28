import { record } from "@rrweb/record";
import { scrub, scrubUrl } from "./scrub";
import { watchSteps, type Step } from "./steps";

export type Report = {
  version: 1;
  error: { name: string; message: string; stack: string; at?: number };
  url: string; userAgent: string; viewport: [number, number];
  steps: Step[];
  console: { at: number; level: "error" | "warn"; text: string }[];
  network: { at: number; method: string; url: string; status: number }[];
  events: unknown[];
};
type Options = { onReport: (r: Report) => void; keepShape?: boolean };

let started = false;

function cap<T>(list: T[], item: T, max: number) {
  list.push(item);
  if (list.length > max) list.shift();
}

export function init({ onReport, keepShape = false }: Options) {
  if (started) return;
  started = true;

  const steps: Step[] = [], logs: Report["console"] = [], network: Report["network"] = [];
  let segments: unknown[][] = [[]];
  const seen = new Set<string>();

  record({
    emit(event, isCheckout) {
      // a checkout emits a fresh full snapshot; keep this segment and the one before
      if (isCheckout && segments[segments.length - 1].length > 2) {
        segments = [segments[segments.length - 1], []];
      }
      const e = event.type === 4 // Meta event carries the page URL
        ? { ...event, data: { ...event.data, href: scrubUrl(event.data.href) } }
        : event;
      segments[segments.length - 1].push(e);
    },
    checkoutEveryNms: 30_000,
    maskAllInputs: true,
    maskTextSelector: "[data-mask], [contenteditable]:not([contenteditable=false])",
    blockSelector: "[data-block]",
  });

  watchSteps(keepShape, (step) => {
    const last = steps[steps.length - 1];
    // merge keystrokes in the same field into one step
    if (step.action === "fill" && last?.action === "fill" &&
        JSON.stringify(last.target) === JSON.stringify(step.target)) steps.pop();
    cap(steps, step, 50);
  });

  for (const level of ["error", "warn"] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      const text = args.map((a) => typeof a === "string" ? a
        : a instanceof Error ? `${a.name}: ${a.message}` : "[object]").join(" ");
      cap(logs, { at: Date.now(), level, text: scrub(text) }, 30);
      original(...args);
    };
  }

  const failed = (method: string, url: string, status: number) =>
    cap(network, { at: Date.now(), method, url: scrubUrl(url), status }, 30);

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, initArg) => {
    const req = input instanceof Request ? input : null;
    const method = initArg?.method ?? req?.method ?? "GET";
    const url = req?.url ?? String(input);
    try {
      const res = await originalFetch(input, initArg);
      if (!res.ok && res.type !== "opaque") failed(method, url, res.status);
      return res;
    } catch (err) { failed(method, url, 0); throw err; }
  };

  // Chromium raises no unhandledrejection when response.json() fails to parse.
  // Parsing the text in script code does, and handled errors stay handled.
  Response.prototype.json = async function (this: Response) {
    return JSON.parse(await this.text());
  };

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]
  ) {
    this.addEventListener("loadend", () => {
      if (this.status === 0 || this.status >= 400) failed(method, String(url), this.status);
    }, { once: true });
    return (open as (...a: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof open;

  function report(thrown: unknown, fallback: string) {
    const err = thrown instanceof Error ? thrown : new Error(fallback);
    const error = { at: Date.now(), name: err.name, message: scrub(err.message),
      stack: (err.stack ?? "").split("\n").slice(0, 15).map(scrub).join("\n") };
    const key = error.name + error.message;
    if (seen.has(key) || seen.size >= 5) return;
    seen.add(key);
    // short delay so the replay includes what the page did after the error
    setTimeout(() => onReport({
      version: 1, error, url: scrubUrl(location.href), userAgent: navigator.userAgent,
      viewport: [innerWidth, innerHeight], steps: [...steps], console: [...logs],
      network: [...network], events: segments.flat(),
    }), 500);
  }
  addEventListener("error", (e) => report(e.error, e.message));
  addEventListener("unhandledrejection", (e) => report(e.reason, String(e.reason)));
}
export { sendTo } from "./send";
