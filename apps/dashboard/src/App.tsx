import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import type { Report } from "@bug-replay/recorder";
import { getGroups, getReport, getSessions, type Group, type Session } from "./api";
import { Account, type Me } from "./Gate";
import { Replay } from "./Replay";
import { TestPanel } from "./TestPanel";

function useLoad<T>(load: (() => Promise<T>) | null) {
  const [state, set] = useState<{ data?: T; error?: string; busy: boolean }>({ busy: false });
  useEffect(() => {
    if (!load) return set({ busy: false });
    let live = true;
    set((s) => ({ data: s.data, busy: true }));
    load().then((data) => live && set({ data, busy: false }),
      (e: Error) => live && set({ error: e.message, busy: false }));
    return () => { live = false; };
  }, [load]);
  return state;
}

const time = (s: string) => new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const target = (t: Report["steps"][number]["target"]) =>
  t.by === "role" ? `${t.role} “${t.name}”` : `${t.by} “${t.value}”`;

export function App({ me }: { me: Me }) {
  const [refresh, setRefresh] = useState(0);
  const [groupId, setGroupId] = useState<number>();
  const [picked, setPicked] = useState<string>();

  const groups = useLoad(useCallback(() => getGroups(), [refresh]));
  const current = groups.data?.find((g) => g.id === groupId) ?? groups.data?.[0];
  const id = current?.id;
  const sessions = useLoad<Session[]>(
    useCallback(() => (id ? getSessions(id) : Promise.resolve([])), [id, refresh]));
  const sessionId = sessions.data?.find((s) => s.id === picked)?.id ?? sessions.data?.[0]?.id;
  const report = useLoad<Report | null>(
    useCallback(() => (sessionId ? getReport(sessionId) : Promise.resolve(null)), [sessionId]));
  const r = report.busy ? undefined : report.data;

  function arrows(e: KeyboardEvent<HTMLUListElement>) {
    const dir = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    const next = buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + dir];
    if (dir && next) { e.preventDefault(); next.focus(); next.click(); }
  }

  return (
    <div className="shell">
      <header>
        <h1>bug-replay</h1>
        <Account me={me} />
        <button onClick={() => setRefresh(refresh + 1)} disabled={groups.busy}>
          {groups.busy ? "Loading…" : "Refresh"}
        </button>
      </header>

      <nav aria-label="Errors">
        {groups.error && <p role="alert">{groups.error}</p>}
        {groups.data?.length === 0 && <p>{me.kind === "demo" ? "No errors yet. Open the demo shop, apply the coupon FREE, then click Refresh." : "No errors yet. Add a project and paste its script into your site."}</p>}
        <ul onKeyDown={arrows}>
          {groups.data?.map((g) => (
            <li key={g.id}>
              <button aria-current={g.id === id} onClick={() => setGroupId(g.id)}>
                <strong>{g.name}</strong><span className="count">{g.count}×</span>
                <span className="message">{g.message}</span>
                <small>{g.project}, {time(g.last_seen)}</small>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <Replay key={sessionId} report={r}>
        {!current ? <p>Select an error to see what led to it.</p> : <>
          <h2>{current.name}: {current.message}</h2>
          {(sessions.error || report.error) && <p role="alert">{sessions.error ?? report.error}</p>}
          {(sessions.busy || report.busy) && <p>Loading session…</p>}
          {r && <>
            <TestPanel report={r} />
            <h3>Steps before the error</h3>
            {r.steps.length === 0 ? <p>No clicks or typing were recorded.</p> : (
              <ol>{r.steps.map((s, i) => (
                <li key={i}>{s.action} {target(s.target)} <code>{s.value}</code></li>
              ))}</ol>
            )}
            <h3>Stack trace</h3>
            <pre>{r.error.stack || "No stack trace was captured."}</pre>
          </>}
        </>}
      </Replay>

      <aside aria-label="Session details">
        {sessions.data && sessions.data.length > 0 && (
          <label>Session
            <select value={sessionId} onChange={(e) => setPicked(e.target.value)}>
              {sessions.data.map((s) => <option key={s.id} value={s.id}>{time(s.created_at)}</option>)}
            </select>
          </label>
        )}
        {r && <>
          <dl>
            <dt>Page</dt><dd>{r.url}</dd>
            <dt>Window</dt><dd>{r.viewport.join(" × ")}</dd>
            <dt>Browser</dt><dd>{r.userAgent}</dd>
          </dl>
          <h3>Console</h3>
          {r.console.length ? r.console.map((l, i) => <pre key={i}>{l.text}</pre>) : <p>No warnings or errors logged.</p>}
          <h3>Failed requests</h3>
          {r.network.length ? r.network.map((n, i) => <pre key={i}>{n.status || "failed"} {n.method} {n.url}</pre>) : <p>None.</p>}
        </>}
      </aside>
    </div>
  );
}
