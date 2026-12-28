import type { Report } from "@bug-replay/recorder";

type Target = Report["steps"][number]["target"];
// Report data comes from strangers' browsers. It only ever enters the code through q().
const q = (v: unknown) => JSON.stringify(String(v));

function locator(t: Target) {
  if (t.by === "testid") return `page.getByTestId(${q(t.value)})`;
  if (t.by === "role")
    return `page.getByRole(${q(t.role)}, { name: ${q(t.name)}, exact: true })`;
  if (t.by === "label") return `page.getByLabel(${q(t.value)}, { exact: true })`;
  return `page.locator(${q(t.value)})`;
}

export function generateTest(r: Report) {
  const gaps = new Set([
    "Logins, cookies, stored data and server data are not restored.",
    "Original timing is not reproduced.",
    "If several elements share a name, the test uses the first one.",
  ]);
  const lines = r.steps.map((s) => {
    const el = `${locator(s.target)}.first()`;
    if (/\[(typed|number|email|token)\]/.test(JSON.stringify(s.target)))
      gaps.add("A locator contains removed private text. Edit it before running.");
    if (s.target.by === "css") gaps.add("Some locators depend on page structure and may break.");
    if (s.action === "click") return `await ${el}.click();`;
    if (s.action === "check") return `await ${el}.setChecked(${Boolean(s.checked)});`;
    if (s.action === "select") {
      gaps.add("Dropdown choices are not recorded. Add selectOption() where marked.");
      return `// TODO: choose an option in this dropdown\nawait ${el}.focus();`;
    }
    if (s.value === "[masked]") {
      gaps.add("Masked values are unknown. Replace every REPLACE_ME.");
      return `await ${el}.fill("REPLACE_ME");`;
    }
    gaps.add("Typed values are stand-ins with the same shape, such as aaaa for FREE.");
    return `await ${el}.fill(${q(s.value)});`;
  });
  if (r.steps.length === 0) gaps.add("No steps were recorded, so the test only loads the page.");
  if (r.steps.length >= 50) gaps.add("Only the last 50 steps were kept.");
  if (r.network.length) gaps.add("Failed requests are not mocked. The server must fail the same way.");
  if (/…|\[(number|email|token|typed)\]/.test(r.url)) gaps.add("The page address was edited for privacy. Check it.");

  const code = `import { expect, test } from "@playwright/test";

// Fails while the bug exists, and passes once no page error occurs.
test(${q(`${r.error.name}: ${r.error.message}`)}, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: ${Number(r.viewport[0])}, height: ${Number(r.viewport[1])} });
  await page.goto(${q(r.url)});

${lines.map((l) => l.replace(/^/gm, "  ")).join("\n")}

  await page.waitForTimeout(1000); // let async errors surface
  expect(errors).toEqual([]);
});
`;
  return { code, gaps: [...gaps] };
}
