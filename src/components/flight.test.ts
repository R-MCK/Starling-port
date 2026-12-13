import { expect, it } from "vitest";
import { advance, chooseBird, follow, escapeBank, lagged, locate, makeFlock, paint, scatter, signalFacts, step, Stroke } from "./flight";

function pair(distance: number, vertical: number) {
  const flock = makeFlock(2, 73);
  const [a,b] = flock.birds;
  Object.assign(a,{x:0,y:0,z:0,vx:80,vy:0,vz:0});
  Object.assign(b,{x:distance,y:0,z:0,vx:80,vy:vertical,vz:0});
  advance(flock);
  return a;
}

it("aligns with a nearby bird, ignoring a distant one", () => {
  expect(pair(10,10).vy).toBeGreaterThan(pair(10,0).vy);
  expect(pair(50,10).vy).toBe(pair(50,0).vy);
});

it("closes gaps and steers away at collision distance", () => {
  expect(pair(2,0).ax).toBeLessThan(0);
  expect(pair(12,0).ax).toBeGreaterThan(0);
});

it("selects the seven closest neighbours and responds when they move", () => {
  const f = makeFlock(10, 42);
  f.birds.forEach((b,i) => Object.assign(b,{x:i,y:0,z:0,vx:80,vy:0,vz:0}));
  advance(f);
  expect([...f.birds[0].near]).toEqual([1,2,3,4,5,6,7]);
  f.birds[1].x = 200;
  for (let i=0;i<3;i++) advance(f);
  expect(f.birds[0].near).not.toContain(1);
});

it("stays finite and bounded through multiple changes in wind", () => {
  const f = makeFlock(240, 483);
  for (let i=0;i<600;i++) advance(f);
  for (const b of f.birds) {
    expect(Math.hypot(b.x,b.y,b.z)).toBeLessThan(900);
    expect(Math.hypot(b.vx,b.vy,b.vz)).toBeLessThan(130);
  }
});

it("scatters both sides of a fast sweep and leaves distant birds alone", () => {
  const f = makeFlock(3, 119);
  const [above, below, far] = f.birds;
  for (const bird of f.birds) bird.screenX = 400;
  above.screenY = 280;
  below.screenY = 320;
  far.screenY = 500;
  scatter(f, {x:0, y:300}, {x:800, y:300}, 90);
  expect(above.escapeY).toBeLessThan(0);
  expect(below.escapeY).toBeGreaterThan(0);
  expect([far.escapeX,far.escapeY]).toEqual([0,0]);
});

it("lets a short-range startle subside without moving a bird instantly", () => {
  const f = makeFlock(20, 87);
  const bird = f.birds[0];
  const initial = bird.x;
  const point = {x:10, y:10};
  scatter(f, point, point, 70);
  expect(bird.x).toBe(initial);
  expect(bird.escapeX).toBeLessThan(0);
  for (let i = 0; i < 60; i++) advance(f);
  expect([bird.escapeX,bird.escapeY]).toEqual([0,0]);
  expect(Number.isFinite(bird.vx)).toBe(true);
});

it("passes an alarm along a chain one step at a time", () => {
  const f = makeFlock(3, 25);
  f.birds.forEach((b,i) => Object.assign(b, {
    x: i*10, y: 0, z: 0, vx: 80, vy: 0, vz: 0, screenX: 100*i, screenY: 0,
  }));
  scatter(f, {x:0,y:0}, {x:0,y:0}, 50);
  advance(f);
  expect(f.birds.map(b => b.alarm)).toEqual([1,0,0]);
  advance(f);
  expect(f.birds[1].alarm).toBeGreaterThan(.9);
  expect(f.birds[2].alarm).toBe(0);
  advance(f);
  expect(f.birds[2].alarm).toBeGreaterThan(.9);
  for (let i=0; i<45; i++) advance(f);
  expect(f.birds.every(b => b.alarm === 0)).toBe(true);
});

