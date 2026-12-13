import { expect, it, vi } from "vitest";
import { makeFlock, paint } from "./flight";

const draw = vi.hoisted(() => vi.fn());
vi.mock("./model", () => ({
  closeUpRenderer: () => ({ loading: () => false, begin() {}, draw }),
}));

it.each([[390,844], [1120,720]])("keeps first-person neighbours in 3D at %i × %i under load", (w,h) => {
  const flock = makeFlock(4, 42);
  flock.focus = 0;
  flock.eyes = {yaw:0, pitch:0, roll:0};
  flock.close = 1;
  flock.quality = .45;
  flock.birds.forEach((bird,i) => Object.assign(bird,{x:0, y:0, z:i ? -8-i*2 : 0}));
  draw.mockClear();
  paint({clearRect(){}} as unknown as CanvasRenderingContext2D, flock, w, h);
  expect(draw.mock.calls.map(call => [call[3],call.at(-1)])).toEqual([
    [14,false], [12,false], [10,true],
  ]);
});
