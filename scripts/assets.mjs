import { cpSync, rmSync, writeFileSync } from "node:fs";

const out = "apps/api/public";
rmSync(out, { recursive: true, force: true });
cpSync("apps/dashboard/dist", out, { recursive: true });
cpSync("packages/recorder/dist/recorder.js", `${out}/recorder.js`);
// the replay frame inherits this policy, a second guard against recorded scripts
writeFileSync(`${out}/_headers`, `/*
  Content-Security-Policy: script-src 'self'; object-src 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
`);
