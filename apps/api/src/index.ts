import { neon } from "@neondatabase/serverless";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { Buffer } from "node:buffer";
import { web } from "./auth";
import type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>();
const MAX = 500 * 1024;

async function hash(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Buffer.from(bytes).toString("hex").slice(0, 32);
}

app.use("/v1/*", cors({ origin: "*", allowMethods: ["POST"],
  allowHeaders: ["Content-Type", "X-Project-Key", "X-Report-Meta", "X-Demo-Visitor"] }));

app.post("/v1/reports",
  bodyLimit({ maxSize: MAX, onError: (c) => c.json({ error: "Report is over 500 KB" }, 413) }),
  async (c) => {
    const sql = neon(c.env.DATABASE_URL);
    const hit = async (bucket: string) => {
      const [row] = await sql`insert into rate_limits values (${bucket}, 1)
        on conflict (bucket) do update set hits = rate_limits.hits + 1 returning hits`;
      return row.hits as number;
    };
    const minute = Math.floor(Date.now() / 60_000);
    const ip = await hash(c.req.header("cf-connecting-ip") ?? "local");
    // limit by address first, so bad keys are limited too
    if (await hit(`ip:${ip}:${minute}`) > 10) return c.json({ error: "Too many reports" }, 429);

    const [project] = await sql`select id, origins, is_demo from projects
      where key = ${c.req.header("x-project-key") ?? ""}`;
    if (!project) return c.json({ error: "Unknown project key" }, 401);
    if (!(project.origins as string[]).includes(c.req.header("origin") ?? ""))
      return c.json({ error: "Origin not allowed for this project" }, 403);
    if (await hit(`project:${project.id}:${minute}`) > 30)
      return c.json({ error: "Too many reports" }, 429);

    let name: string, message: string, stack: string, url: string;
    try {
      const m = JSON.parse(decodeURIComponent(c.req.header("x-report-meta") ?? ""));
      [name, message, stack, url] = [m.name, m.message, m.stack, m.url]
        .map((v) => String(v ?? "").slice(0, 500));
    } catch { return c.json({ error: "Bad report metadata" }, 400); }

    const body = new Uint8Array(await c.req.arrayBuffer());
    if (body[0] !== 0x1f || body[1] !== 0x8b) return c.json({ error: "Body must be gzip" }, 400);

    const tag = c.req.header("x-demo-visitor") ?? "";
    const visitor = project.is_demo && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(tag) ? tag : null;

    const frame = stack.split("\n").find((l) => /:\d+:\d+/.test(l)) ?? "";
    const fingerprint = await hash(
      [name, message.replace(/\d+/g, "N"), frame.replace(/\?[^:)]*/g, "").trim()].join("|"));

    const [saved] = await sql`
      with g as (
        insert into error_groups (project_id, fingerprint, name, message)
        values (${project.id}, ${fingerprint}, ${name}, ${message})
        on conflict (project_id, fingerprint)
        do update set count = error_groups.count + 1, last_seen = now()
        returning id)
      insert into sessions (group_id, url, visitor, payload)
      select id, ${url}, ${visitor}::uuid, decode(${Buffer.from(body).toString("base64")}, 'base64') from g
      returning id, group_id`;

    // retention: demo 1 day, others 14; 20 per error and visitor; 500 per project
    await sql`delete from sessions where created_at < now() - interval '14 days'
      or (visitor is not null and created_at < now() - interval '1 day')
      or id in (select id from sessions where group_id = ${saved.group_id}
        and visitor is not distinct from ${visitor}::uuid order by created_at desc offset 20)
      or id in (select s.id from sessions s join error_groups g on g.id = s.group_id
        where g.project_id = ${project.id} order by s.created_at desc offset 500)
      or id in (select id from sessions order by created_at desc offset 1500)`; // keeps under 1 GB
    await sql`delete from rate_limits where split_part(bucket, ':', 3)::bigint < ${minute - 1}`;
    return c.json({ id: saved.id }, 201);
  });

app.route("/", web);
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Server error" }, 500);
});

export default app;
