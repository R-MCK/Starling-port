import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("index.html entry point", () => {
  it("explains the required preview server when opened directly", () => {
    const html = readFileSync("index.html", "utf8");

    expect(html).toContain('id="direct-file-help" hidden');
    expect(html).toContain('window.location.protocol === "file:"');
    expect(html).toContain("npm run dev");
    expect(html).toContain("http://localhost:5173");
  });
});
