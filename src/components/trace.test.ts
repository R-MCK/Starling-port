import { expect, it } from "vitest";
import { advance, makeFlock } from "./flight";
import { chain, playback, Trace } from "./trace";

function line() {
  const flock = makeFlock(4, 25, true);
  flock.birds.forEach((b,i) => Object.assign(b, {
    x:i*10, y:0, z:0, vx:80, vy:0, vz:0, screenX:i*30,
  }));
  return flock;
}

it("preserves the original relays after neighbours change and rejects a missing origin", () => {
  const f = line();
  f.birds[0].incoming=1;
  for (let i=0;i<4;i++) advance(f);
  const last=f.birds[3].signal;
  f.birds[1].near.fill(3);
  f.birds[1].signal=undefined;
  expect(chain(last,1).map(s=>[s.bird,s.tick])).toEqual([[0,1],[1,2],[2,3],[3,4]]);
  expect(chain(last,2)).toEqual([]);
});

it("credits the strongest sender and gives direct contact priority", () => {
  const f=line();
  f.birds[0].incoming=.82;
  f.birds[2].incoming=1;
  advance(f);
  f.birds[3].incoming=1;
  advance(f);
  expect(f.birds[1].signal?.parent?.bird).toBe(2);
  expect(f.birds[3].signal?.parent).toBeUndefined();
});

it("can start from quiet flight and discard a wrapped history", () => {
  const f=line();
  const trace=new Trace(f);
  const tick=()=>{advance(f); trace.record();};
  tick();
  trace.request();
  for(let i=0;i<15;i++) tick();
  expect(trace.playing).toBe(true);
  trace.cancel();
  for(let i=0;i<61;i++) tick();
  trace.request();
  expect(trace.playing).toBe(false);
  trace.reset();
  expect(trace.busy).toBe(false);
});

it("holds at the origin and spends the same time on older and newer transfers", () => {
  for (const now of [24,65]) {
    expect(playback(0,10,24,now).at).toBe(now);
    expect(playback(820,10,24,now).at).toBe(10);
    expect(playback(1140,10,24,now).at).toBe(10);
    expect(playback(1540+7*430,10,24,now).at).toBe(17);
    expect(playback(1540+14*430,10,24,now)).toMatchObject({at:24,focus:1,done:true});
    expect(playback(15000,10,24,now).at).toBe(24);
  }
});

it("counts branches from the selected origin without including a simultaneous alarm",()=>{
  const f=makeFlock(6,31,true);
  f.birds.forEach((b,i)=>Object.assign(b,{
    x:[0,10,-10,20,100,110][i],y:0,z:0,vx:80,vy:0,vz:0,screenX:i*30,screenY:0,
  }));
  const trace=new Trace(f);
  f.birds[0].incoming=f.birds[4].incoming=1;
  for(let i=0;i<3;i++){advance(f);trace.record();}
  trace.request({x:90,y:0});
  expect(trace.moment?.events.map(e=>[e.bird,e.ms,e.reached])).toEqual([
    [0,0,1],[1,33,3],[3,67,4],
  ]);
});

it("can start a demonstration before the first animation frame",()=>{
  const f=line();
  const trace=new Trace(f);
  trace.request();
  expect(trace.busy).toBe(true);
  for(let i=0;i<15;i++){advance(f);trace.record();}
  expect(trace.playing).toBe(true);
});
