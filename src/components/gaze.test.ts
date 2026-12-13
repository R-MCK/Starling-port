import { expect, it } from "vitest";
import { Gaze, glanceAngles } from "./gaze";
import { birdFrame, headFrame } from "./starling";

it("turns towards neighbours on either side and ignores birds directly behind", () => {
  const v = {x:80,y:0,z:0};
  const right = glanceAngles(v,{x:1,y:-2,z:5})!;
  const left = glanceAngles(v,{x:1,y:2,z:-5})!;
  expect(right.yaw).toBeGreaterThan(.4);
  expect(right.nod).toBeLessThan(0);
  expect(left.yaw).toBe(-right.yaw);
  expect(left.nod).toBe(-right.nod);
  expect(glanceAngles(v,{x:-4,y:0,z:0})).toBeUndefined();
  expect(glanceAngles(v,{x:1,y:0,z:50})).toBeUndefined();
});

it("holds a target through reordering, pauses and smoothly returns forward", () => {
  const gaze = new Gaze<number>();
  let candidate = 1;
  const step = (t:number) => gaze.update(t,0,()=>candidate,id=>({yaw:.5*id,nod:0}));
  expect(step(0).yaw).toBe(0);
  step(.17);
  candidate = -1;
  const look = step(.32);
  expect(look.yaw).toBeGreaterThan(.4);
  expect(step(.32)).toEqual(look);
  step(.55);
  expect(step(.75).yaw).toBeGreaterThan(0);
  expect(step(1).yaw).toBeLessThan(.02);
  expect(step(0).yaw).toBe(0);
});

it("keeps the eye axis horizontal while the shoulders roll", () => {
  for (const bank of [-1,1]) {
    const body = birdFrame(60,-8,40,bank,0,0);
    const head = headFrame(60,-8,40,{yaw:bank*.5,nod:.12});
    expect(Math.abs(body(0,0,1).y)).toBeGreaterThan(.75);
    expect(head(0,0,1).y).toBe(0);
    expect(head(0,0,-1).y).toBe(0);
  }
});
