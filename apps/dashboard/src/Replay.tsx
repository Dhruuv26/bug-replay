import { useEffect, useRef, useState, type ReactNode } from "react";
import { Replayer } from "@rrweb/replay";
import "@rrweb/replay/dist/style.css";
import type { Report } from "@bug-replay/recorder";

type Mark = { at: number; label: string; symbol: string };
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function Replay({ report, children }: { report?: Report | null; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<Replayer>(null);
  const [meta, setMeta] = useState<{ startTime: number; totalTime: number }>();
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    setFailed("");
    setMeta(undefined);
    const root = stage.current;
    if (!root || !report) return;
    if (report.events.length < 2) {
      setFailed("This session has no recording, only steps and logs.");
      return;
    }
    let size = { width: report.viewport[0], height: report.viewport[1] };
    const fit = () => {
      const wrapper = root.querySelector<HTMLElement>(".replayer-wrapper");
      const scale = Math.min(root.clientWidth / size.width, root.clientHeight / size.height, 1);
      if (wrapper) wrapper.style.transform = `scale(${scale})`;
    };
    const watcher = new ResizeObserver(fit);
    try {
      // the replay iframe is sandboxed, so scripts from the recorded page do not run
      const replayer = new Replayer(report.events as ConstructorParameters<typeof Replayer>[0],
        { root, mouseTail: false });
      player.current = replayer;
      replayer.on("resize", (d) => { size = d as typeof size; fit(); });
      replayer.on("finish", () => setPlaying(false));
      setMeta(replayer.getMetaData());
      replayer.pause(0);
      watcher.observe(root);
      fit();
    } catch { setFailed("This recording couldn’t be played. The steps and logs are still below."); }
    return () => {
      watcher.disconnect();
      player.current?.destroy();
      player.current = null;
      root.replaceChildren();
    };
  }, [report]);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      setNow(player.current?.getCurrentTime() ?? 0);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const total = meta?.totalTime ?? 0;
  function seek(ms: number) {
    const t = Math.max(0, Math.min(ms, total));
    player.current?.pause(t);
    setNow(t);
    setPlaying(false);
  }
  function toggle() {
    if (playing) return seek(now);
    const from = now >= total ? 0 : now;
    player.current?.play(from);
    setPlaying(true);
  }
  function changeSpeed(value: number) {
    player.current?.setConfig({ speed: value });
    setSpeed(value);
  }

  const lanes: [string, Mark[]][] = !report ? [] : [
    ["Clicks", report.steps.filter((s) => s.action === "click").map((s) => ({ at: s.at, symbol: "●",
      label: "name" in s.target ? s.target.name : s.target.value }))],
    ["Console", [
      ...report.console.map((l) => ({ at: l.at, symbol: "▲", label: l.text })),
      ...(report.error.at ? [{ at: report.error.at, symbol: "✕", label: report.error.message }] : [])]],
    ["Network", report.network.map((n) => ({ at: n.at, symbol: "✕", label: `${n.status} ${n.url}` }))],
  ];

  return (
    <>
      <main>
        <div className="stage" ref={stage} hidden={!report || !!failed} />
        {failed && <p role="alert">{failed}</p>}
        {children}
      </main>
      {meta && !failed && (
        <section className="timeline" aria-label="Timeline">
          <div className="lane">
            <span>
              <button onClick={toggle}>{playing ? "Pause" : "Play"}</button>{" "}
              <select aria-label="Speed" value={speed} onChange={(e) => changeSpeed(Number(e.target.value))}>
                {[0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>
            </span>
            <input type="range" aria-label="Position" aria-valuetext={clock(now)} min={0} max={total}
              value={now} onChange={(e) => seek(Number(e.target.value))} />
            <span>{clock(now)} / {clock(total)}</span>
          </div>
          {lanes.map(([name, marks]) => (
            <div className="lane" key={name}>
              <span>{name}</span>
              <div className="track">
                {marks.filter((m) => m.at >= meta.startTime).map((m, i) => {
                  const offset = Math.min(m.at - meta.startTime, total);
                  return (
                    <button key={i} className={name} title={m.label} aria-label={`${name}: ${m.label}, at ${clock(offset)}`}
                      style={{ left: `${total ? (offset / total) * 100 : 0}%` }} onClick={() => seek(offset)}>
                      {m.symbol}
                    </button>
                  );
                })}
              </div>
              <span />
            </div>
          ))}
        </section>
      )}
    </>
  );
}
