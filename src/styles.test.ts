import { describe, expect, it } from "vitest";
import stylesheet from "./styles.css?raw";

describe("Portfolio stylesheet", () => {
  it("keeps focus visible and motion opt-in for compatible devices", () => {
    expect(stylesheet).toContain("min-height: 44px");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: no-preference)");
  });
});