it("quotes relay figures that match a recorded chain", () => {
  const facts = signalFacts();
  const f = makeFlock(60, 25);
  f.birds.forEach((b,i) => Object.assign(b, {
    x: i*10-300, y: 0, z: 0, vx: 80, vy: 0, vz: 0, screenX: 100*i, screenY: 0,
  }));
  scatter(f, {x:0,y:0}, {x:0,y:0}, 50);
  const heard = new Map<number,number>();
  for (let tick=0; tick<60; tick++) {
    advance(f);
    f.birds.forEach(b => { if (b.alarm>0 && !heard.has(b.id)) heard.set(b.id,tick); });
  }
  // The origin plus one bird per relay. The last listener is too faint to pass it on.
  expect(heard.size).toBe(facts.longestChain+2);
  expect(heard.get(facts.longestChain+1)).toBe(facts.longestChain+1);
  expect(facts).toMatchObject({hopMs:33, threshold:72, lossPerHop:1, recovery:1.35, neighbourChecks:10});
  expect(f.birds[0].alarm).toBe(0);
});

it("banks at different times across a flock and leaves room to travel", () => {
  const f = makeFlock(500, 707);
  const start = f.panX;
  for (let i=0; i<30; i++) advance(f);
  expect(Math.abs(f.panX - start)).toBeGreaterThan(20);
  expect(f.birds.some(b => b.bank > .8)).toBe(true);
  expect(f.birds.some(b => b.bank < .1)).toBe(true);
});

it("keeps the previous step so frames in between can be drawn part of the way", () => {
  const f = makeFlock(40, 311);
  advance(f);
  const earlier = { x: f.birds[0].x, time: f.time, panX: f.panX };
  advance(f);
  expect(f.x[0]).toBe(earlier.x);
  expect(lagged(f, 0)).toMatchObject({ time: f.time, panX: f.panX });
  expect(lagged(f, 1).time).toBeCloseTo(earlier.time);
  expect(lagged(f, 1).panX).toBeCloseTo(earlier.panX);
  expect(lagged(f, .5).time).toBeCloseTo((earlier.time + f.time) / 2);
});

it("eases into the close-up, slowing the flight as the camera closes in", () => {
  const f = makeFlock(40, 311);
  follow(f, true);
  expect(f.close).toBeCloseTo(step * 1.15);
  expect(lagged(f, 1).close).toBe(0);
  for (let i = 0; i < 40; i++) follow(f, true);
  expect(f.close).toBe(1);
  const before = f.time;
  follow(f, true);
  expect(f.time - before).toBeCloseTo(step * .19);
  follow(f, false);
  expect(f.close).toBeLessThan(1);
});

it("eases into a progressively weaker bank as the alarm travels", () => {
  const f = makeFlock(3, 25);
  f.birds.forEach((b,i) => Object.assign(b, {
    x:i*10, y:0, z:0, vx:80, vy:0, vz:0,
  }));
  f.birds[0].incoming = 1;
  const frames = Array.from({length: 50}, () => {
    advance(f);
    return f.birds.map(b => escapeBank(b.alarm, b.recovery, 0, 0));
  });
  expect(frames[0]).toEqual([0,0,0]);
  expect(frames[1][0]).toBeGreaterThan(0);
  expect(frames[1].slice(1)).toEqual([0,0]);
  expect(frames[4][0]).toBeGreaterThan(frames[5][1]);
  expect(frames[5][1]).toBeGreaterThan(frames[6][2]);
  expect(frames[6][2]).toBeGreaterThan(.7);
  expect(frames.slice(10).flat().every(value => value === 0)).toBe(true);
});

it("distinguishes sweeps and flicks across screen widths and uneven sampling", () => {
  for (const width of [320, 1440]) {
    const stroke = new Stroke();
    const sample = (speed:number, ms:number) => stroke.sample(
      {x:0,y:0,time:0}, {x:width*speed*ms/1000,y:0,time:ms}, width);
    for (const dt of [23,41,30,44,33]) expect(sample(.35,dt)).toBe("guide");
    expect(sample(2.6,34)).toBe("scatter");
    for (const dt of [29,36,24,42]) expect(sample(.66,dt)).toBe("scatter");
    expect(sample(.12,60)).toBe("guide");
    expect(sample(3,300)).toBe("idle");
    expect(sample(0,33)).toBe("idle");
  }
});

