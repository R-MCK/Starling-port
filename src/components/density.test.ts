import { expect, it } from "vitest";
import { Density, Horizon, population } from "./density";
import { step } from "./flight";

it("allocates a separate distant flock within each viewport budget",()=>{
  const total=(width:number)=>{
    const {main,horizon}=population(width);
    return main+horizon;
  };
  expect(total(1440)).toBe(15000);
  expect(total(768)).toBeLessThan(total(1440));
  expect(total(390)).toBe(5200);
});

it("ignores isolated dropped frames and recovers gradually after sustained pressure",()=>{
  const d=new Density();
  d.sample(.9);
  for(let i=0;i<70;i++) d.sample(1/60);
  expect(d.quality).toBe(1);
  for(let i=0;i<300;i++) d.sample(.05);
  expect(d.quality).toBe(.45);
  for(let i=0;i<125;i++) d.sample(1/60);
  expect(d.quality).toBeGreaterThan(.45);
  expect(d.quality).toBeLessThan(.6);
});

it("advances the distant group at its own pace and draws without stepping",()=>{
  const horizon=new Horizon(100);
  for(let i=0;i<60;i++) horizon.step();
  const f=horizon.flock;
  expect(f.tick).toBe(30);
  expect(f.time).toBeCloseTo(30*step*.95);
  const points:number[][]=[];
  const ctx={save(){},restore(){},globalAlpha:1,fillRect(...p:number[]){points.push(p)}} as unknown as CanvasRenderingContext2D;
  horizon.draw(ctx,1120,720,.5,1,.5);
  expect(points).toHaveLength(50);
  expect(points.flat().every(Number.isFinite)).toBe(true);
  expect(f.tick).toBe(30);
});
