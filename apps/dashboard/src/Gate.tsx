import { useEffect, useState, type FormEvent } from "react";
import { App } from "./App";

export type Me = { kind: "gh" | "demo"; name: string; api: string; shopUrl: string };
type Project = { key: string; name: string; origins: string[] };

export function Gate() {
  const [me, setMe] = useState<Me | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/admin/me").then(async (r) => {
      if (r.status === 401) return setMe(null);
      if (!r.ok) throw new Error();
      setMe(await r.json());
    }).catch(() => setError("Couldn’t reach the API. Check that it is running, then reload."));
  }, []);
  if (error) return <p className="signin" role="alert">{error}</p>;
  if (me === undefined) return <p className="signin">Loading…</p>;
  if (me) return <App me={me} />;
  return (
    <div className="signin">
      <h1>bug-replay</h1>
      <p>See what a visitor did before your site threw an error.</p>
      <p><a href="/auth/github">Sign in with GitHub</a></p>
      <form method="post" action="/auth/demo"><button>Try the demo without an account</button></form>
      <h2>Use it on your site</h2>
      <ol>
        <li>Sign in with GitHub and open <strong>Projects</strong>.</li>
        <li>Add your site’s exact address, such as <code>https://www.example.com</code>.</li>
        <li>Paste the script tag shown there into your page’s <code>&lt;head&gt;</code>, before your other scripts:
          <pre>{`<script src="${location.origin}/recorder.js"
  data-key="pk_your_key"
  data-api="${location.origin}"></script>`}</pre></li>
        <li>Deploy your site. When it throws an uncaught error, click <strong>Refresh</strong> in your dashboard.</li>
      </ol>
      <p>Typed input is masked before it leaves the browser. Add <code>data-mask</code> to text that shows personal data.
        Each account can have 3 projects, and this free service suits small sites.</p>
    </div>
  );
}

export function Account({ me }: { me: Me }) {
  const [projects, setProjects] = useState<Project[]>();
  const [error, setError] = useState("");
  const load = () => fetch("/admin/projects").then((r) => r.ok ? r.json() : Promise.reject())
    .then(setProjects, () => setError("Couldn’t load projects."));

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const res = await fetch("/admin/projects", { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!res.ok) return setError((await res.json().catch(() => null))?.error ?? "Couldn’t create it.");
    setError(""); form.reset(); load();
  }

  return (
    <div className="account">
      <a href={me.shopUrl} target="_blank" rel="noreferrer">Open demo shop</a>
      {me.kind === "gh" && (
        <details onToggle={(e) => e.currentTarget.open && load()}>
          <summary>Projects</summary>
          <div className="panel">
            {projects?.length === 0 && <p>No projects yet. Add your site below.</p>}
            {projects?.map((p) => (
              <div key={p.key}>
                <strong>{p.name}</strong> {p.origins[0]}
                <pre>{`<script src="${me.api}/recorder.js" data-key="${p.key}" data-api="${me.api}"></script>`}</pre>
              </div>
            ))}
            <form onSubmit={create}>
              <label>Name <input name="name" required maxLength={60} /></label>
              <label>Site address <input name="origin" type="url" required placeholder="https://example.com" /></label>
              <button>Add project</button>
            </form>
            {error && <p role="alert">{error}</p>}
          </div>
        </details>
      )}
      <span>{me.name}</span>
      <form method="post" action="/auth/logout"><button>Sign out</button></form>
    </div>
  );
}
