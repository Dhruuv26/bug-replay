import type { Report } from "./index";

// captured before init() wraps fetch, so our own failures are not recorded
const nativeFetch = window.fetch.bind(window);

const gzip = (value: unknown) => new Response(
  new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("gzip"))
).arrayBuffer();

export const sendTo = (api: string, key: string, visitor?: string | null) => async (report: Report) => {
  try {
    let body = await gzip(report);
    // too big: keep the steps and logs, drop the recording
    if (body.byteLength > 500 * 1024) body = await gzip({ ...report, events: [] });
    const { name, message, stack } = report.error;
    const res = await nativeFetch(`${api}/v1/reports`, {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Project-Key": key,
        ...(visitor && { "X-Demo-Visitor": visitor }),
        "X-Report-Meta": encodeURIComponent(JSON.stringify({ name,
          message: message.slice(0, 300), stack: stack.slice(0, 500), url: report.url.slice(0, 300) })),
      },
    });
    if (!res.ok) console.info(`[bug-replay] upload rejected (${res.status})`);
  } catch { console.info("[bug-replay] upload failed"); }
};
