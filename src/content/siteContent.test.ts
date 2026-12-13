import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { siteContent } from "./siteContent";

it("keeps the static contact and personal copy in sync", () => {
  const html = readFileSync("index.html", "utf8").split("<noscript>")[1];
  for (const text of Object.values(siteContent)) expect(html).toContain(text);
  expect(html).not.toContain("<article");
});
