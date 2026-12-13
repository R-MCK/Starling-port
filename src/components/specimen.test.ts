import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { decodeSpecimen } from "./specimen";
import { plumage } from "./plumage";

it("loads the flight-ready AV581 body and pairs it with just the wings and tail", () => {
  const bytes = readFileSync("public/av581.bin");
  const {vertices, indices} = decodeSpecimen(Uint8Array.from(bytes).buffer);
  expect(indices.length).toBeGreaterThan(30000);
  expect(vertices.every((v,i) => i%7 !== 5 || v === 8)).toBe(true);
  const wings = plumage(2, true);
  expect(wings.vertices.every((v,i) => i%7 !== 5 || (Math.abs(v)>=3 && Math.abs(v)<=6))).toBe(true);
  const atlas = readFileSync("public/av581-feathers.webp");
  expect(atlas.toString("ascii", 8, 12)).toBe("WEBP");
  expect(bytes.length + atlas.length + readFileSync("public/av581.webp").length).toBeLessThan(1600000);
});

it("uses the original AV581 vertices and UVs for the lighter flight mesh", () => {
  const body = decodeSpecimen(Uint8Array.from(readFileSync("public/av581.bin")).buffer);
  const flight = new Uint16Array(Uint8Array.from(readFileSync("public/av581-flight.bin")).buffer);
  expect(flight.length % 3).toBe(0);
  expect(flight.length).toBeGreaterThan(3000);
  expect(flight.length).toBeLessThan(body.indices.length / 10);
  expect(flight.every(i => i < body.vertices.length / 7)).toBe(true);
});
