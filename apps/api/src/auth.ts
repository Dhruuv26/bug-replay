import { Buffer } from "node:buffer";
import { neon } from "@neondatabase/serverless";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import type { Env } from "./env";

type User = { kind: "gh" | "demo"; id: string; name: string };
type App = { Bindings: Env; Variables: { user: User } };
export const web = new Hono<App>();

const home = (c: Context<App>) => c.env.DASHBOARD_URL ?? "http://localhost:5174";
const options = (c: Context<App>, maxAge: number) => ({ httpOnly: true, sameSite: "Lax" as const,
  path: "/", maxAge, secure: new URL(c.req.url).protocol === "https:" });

async function signIn(c: Context<App>, user: User, seconds: number) {
  if (!c.env.SESSION_SECRET) throw new Error("SESSION_SECRET is not set");
  const value = JSON.stringify({ ...user, exp: Date.now() + seconds * 1000 });
  await setSignedCookie(c, "session", value, c.env.SESSION_SECRET, options(c, seconds));
}
async function current(c: Context<App>): Promise<User | null> {
  const raw = await getSignedCookie(c, c.env.SESSION_SECRET, "session");
  if (!raw) return null;
  const s = JSON.parse(raw);
  return s.exp > Date.now() ? s : null;
}

web.get("/auth/github", (c) => {
  if (!c.env.GITHUB_CLIENT_ID) return c.text("GitHub sign-in is not set up on this server.", 503);
  const state = crypto.randomUUID();
  setCookie(c, "state", state, options(c, 600));
  const query = new URLSearchParams({ client_id: c.env.GITHUB_CLIENT_ID, state,
    redirect_uri: `${new URL(c.req.url).origin}/auth/callback` });
  return c.redirect(`https://github.com/login/oauth/authorize?${query}`);
});

web.get("/auth/callback", async (c) => {
  const { code, state } = c.req.query();
  if (!code || !state || state !== getCookie(c, "state"))
    return c.text("Sign-in expired. Go back and try again.", 400);
  const token = await (await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: c.env.GITHUB_CLIENT_ID,
      client_secret: c.env.GITHUB_CLIENT_SECRET, code }),
  })).json() as { access_token?: string };
  if (!token.access_token) return c.text("GitHub rejected the sign-in. Check the client secret.", 401);
  const res = await fetch("https://api.github.com/user", { headers: {
    Authorization: `Bearer ${token.access_token}`, "User-Agent": "bug-replay" } });
  if (!res.ok) return c.text("Couldn't read your GitHub account.", 502);
  const user = await res.json() as { id: number; login: string };
  deleteCookie(c, "state", { path: "/" });
  await signIn(c, { kind: "gh", id: String(user.id), name: user.login }, 7 * 86400);
  return c.redirect(home(c));
});

web.post("/auth/demo", async (c) => {
  await signIn(c, { kind: "demo", id: crypto.randomUUID(), name: "Demo visitor" }, 86400);
  return c.redirect(home(c), 303);
});
web.post("/auth/logout", (c) => {
  deleteCookie(c, "session", { path: "/" });
  return c.redirect(home(c), 303);
});

web.use("/admin/*", async (c, next) => {
  const user = await current(c);
  if (!user) return c.json({ error: "Sign in first" }, 401);
  c.set("user", user);
  await next();
});

// exactly one of these is set; comparing with null matches nothing
const scope = (u: User) => ({ owner: u.kind === "gh" ? u.id : null,
  visitor: u.kind === "demo" ? u.id : null });

web.get("/admin/me", (c) => {
  const u = c.get("user");
  const shop = c.env.SHOP_URL ?? "http://localhost:5173";
  return c.json({ kind: u.kind, name: u.name, api: new URL(c.req.url).origin,
    shopUrl: u.kind === "demo" ? `${shop}/?demo=${u.id}` : shop });
});

web.get("/admin/projects", async (c) => c.json(await neon(c.env.DATABASE_URL)`
  select key, name, origins from projects where owner_id = ${scope(c.get("user")).owner}::bigint
  order by id`));

web.post("/admin/projects", async (c) => {
  const { owner } = scope(c.get("user"));
  if (!owner) return c.json({ error: "Sign in with GitHub to create a project." }, 403);
  const body = await c.req.json().catch(() => null) as { name?: string; origin?: string } | null;
  const name = body?.name?.trim().slice(0, 60);
  let url: URL;
  try { url = new URL(body?.origin ?? ""); } catch {
    return c.json({ error: "Enter a full address, such as https://example.com" }, 400);
  }
  if (!name || !/^https?:$/.test(url.protocol))
    return c.json({ error: "Enter a name and an http or https address." }, 400);
  const key = `pk_${crypto.randomUUID().replaceAll("-", "")}`;
  const rows = await neon(c.env.DATABASE_URL)`
    insert into projects (key, name, origins, owner_id)
    select ${key}, ${name}, array[${url.origin}], ${owner}::bigint
    where (select count(*) from projects where owner_id = ${owner}::bigint) < 3 returning key`;
  return rows.length ? c.json({ key }, 201) : c.json({ error: "The limit is 3 projects." }, 403);
});

web.get("/admin/groups", async (c) => {
  const { owner, visitor } = scope(c.get("user"));
  return c.json(await neon(c.env.DATABASE_URL)`
    select g.id, g.name, g.message, p.name as project, max(s.created_at) as last_seen,
      case when ${owner}::bigint is null then count(*)::int else g.count end as count
    from sessions s join error_groups g on g.id = s.group_id join projects p on p.id = g.project_id
    where p.owner_id = ${owner}::bigint or (p.is_demo and s.visitor = ${visitor}::uuid)
    group by g.id, p.name order by last_seen desc limit 100`);
});

web.get("/admin/groups/:id{[0-9]{1,9}}/sessions", async (c) => {
  const { owner, visitor } = scope(c.get("user"));
  return c.json(await neon(c.env.DATABASE_URL)`
    select s.id, s.url, s.created_at from sessions s
    join error_groups g on g.id = s.group_id join projects p on p.id = g.project_id
    where g.id = ${Number(c.req.param("id"))}
      and (p.owner_id = ${owner}::bigint or (p.is_demo and s.visitor = ${visitor}::uuid))
    order by s.created_at desc limit 20`);
});

web.get("/admin/sessions/:id{[0-9a-f-]{36}}", async (c) => {
  const { owner, visitor } = scope(c.get("user"));
  const [row] = await neon(c.env.DATABASE_URL)`
    select encode(s.payload, 'base64') as data from sessions s
    join error_groups g on g.id = s.group_id join projects p on p.id = g.project_id
    where s.id = ${c.req.param("id")}
      and (p.owner_id = ${owner}::bigint or (p.is_demo and s.visitor = ${visitor}::uuid))`;
  if (!row) return c.notFound();
  return c.body(Buffer.from(row.data, "base64"), 200, { "Content-Type": "application/octet-stream" });
});
