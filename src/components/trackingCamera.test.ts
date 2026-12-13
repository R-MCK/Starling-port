import { expect, it } from "vitest";
import { makeFlock } from "./flight";
import { TrackingCamera } from "./trackingCamera";

it("reverses the approach without changing magnification on the toggle frame",()=>{
  const camera=new TrackingCamera();
  camera.advance(0,true,.72);
  const midway=camera.zoom;
  expect(midway).toBeGreaterThan(.3);
  expect(midway).toBeLessThan(.6);
  camera.advance(0,false,0);
  expect(camera.zoom).toBe(midway);
  camera.advance(0,false,.72);
  expect(camera.zoom).toBe(0);
});

it("follows both moving endpoints and preserves momentum when interrupted",()=>{
  const f=makeFlock(3,5);
  f.birds.forEach((b,i)=>{b.x=[0,10,-10][i];});
  const camera=new TrackingCamera();
  camera.advance(0,true,0,true);
  camera.advance(1,true,.1);
  const x=camera.centre(f,0).x;
  expect(x).toBeGreaterThan(0);
  expect(x).toBeLessThan(5);
  f.birds.forEach(b=>{b.x+=2;});
  camera.advance(2,true,0);
  expect(camera.centre(f,0).x).toBeCloseTo(x+2);
  camera.advance(2,true,.01);
  expect(camera.centre(f,0).x).toBeGreaterThan(x+2);
  camera.advance(2,true,2);
  expect(camera.centre(f,0).x).toBeCloseTo(-8);
  camera.advance(0,true,0,true);
  expect(camera.centre(f,0).x).toBe(2);
});

it("glides the same distance across different refresh rates",()=>{
  const run=(fps:number)=>{
    const camera=new TrackingCamera();
    camera.advance(0,true,0,true);
    for(let i=0;i<fps/2;i++) camera.advance(1,true,1/fps);
    return camera.weight(1);
  };
  expect(run(30)).toBeCloseTo(run(120),6);
});
