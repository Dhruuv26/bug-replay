import { useState } from "react";
import type { Report } from "@bug-replay/recorder";
import { generateTest } from "./generate";

export function TestPanel({ report }: { report: Report }) {
  const [out, setOut] = useState<ReturnType<typeof generateTest>>();
  const [status, setStatus] = useState("");
  if (!out) return <p><button onClick={() => setOut(generateTest(report))}>Generate test</button></p>;

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([out!.code], { type: "text/plain" }));
    a.download = "bug.spec.ts";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const copy = () => navigator.clipboard.writeText(out.code)
    .then(() => setStatus("Copied."), () => setStatus("Couldn’t copy. Select the code instead."));

  return (
    <section>
      <h3>Playwright test</h3>
      <p><button onClick={copy}>Copy</button> <button onClick={download}>Download bug.spec.ts</button>{" "}
        <span role="status">{status}</span></p>
      <p>Read the code before running it. It is built from data sent by a visitor’s browser.</p>
      <pre>{out.code}</pre>
      <h3>What this test can’t reproduce</h3>
      <ul className="gaps">{out.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
    </section>
  );
}
