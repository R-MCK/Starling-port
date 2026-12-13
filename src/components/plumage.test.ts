import { expect, it } from "vitest";
import { plumage } from "./plumage";

it("keeps every mesh within the WebGL unsigned short index range", () => {
  let previous = 0;
  for (const level of [0, 1, 2]) {
    const { vertices, indices } = plumage(level);
    const count = vertices.length / 7;
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect(count).toBeLessThan(65536);
    expect(indices.length % 3).toBe(0);
    expect(indices.every(index => index < count)).toBe(true);
    expect(indices.length).toBeGreaterThan(previous);
    previous = indices.length;
  }
});

it("pairs the flight feathers across both wings and fans the tail", () => {
  const { vertices } = plumage(2);
  function feathers(part: number) {
    const ids = new Set<number>();
    for (let i = 0; i < vertices.length; i += 7) {
      if (vertices[i + 5] === part) ids.add(vertices[i + 6]);
    }
    return ids;
  }
  expect(feathers(4).size).toBe(18);
  expect(feathers(-4)).toEqual(feathers(4));
  expect(feathers(6).size).toBe(12);
});
