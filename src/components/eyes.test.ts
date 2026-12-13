import { expect, it } from "vitest";
import { flightCamera, heading } from "./camera";

it("puts the viewer at the bird and looks along its flight path", () => {
  for (const [vx,vy,vz] of [[80,0,0],[-32,12,55],[5,-51,-10]]) {
    const camera=flightCamera(960,640,1,1,heading({vx,vy,vz}));
    expect(camera.project(0,0,0).depth).toBe(0);
    const ahead=camera.project(vx,vy,vz);
    expect(ahead.x).toBeCloseTo(480);
    expect(ahead.y).toBeCloseTo(320);
    expect(ahead.depth).toBeCloseTo(Math.hypot(vx,vy,vz));
    expect(camera.project(-vx,-vy,-vz).depth).toBeLessThan(0);
  }
});

it("keeps the horizon continuous across a heading wrap and steep climb", () => {
  const start=heading({vx:2,vy:0,vz:80});
  const turn=heading({vx:-2,vy:0,vz:80},start);
  expect(Math.abs(turn.yaw-start.yaw)).toBeLessThan(.05);
  expect(heading({vx:0,vy:-80,vz:0},turn).yaw).toBe(turn.yaw);
});

it("banks into either turn, then levels out during straight flight", () => {
  const straight = heading({vx:0,vy:0,vz:-80});
  for (const sign of [-1,1]) {
    let view=straight;
    for (let i=1;i<=30;i++) {
      view=heading({vx:sign*80*Math.sin(i*.04),vy:0,vz:-80*Math.cos(i*.04)},view);
    }
    expect(view.roll*sign).toBeLessThan(-.12);
    expect(Math.abs(view.roll)).toBeLessThan(.24);
    const camera=flightCamera(960,640,1,1,view);
    const right=camera.rotate(Math.cos(view.yaw),0,-Math.sin(view.yaw));
    expect(right.y).toBeCloseTo(Math.sin(view.roll));
    for (let i=0;i<60;i++) view=heading({vx:sign*80*Math.sin(1.2),vy:0,vz:-80*Math.cos(1.2)},view);
    expect(Math.abs(view.roll)).toBeLessThan(.001);
  }
});

it("shows the flanks of parallel birds at the edge of the first-person lens", () => {
  const ahead=heading({vx:0,vy:0,vz:-80});
  const camera=flightCamera(1120,720,0,1,ahead);
  expect(camera.facing(560,360,0,0,-80)).toEqual(camera.rotate(0,0,-80));
  for (const x of [120,1000]) {
    const v=camera.facing(x,120,0,0,-80);
    expect(v.x*(560-x)).toBeGreaterThan(0);
    expect(Math.hypot(v.x,v.y,v.z)).toBeCloseTo(80);
    const ray=camera.facing(x,120,x-camera.cx,120-camera.centerY,-camera.focal);
    expect(ray.x).toBeCloseTo(0);
    expect(ray.y).toBeCloseTo(0);
  }
  const external=flightCamera(1120,720,1,1);
  expect(external.facing(920,80,1,2,3)).toEqual(external.rotate(1,2,3));
});