it("guides both sides of a sweep together without firing an alarm", () => {
  const flock = makeFlock(3,71,true);
  flock.birds.forEach((b,i) => Object.assign(b,{screenX:50,screenY:[45,55,200][i]}));
  scatter(flock,{x:44,y:50},{x:56,y:50},75,true);
  const [a,b,c] = flock.birds;
  expect(a.escapeX).toBeGreaterThan(0);
  expect(b.escapeX).toBeGreaterThan(0);
  expect([a.escapeY,b.escapeY,c.escapeX,c.escapeY]).toEqual([0,0,0,0]);
  advance(flock);
  expect(flock.birds.every(b=>!b.signal && !b.alarm)).toBe(true);
  scatter(flock,{x:0,y:50},{x:100,y:50},75);
  advance(flock);
  expect(a.escapeY).toBeLessThan(0);
  expect(b.escapeY).toBeGreaterThan(0);
  expect(a.alarm).toBe(1);
});

it("preserves spacing past the top and bottom of the viewport", () => {
  const ctx = {clearRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, fill(){}} as unknown as CanvasRenderingContext2D;
  const flock = makeFlock(5,23);
  flock.birds.forEach((b,i) => Object.assign(b,{x:0,y:(i-2)*300,z:0}));
  for (const [width,height] of [[980,640],[390,844]]) {
    paint(ctx,flock,width,height);
    const y = flock.birds.map(b=>b.screenY);
    expect(y[0]).toBeLessThan(0);
    expect(y[4]).toBeGreaterThan(height);
    for(let i=2;i<y.length;i++) expect(y[i]-y[i-1]).toBeCloseTo(y[1]-y[0]);
  }
});

it("favours neighbours in front and alongside for an untraced first-person flight", () => {
  const f=makeFlock(5,112);
  f.birds.forEach((b,i)=>Object.assign(b,{
    screenX:400, screenY:300, x:[0,100,8,0,0][i], y:0, z:[0,0,1,7,-7][i],
    vx:82,vy:0,vz:0,
  }));
  f.birds[0].degree=3;
  f.birds[0].near.set([2,3,4]);
  chooseBird(f,{x:400,y:300},800,600,true);
  expect(f.focus).toBe(0);
  f.eyes={yaw:-Math.PI/2,pitch:0,roll:.1};
  follow(f,true);
  expect(lagged(f, .5).eyes!.roll).toBeCloseTo((.1+f.eyes.roll)/2);
  follow(f,false);
  expect(f.eyes).toBeUndefined();
});

it("changes the active neighbour limit without losing cached neighbours", () => {
  const f = makeFlock(10, 42);
  f.birds.forEach((b,i) => Object.assign(b,{x:i,y:0,z:0,vx:80,vy:0,vz:0}));
  advance(f);
  f.rules.neighbours = 1;
  advance(f);
  expect(f.birds[0].degree).toBe(1);
  f.rules.neighbours = 7;
  advance(f);
  expect(f.birds[0].degree).toBe(7);
});

it("changes steering with alignment and spacing independently", () => {
  function steering(alignment:number, spacing:number) {
    const f=makeFlock(2,73);
    Object.assign(f.rules,{alignment,spacing});
    Object.assign(f.birds[0],{x:0,y:0,z:0,vx:80,vy:0,vz:0});
    Object.assign(f.birds[1],{x:10,y:0,z:0,vx:80,vy:10,vz:0});
    advance(f);
    return f.birds[0];
  }
  expect(steering(200,100).ay).toBeGreaterThan(steering(0,100).ay);
  expect(steering(100,60).ax).toBeGreaterThan(0);
  expect(steering(100,145).ax).toBeLessThan(0);
});

it("locates a bird that paint thinned out on a slow device", () => {
  const ctx = {clearRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, fill(){}} as unknown as CanvasRenderingContext2D;
  const flock = makeFlock(40,23);
  advance(flock);
  paint(ctx,flock,980,640,.4);
  const drawn = flock.birds.map(b => ({screenX:b.screenX, screenY:b.screenY}));
  flock.quality = 0;
  paint(ctx,flock,980,640,.4);
  const hidden = flock.birds.filter(b => b.screenX < -1e5);
  expect(hidden.length).toBeGreaterThan(0);
  for (const b of hidden) {
    const place = locate(flock,b.id,980,640,.4);
    expect(place.screenX).toBeCloseTo(drawn[b.id].screenX,6);
    expect(place.screenY).toBeCloseTo(drawn[b.id].screenY,6);
  }
});
