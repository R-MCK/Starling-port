import { defocus, flyby, flightCamera } from "./camera";
import { expect, it } from "vitest";
import { birdFrame, flightPose, followBank, tailPose, wingSurface } from "./starling";

it("keeps the wings extended for the power stroke and reopens the elbow before the hand", () => {
  const power = flightPose(.2,0,0);
  expect(power.elbow).toBe(0);
  expect(power.hand).toBe(0);
  const folded = flightPose(.68,0,0);
  expect(folded.elbow).toBeCloseTo(1);
  expect(folded.hand).toBeCloseTo(1);
  const opening = flightPose(.84,0,0);
  expect(opening.elbow).toBeLessThan(opening.hand);
});

it("keeps the body recoil small and the wing pose continuous across beats", () => {
  for(let n=0;n<1800;n++) {
    const p=flightPose(n/100,0,.35);
    const q=flightPose((n+1)/100,0,.35);
    expect(Math.abs(p.heave)).toBeLessThan(.02);
    expect(Math.abs(p.outer-q.outer)).toBeLessThan(.1);
  }
});

it("interrupts cruising with a glide but keeps flapping under high effort", () => {
  expect(flightPose(11,0,0).glide).toBe(1);
  expect(flightPose(11,1,0).glide).toBe(0);
});

it("projects nearby flock members larger and gives them more parallax", () => {
  const camera = flightCamera(1100,720,2,1);
  const near = camera.project(2,0,5);
  const far = camera.project(2,0,-5);
  expect(near.scale).toBeGreaterThan(far.scale);
  expect(near.depth).toBeLessThan(far.depth);
});

it("turns continuously through a head-on view and banks around the spine", () => {
  const left = birdFrame(-.01,0,70,0,0,.15);
  const right = birdFrame(.01,0,70,0,0,.15);
  expect(left(.5,0,0).x).toBeCloseTo(right(.5,0,0).x,3);
  expect(left(0,0,1).x).toBeCloseTo(right(0,0,1).x,3);
  const bank = birdFrame(0,0,70,.6,0,.15);
  expect(bank(0,0,1).y).toBeLessThan(0);
  expect(bank(0,0,-1).y).toBeGreaterThan(0);
  expect(bank(.5,0,0).z).toBeGreaterThan(bank(-.5,0,0).z);
});

it("keeps the focus plane sharp and softens both sides only in zoom", () => {
  expect(defocus(14,14,1)).toBe(0);
  expect(defocus(40,14,0)).toBe(0);
  expect(defocus(40,14,1)).toBeGreaterThan(defocus(20,14,1));
  expect(defocus(4,14,1)).toBeLessThan(defocus(11,14,1));
});

it("passes across the lens at the nearest point and clears the frame before repeating", () => {
  for (const [w,h] of [[390,844],[1440,900]]) {
    const at = (t:number) => flyby(t,w,h,Math.min(h*1.19,w*1.22),0);
    expect(at(0).alpha).toBe(0);
    expect(at(2.55).alpha).toBe(1);
    expect(at(2.55).length).toBeGreaterThan(Math.min(w,h)*.65);
    expect(at(2.35).x).toBeLessThan(w/2);
    expect(at(2.75).x).toBeGreaterThan(w/2);
    expect(at(2.35).vz).toBeGreaterThan(0);
    expect(at(2.75).vz).toBeLessThan(0);
    expect(at(4.99).alpha).toBe(0);
  }
});

it("reverses the wrist before the feather tips and relaxes both in a glide", () => {
  const reversal = flightPose(.1,1,0);
  expect(reversal.curvature).toBeGreaterThan(0);
  expect(reversal.shaftLoad).toBeLessThan(0);
  const power = flightPose(.28,1,0);
  const recovery = flightPose(.78,1,0);
  expect(power.shaftLoad).toBeGreaterThan(0);
  expect(recovery.shaftLoad).toBeLessThan(0);
  const glide = flightPose(11,0,0);
  expect(Math.abs(glide.curvature) + Math.abs(glide.shaftLoad)).toBe(0);
  for (let beat=1; beat<16; beat++) {
    const before = flightPose(beat-.00001,.5,.3);
    const after = flightPose(beat+.00001,.5,.3);
    expect(before.curvature).toBeCloseTo(after.curvature,3);
    expect(before.shaftLoad).toBeCloseTo(after.shaftLoad,3);
  }
});

it("opens the tail in either bank and reverses its twist and steering", () => {
  const right = tailPose(.9);
  const left = tailPose(-.9);
  expect(right.spread).toBeGreaterThan(.95);
  expect(left.spread).toBe(right.spread);
  expect(right.twist).toBeLessThan(0);
  expect(left.twist).toBe(-right.twist);
  expect(left.steer).toBe(-right.steer);
  expect(tailPose(.04).spread).toBe(0);
});

it("tucks gradually after the body levels and stays still when paused", () => {
  const opening = followBank(0, 1, .05);
  const closing = followBank(1, 0, .05);
  expect(opening).toBeGreaterThan(1-closing);
  expect(tailPose(closing).spread).toBeGreaterThan(.5);
  expect(followBank(closing, 0, 0)).toBe(closing);
  expect(followBank(closing, 0, .05)).toBeCloseTo(followBank(1, 0, .1));
  expect(tailPose(followBank(1, 0, .4)).spread).toBe(0);
});

const bodySpace = (x:number,y:number,z:number) => ({x,y,z});

it("keeps the wrist bend smooth through both directions of a steep bank", () => {
  for(let i=0;i<100;i++) {
    const pose=flightPose(i/100,1,0);
    for(const bank of [-.9,.9]) {
      const wing=wingSurface(bodySpace,pose,bank,1);
      const mirror=wingSurface(bodySpace,pose,-bank,-1);
      const a=wing(.439,0), b=wing(.44,0), c=wing(.441,0);
      const inner=Math.atan2(b.y-a.y,b.z-a.z);
      const outer=Math.atan2(c.y-b.y,c.z-b.z);
      expect(Math.abs(outer-inner)).toBeLessThan(.01);
      expect(wing(1,0).z).toBeCloseTo(-mirror(1,0).z);
    }
  }
});

it("draws in the lower wing and reverses outer feather pitch on recovery", () => {
  const power=flightPose(.25,1,0);
  const upper=wingSurface(bodySpace,power,.9,1);
  const lower=wingSurface(bodySpace,power,.9,-1);
  const recovery=wingSurface(bodySpace,flightPose(.75,1,0),.9,1);
  expect(Math.abs(lower(1,0).z)).toBeLessThan(upper(1,0).z);
  expect(upper(.92,.1).y).toBeLessThan(upper(.92,0).y);
  expect(recovery(.92,.1).y).toBeGreaterThan(recovery(.92,0).y);
});
