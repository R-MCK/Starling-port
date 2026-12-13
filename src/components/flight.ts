import { flightProfile } from "./flightProfile";
import { forward, Gaze, glanceAngles, type Look } from "./gaze";
import { closeUpRenderer } from "./model";
import { defocus, flyby, flightCamera, heading, type Heading } from "./camera";
import { followBank, starling } from "./starling";

// Positions are relative to the tracking camera. Velocities are in world space.
const cell = 14;
const neighbours = 7;
export const defaultRules = { neighbours, alignment: 100, spacing: 100 };
export type FlightRules = typeof defaultRules;
const key = (x: number, y: number, z: number) => x + 1024 * y + 1048576 * z;
// Cells hash into a fixed table. Each slot heads a chain of birds.
const slots = 1 << 15;
const slot = (cellKey: number) => Math.imul(cellKey, 0x9e3779b1) >>> 17;
export const step = 1 / 30;
const recoveryTime = 1.35;
// A calm bird hears a neighbour whose alarm is above the threshold and takes
// it on slightly weakened. Alarm strength then fades at `decay` per second.
const alarmThreshold = .72, alarmCarry = .99, alarmDecay = 2.6;
// How often a bird re-selects its nearest neighbours, in steps.
const refresh = 3;

// The figures quoted in the field notes, taken from the values the steps use.
export function signalFacts() {
  return {
    hopMs: Math.round(step * 1000),
    heardForMs: Math.round((1 - alarmThreshold) / alarmDecay * 100) * 10,
    threshold: Math.round(alarmThreshold * 100),
    lossPerHop: Math.round((1 - alarmCarry) * 100),
    longestChain: Math.floor(Math.log(alarmThreshold) / Math.log(alarmCarry)),
    recovery: recoveryTime,
    neighbourChecks: Math.round(1 / step / refresh),
  };
}

// Ease into the bank before exposing the broadest wing profile. Vary the
// timing per bird and finish before even the weakest relayed alarm expires.
export function escapeBank(alarm: number, recovery: number, lag: number, drift: number) {
  const age = recoveryTime - recovery;
  const phase = (age - lag) / (.24 + .06 * drift);
  if (phase <= 0 || phase >= 1 || alarm <= 0) return 0;
  const strength = Math.min(1, alarm + age * alarmDecay);
  return .85 * Math.sin(Math.PI * phase) ** 2 * strength ** 2;
}

export type Signal = { bird: number; tick: number; parent?: Signal };
export function makeFlock(count: number, seed = Math.ceil(Math.random() * 2147483646), trace = false) {
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const slope = -.44 + random() * .16;
  const curve = 120 + random() * 35;
  const birds = Array.from({ length: count }, (_, id) => {
    const u = Math.tanh(.56 * normal() + .16);
    const sheet = normal();
    const angle = -.35 + u * 1.6 + .12 * normal();
    return {
      id, signal: undefined as Signal | undefined, sender: undefined as Signal | undefined,
      x: 274 * u + 20 * normal() - 28,
      y: curve * u*u + 268 * slope * u - 10 + 15 * normal() + sheet * 24 * u,
      z: sheet * 56 + u * 60,
      radius: random(), drift: random()-.5, bank: 0, tailBank: 0, previousTail: 0, turnAt: 0, alarm: 0, incoming: 0, recovery: 0,
      vx: 77 * Math.cos(angle), vy: 59 * Math.sin(angle), vz: 25 + normal() * 6,
      screenX: 0, screenY: 0, escapeX: 0, escapeY: 0,
      near: new Int32Array(neighbours), available: 0, degree: 0, ax: 0, ay: 0, az: 0,
      phase: random() * 6.28, frequency: 23 + random() * 12, size: .66 + random() ** 3 * 1.25,
    };
  });
  return {
    quality:1, rules: { ...defaultRules },
    eyes: undefined as Heading | undefined, trace, focus: -1, close: 0, cameraTime: 0, birds, random, tick: 0, time: 0, nextTurn: 0, turn: 0, lift: 0, zoom: 1,
    panX: -55, panY: 0, spread: 130, meanX: 60, meanY: 0, meanZ: 25,
    distances: new Float64Array(neighbours),
    // Positions at the start of the latest step, for the neighbour search
    // and for drawing frames that fall between two steps.
    x: new Float64Array(count), y: new Float64Array(count), z: new Float64Array(count),
    cellOf: new Int32Array(count), next: new Int32Array(count), heads: new Int32Array(slots),
    before: { eyes: undefined as Heading | undefined, close: 0, cameraTime: 0, time: 0, zoom: 1, panX: -55, panY: 0 },
  };
}

type Flock = ReturnType<typeof makeFlock>;
type Bird = Flock["birds"][number];
const gazes = new WeakMap<Bird, Gaze<Bird>>();

export function birdBank(b:Flock["birds"][number], time:number, turn:number) {
  return .11*Math.sin(b.phase+time*1.5)+.88*b.bank*Math.sign(turn)
    + .32*Math.tanh((b.vx*b.az-b.vz*b.ax)/5800);
}

// The camera and clock a fraction of a step behind the simulation.
export function lagged(flock: Flock, behind: number) {
  const { before } = flock;
  const eyes=flock.eyes;
  const previous=before.eyes;
  return {
    eyes: eyes && previous ? {
      yaw:eyes.yaw-(eyes.yaw-previous.yaw)*behind,
      pitch:eyes.pitch-(eyes.pitch-previous.pitch)*behind,
      roll:eyes.roll-(eyes.roll-previous.roll)*behind,
    } : eyes,
    close: flock.close - (flock.close - before.close) * behind,
    cameraTime: flock.cameraTime - (flock.cameraTime - before.cameraTime) * behind,
    time: flock.time - (flock.time - before.time) * behind,
    zoom: flock.zoom - (flock.zoom - before.zoom) * behind,
    panX: flock.panX - (flock.panX - before.panX) * behind,
    panY: flock.panY - (flock.panY - before.panY) * behind,
  };
}

export type Point = { x: number; y: number };

export type Sample = Point & { time: number };

// Smooth measured speed over about two simulation steps. Separate entry and
// exit thresholds stop the flock switching behaviour mid-gesture.
export class Stroke {
  private speed = 0;
  private fleeing = false;

  sample(from: Sample, to: Sample, width: number) {
    const ms = to.time - from.time;
    const distance = Math.hypot(to.x-from.x, to.y-from.y);
    if (ms > 140) {
      this.speed = 0;
      this.fleeing = false;
      return "idle";
    }
    if (ms <= 0 || !distance || !width) return "idle";
    const speed = distance * 1000 / (width * ms);
    this.speed += (Math.min(speed, 3) - this.speed) * (1 - Math.exp(-ms/55));
    this.fleeing = this.speed > (this.fleeing ? .47 : .82);
    return this.fleeing ? "scatter" : "guide";
  }
}

// Test the entire stroke between frames, including fast passes that would
// otherwise skip the birds between two pointer samples.
export function scatter(flock: Flock, from: Point, to: Point, radius: number, guide = false) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const lengthSquared = dx*dx + dy*dy;
  const length = Math.sqrt(lengthSquared);
  if (guide && !length) return;
  const strength = guide ? 150 * Math.min(1, length / 3) : 340 + Math.min(690, length * 22);
  for (const b of flock.birds) {
    const x = b.screenX - from.x, y = b.screenY - from.y;
    const t = lengthSquared ? Math.max(0, Math.min(1, (x*dx + y*dy)/lengthSquared)) : 0;
    const awayX = x - t*dx, awayY = y - t*dy;
    const distanceSquared = awayX*awayX + awayY*awayY;
    if (distanceSquared >= radius*radius) continue;
    const distance = Math.sqrt(distanceSquared);
    const response = .88 + .18 * Math.sin(b.phase) + .13 * Math.tanh(b.z/80);
    if (!guide && b.recovery <= 0 && distance < radius * .8) b.incoming = 1;
    const force = strength * response * (1 - distanceSquared/(radius*radius)) ** 2;
    if (guide) {
      // Neighbours align with the steered birds on subsequent steps. Leave
      // their normal spacing and speed corrections in place.
      b.escapeX += .38 * (force * dx / length - b.escapeX);
      b.escapeY += .38 * (force * dy / length - b.escapeY);
      continue;
    }
    if (force*force <= b.escapeX*b.escapeX + b.escapeY*b.escapeY) continue;
    const direction = distance > .01 ? Math.atan2(awayY, awayX) : b.phase;
    const angle = direction + .44 * Math.cos(b.phase);
    b.escapeX = force * Math.cos(angle);
    b.escapeY = force * Math.sin(angle);
  }
}

// The 27 cells around a bird hold everything within one cell width.
const offsets: number[] = [];
for (let z = -1; z <= 1; z++)
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) offsets.push(key(x,y,z));

// Fill bird i's list with its nearest neighbours, closest first.
function gather(flock: Flock, i: number) {
  const { x, y, z, cellOf, next, heads, distances } = flock;
  const ids = flock.birds[i].near;
  const bx = x[i], by = y[i], bz = z[i], home = cellOf[i];
  let n = 0;
  for (let c = 0; c < offsets.length; c++) {
    const wanted = home + offsets[c];
    for (let j = heads[slot(wanted)]; j >= 0; j = next[j]) {
      // A chain can hold birds from other cells that share the slot.
      if (cellOf[j] !== wanted || j === i) continue;
      const d = (x[j]-bx)**2 + (y[j]-by)**2 + (z[j]-bz)**2;
      if (d > cell*cell || (n === neighbours && d >= distances[n-1])) continue;
      let k = Math.min(n, neighbours-1);
      while (k > 0 && d < distances[k-1]) {
        distances[k] = distances[k-1];
        ids[k] = ids[k-1];
        k--;
      }
      ids[k] = j;
      distances[k] = d;
      n = Math.min(n + 1, neighbours);
    }
  }
  return n;
}

// One fixed step, easing into or out of the close-up. Flight slows as the camera closes in.
export function follow(flock: Flock, zoomed: boolean) {
  flock.before.close = flock.close;
  const gap = Number(zoomed) - flock.close;
  flock.close += Math.sign(gap) * Math.min(Math.abs(gap), step * 1.15);
  flock.before.eyes = flock.eyes;
  advance(flock, 1 - (flock.eyes ? .54 : .81) * flock.close);
  if (flock.eyes) {
    flock.eyes = flock.close ? heading(flock.birds[flock.focus],flock.eyes) : undefined;
  }
}

function indexPositions(flock: Flock) {
  const {birds, x, y, z, cellOf, next, heads} = flock;
  heads.fill(-1);
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    x[i] = b.x;
    y[i] = b.y;
    z[i] = b.z;
    cellOf[i] = key(Math.floor(b.x/cell), Math.floor(b.y/cell), Math.floor(b.z/cell));
    const head = slot(cellOf[i]);
    next[i] = heads[head];
    heads[head] = i;
  }
}

// A reduced-motion visitor can inspect a bird before the first simulation tick.
export function prepareNeighbours(flock:Flock) {
  if (flock.tick) return;
  indexPositions(flock);
  for (const b of flock.birds) {
    b.available = gather(flock,b.id);
    b.degree = Math.min(b.available,flock.rules.neighbours);
  }
}

export const spacingThreshold = (percent:number) => 72 * (percent / 100) ** 2;
export const repulsionRadius = (percent:number) => Math.sqrt(spacingThreshold(percent)-3.5/1.65);

// Read a single spatial snapshot before applying any steering updates.
export function advance(flock: Flock, rate = 1) {
  const delta = step*rate;
  const { birds, random, before } = flock;
  before.time = flock.time;
  before.cameraTime = flock.cameraTime;
  before.zoom = flock.zoom;
  before.panX = flock.panX;
  before.panY = flock.panY;
  flock.time += delta;
  if (flock.close>0) flock.cameraTime += step;
  if (flock.time >= flock.nextTurn) {
    const side = random() < .5 ? -1 : 1;
    const speed = 240 + random()*105;
    flock.nextTurn = flock.time + 3.6 + random()*2.7;
    flock.turn = side * (1.25 + random() * 1.2);
    flock.lift = (random() < .5 ? -1 : 1) * (.8 + random() * .95);
    for (const b of birds) {
      b.turnAt = flock.time + Math.max(0, Math.min(2.1, (232 - side*b.x + .2*b.z)/speed));
    }
  }
  indexPositions(flock);
  const rules = flock.rules;
  const alignment = 5 * rules.alignment / 100;
  const separationSquared = spacingThreshold(rules.spacing);
  let cx = 0, cy = 0, cz = 0, xx = 0, yy = 0;
  let vx = 0, vy = 0, vz = 0;
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    const ids = b.near;

    // Refresh one third of the neighbourhoods on each step.
    if (flock.tick === 0 || i % refresh === flock.tick % refresh) {
      b.available = gather(flock, i);
    }
    // Keep the sorted candidate list intact when the visitor changes the limit.
    const n = b.degree = Math.min(b.available, rules.neighbours);
    let ax = 0, ay = 0, az = 0;
    for (let k = 0; k < n; k++) {
      const other = birds[ids[k]];
      if (b.recovery <= 0 && other.alarm > alarmThreshold) {
        const strength = other.alarm * alarmCarry;
        if (strength > b.incoming) {
          b.incoming = strength;
          if (flock.trace) b.sender = other.signal;
        }
      }
      const spacing = 3.5 - Math.max(0, separationSquared - ((b.x-other.x)**2 + (b.y-other.y)**2 + (b.z-other.z)**2)) * 1.65;
      ax += alignment * (other.vx-b.vx) + spacing * (other.x-b.x);
      ay += alignment * (other.vy-b.vy) + spacing * (other.y-b.y);
      az += alignment * (other.vz-b.vz) + spacing * (other.z-b.z);
    }
    const weight = 1/Math.max(1,n);
    const elapsed = flock.time - b.turnAt;
    const bank = elapsed > 0 && elapsed < 1.45 ? Math.sin(Math.PI * elapsed/1.45) : 0;
    b.bank += (bank - b.bank) * .25*rate;
    const yaw = flock.turn * b.bank;
    const pitch = flock.lift * b.bank;
    const shear = Math.tanh(b.x/100) * pitch;
    // The travelling turn draws the ranks inward. As each bird levels out
    // it recovers its cruising separation, opening the shape again.
    const pull = .103 + (rules.neighbours-n) * .052 + .19*b.bank;
    const release = Math.max(0, 1-flock.spread/109);
    const cruise = .18 * (1-b.bank);
    b.ax = ax * weight - pull*b.x - yaw*b.vz - pitch*b.vy + (random()-.5)*26;
    b.ay = ay * weight - (pull+.37)*b.y + pitch*b.vx + 55*shear + (random()-.5)*26;
    b.az = az * weight - (pull+.08)*b.z + yaw*b.vx + (random()-.5)*26;
    b.ax += cruise*(flock.meanX-b.vx) + release*Math.tanh(b.x/62)*61;
    b.ay += cruise*(flock.meanY-b.vy);
    b.az += cruise*(flock.meanZ-b.vz);
    vx += b.vx; vy += b.vy; vz += b.vz;
    cx += b.x; cy += b.y; cz += b.z;
    xx += b.x*b.x; yy += b.y*b.y;
  }
  flock.tick++;
  const count = birds.length;
  flock.spread = Math.sqrt(xx/count);
  flock.meanX = vx/count;
  flock.meanY = vy/count;
  flock.meanZ = vz/count;
  flock.panX += rate*(cx/count - .016*flock.panX);
  flock.panY += rate*(cy/count - .022*flock.panY);
  const target = Math.min(1.55, 166/Math.sqrt(xx/count), 79/Math.sqrt(yy/count));
  flock.zoom += (target-flock.zoom)*.012*rate;
  for (const b of birds) {
    if (b.incoming > 0) {
      if (flock.trace) {
        b.signal = { bird: b.id, tick: flock.tick, parent: b.sender };
        b.sender = undefined;
      }
      b.alarm = b.incoming;
      b.incoming = 0;
      b.recovery = recoveryTime;
    } else {
      b.alarm = Math.max(0, b.alarm - delta*alarmDecay);
      b.recovery -= delta;
    }
    const dt = Math.min(delta, 6*rate / Math.sqrt(b.ax*b.ax + b.ay*b.ay + b.az*b.az));
    b.vx += b.ax*dt + b.escapeX*delta;
    b.vy += b.ay*dt + b.escapeY*delta;
    b.vz += b.az*dt;
    b.escapeX *= .82**rate;
    b.escapeY *= .82**rate;
    if (Math.abs(b.escapeX) + Math.abs(b.escapeY) < .1) b.escapeX = b.escapeY = 0;
    const speed = Math.sqrt(b.vx*b.vx + b.vy*b.vy + b.vz*b.vz);
    // In first person the focal bird coasts between efforts. Neighbours
    // accelerate independently, still subject to alignment and separation.
    let cruiseSpeed = 82;
    if (flock.eyes) {
      const effort = Math.sin(flock.time*(2.2+b.radius)+b.phase);
      const change = b.id===flock.focus ? -14+9*effort : 20*effort;
      cruiseSpeed += flock.close*change;
    }
    const adjust = 1 + .14*rate * (cruiseSpeed / Math.max(1,speed) - 1);
    b.vx *= adjust; b.vy *= adjust; b.vz *= adjust;
    b.x += b.vx*delta - cx/count;
    b.y += b.vy*delta - cy/count;
    b.z += b.vz*delta - cz/count;
    if (flock.close>0) {
      const bank=birdBank(b,flock.time,flock.turn);
      b.previousTail=before.close ? b.tailBank : bank;
      b.tailBank=followBank(b.previousTail,bank,delta);
    }
  }
}

// Lock the camera to an actual flock member, preferring a nearby
// foreground bird with neighbours so the frame stays populated.
export function chooseBird(flock:Flock, point:Point, width:number,height:number, inside=false) {
  flock.cameraTime = flock.before.cameraTime = 0;
  flock.birds.forEach(b => gazes.delete(b));
  let best = Infinity;
  flock.birds.forEach((b,i) => {
    const distance = ((b.screenX-point.x)/width)**2 + ((b.screenY-point.y)/height)**2;
    let score = distance + .035*(2-b.size) + .008*(7-b.degree) - .018*Math.tanh(b.z/100);
    if (inside) {
      // Start in a pocket with birds both ahead and alongside. A traced
      // bird always takes priority over this automatic choice.
      let ahead=0, alongside=0;
      for (let j=0;j<b.degree;j++) {
        const other=flock.birds[b.near[j]];
        const x=other.x-b.x, y=other.y-b.y, z=other.z-b.z;
        const forward=(x*b.vx+y*b.vy+z*b.vz)/82;
        const side=x*x+y*y+z*z-forward*forward;
        if (forward>3 && side<forward*forward*.85) ahead++;
        else if (forward>-6 && forward<2 && side<65) alongside++;
      }
      score = distance - .014*Math.min(3,ahead) - .012*Math.min(3,alongside) - .003*b.degree;
    }
    if (score<best) {
      best=score;
      flock.focus=i;
    }
  });
}

export function flockScale(width: number, height: number) {
  const portrait = width < height;
  const unit = Math.min(width/(portrait ? 690 : 800), height/490);
  const horizontal = unit * .87;
  return { horizontal, vertical: horizontal * (portrait ? 2.35 : 1),
    birdSize: Math.max(.81, Math.min(1.6, unit)) };
}

export function silhouette(ctx:CanvasRenderingContext2D,b:Bird,x:number,y:number,
  size:number,time:number,turn:number,response:number) {
  const roll = Math.min(1, b.bank + response);
  const span = size * (.84 + .48*roll + .16*Math.abs(b.vz)/82);
  const wing = size * (.42 + .66 * Math.sin(time*b.frequency+b.phase));
  const tilt = size * (.002*b.ay + .003*b.vy + .65*roll*Math.sign(turn));
  const body = size * (.47 + .72*roll);
  ctx.beginPath();
  ctx.moveTo(x-span, y-tilt-wing);
  ctx.lineTo(x, y-body*.48);
  ctx.lineTo(x+span, y+tilt-wing);
  ctx.lineTo(x, y+body);
  ctx.fill();
}

// The simulation moves in fixed steps. `behind` is how far the picture
// trails the latest one, as a fraction of a step, so that frames drawn
// between two steps show the flock part of the way there.
// Where the wide view places a bird, whether or not paint drew it. Paint
// moves a thinned-out bird off screen so that it cannot be picked.
export function locate(flock: Flock, id: number, width: number, height: number, behind = 0) {
  const { zoom, panX, panY } = lagged(flock, behind);
  const { horizontal, vertical } = flockScale(width, height);
  const b = flock.birds[id];
  const scale = zoom * (1 + .32 * Math.tanh((b.z - (b.z-flock.z[id])*behind)/160));
  return {
    screenX: width*.5 + ((b.x - (b.x-flock.x[id])*behind) * scale + panX) * horizontal,
    screenY: height*.426 + ((b.y - (b.y-flock.y[id])*behind) * scale + panY) * vertical,
  };
}

export function paint(ctx: CanvasRenderingContext2D, flock: Flock, width: number, height: number, behind = 0, showTurn = false) {
  ctx.clearRect(0,0,width,height);
  ctx.fillStyle = "#201f1b";
  const portrait = width < height;

  const { birds, x: beforeX, y: beforeY, z: beforeZ } = flock;
  const { close, cameraTime, time, zoom, panX, panY, eyes } = lagged(flock, behind);
  const focus = birds[flock.focus];
  const focusX = focus ? focus.x - (focus.x-beforeX[flock.focus])*behind : 0;
  const focusY = focus ? focus.y - (focus.y-beforeY[flock.focus])*behind : 0;
  const focusZ = focus ? focus.z - (focus.z-beforeZ[flock.focus])*behind : 0;
  const mix = close**2*(3-2*close);
  // Frame the flock with a single scale. Compressing individual positions
  // near the edges makes distant ranks collapse into a horizontal stripe.
  const { horizontal, vertical, birdSize } = flockScale(width, height);
  const camera = focus ? flightCamera(width,height,cameraTime,mix,eyes) : null;
  type Subject = {b: typeof focus, px:number, py:number, length:number, depth:number, opacity:number,
    look?: Look, pass?: ReturnType<typeof flyby>};
  const closeBirds:Subject[] = [];
  const renderer = camera ? closeUpRenderer() : null;
  const loading = eyes && renderer?.loading();
  const wideAlpha=ctx.globalAlpha;
  const range=portrait ? 160 : 90+36*flock.quality;
  const thinning = portrait ? .57 : .78;
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    const bx = b.x - (b.x-beforeX[i])*behind;
    const by = b.y - (b.y-beforeY[i])*behind;
    const bz = b.z - (b.z-beforeZ[i])*behind;
    const perspective = 1 + .32 * Math.tanh(bz/160);
    const scale = zoom * perspective;
    let x = b.screenX = width*.5 + (bx * scale + panX) * horizontal;
    let y = b.screenY = height*.426 + (by * scale + panY) * vertical;
    if (!camera && (x < -10 || y < -10 || x > width+10 || y > height+10)) continue;
    let size = b.size * birdSize * perspective;
    if (!camera) {
      const rear=Math.max(0,Math.min(1,.38-bz/165));
      // Fade the smallest and most distant birds first. Retain any
      // participant carrying a signal for a trace.
      const priority=.32*b.radius+.28*(1.91-b.size)/1.25+.4*rear;
      const weight=b.alarm>0 ? 1 : Math.min(1,Math.max(0,(flock.quality-priority)*12+1));
      if(!weight) { b.screenX=b.screenY=-1e6; continue; }
      size*=(portrait ? 1.1 : 1)-.13*rear;
      ctx.globalAlpha=wideAlpha*weight*(1-.3*rear);
    }
    if (camera && focus) {
      const view=camera.project(bx-focusX,by-focusY,bz-focusZ);
      const depth=view.depth;
      if (eyes && (depth<1 || depth>range || b===focus)) {
        if (mix>=1) continue;
        ctx.globalAlpha=1-mix;
      } else if (eyes) {
        const px=b.screenX=x+(view.x-x)*mix;
        const py=b.screenY=y+(view.y-y)*mix;
        // Reduce contrast and apparent crowding through the deeper ranks.
        // Bird identity controls which distant birds dissolve into haze.
        const veil = Math.min(1,Math.max(0,(depth-17)/31));
        const visible = Math.min(1,Math.max(0,1+(b.drift+.5-veil*(.73+.34*(1-flock.quality)))*5));
        const opacity=1-mix+mix*visible*Math.min(1,(depth-1)/3,Math.pow((range-depth)/(range-28),2.2));
        const length=size*(1-mix)+view.scale*mix*(1.65+.36*b.size);
        if (opacity<.035 || px < -length || px>width+length || py < -length || py>height+length) continue;
        // The same neighbour should stay textured on a narrow phone.
        const detail = !loading && length > Math.min(65, camera.focal * .095);
        if (detail) closeBirds.push({b,px,py,length,depth,opacity});
        else {
          const v = camera.facing(px,py,b.vx,b.vy,b.vz);
          const bank = .82*birdBank(b,time,flock.turn)+eyes.roll*mix*Math.tanh(v.z/30);
          const cycles=time*(9.55+1.7*b.radius)+b.phase/6.28;
          flightProfile(ctx,px,py,length,v.x,v.y,v.z,cycles,bank,b.radius,camera.focal,opacity);
        }
        continue;
      } else {
        const distance=depth-camera.distance;
        // Let the distant ranks dissolve into haze. Vary visibility by
        // stable bird identity so a dense section never pops in at once.
        const visibility = b===focus ? 1 : Math.min(1,Math.max(0,(b.drift+.5-thinning)*13));
        const far=(1-mix*Math.min(1,Math.max(0,(distance-3)/50)))*(1-mix*(1-visibility));
        const opacity=far*far*Math.min(1,Math.max(0,(depth-2.4)/1.85));
        const length=size*(1-mix)+view.scale*mix*(b===focus ? 3.8 : 1.52+.39*b.size);
        const px=b.screenX=x+(view.x-x)*mix;
        const py=b.screenY=y+(view.y-y)*mix;
        if(opacity<.025 || px < -length || px>width+length || py < -length || py>height+length) continue;
        if (length>12 || mix>.95) {
          closeBirds.push({b,px,py,length,depth,opacity});
          continue;
        }
        x=px;
        y=py;
        size=length*.73;
        ctx.globalAlpha=opacity;
      }
    }
    const response = showTurn && !camera && b.alarm > 0
      ? escapeBank(b.alarm, b.recovery, flock.time - time, b.drift) : b.alarm;
    silhouette(ctx,b,x,y,size,time,flock.turn,response);
  }
  if (!camera) { ctx.globalAlpha=wideAlpha; return; }
  ctx.globalAlpha=1;
  if (eyes && !closeBirds.length) return;
  renderer?.begin(width,height,camera.focal,!!eyes,flock.quality);
  const pass = flyby(cameraTime,width,height,camera.focal,focus.phase);
  if (!eyes && pass.alpha*mix>.01) {
    closeBirds.push({b:focus,px:pass.x,py:pass.y,length:pass.length,
      depth:pass.depth,opacity:pass.alpha*mix**4,pass});
  }
  // Keep nearby silhouettes when a dense pocket surrounds the camera.
  // Preserve the nearest scanned pass, even if the GPU is struggling.
  const budget=Math.round(2+10*flock.quality);
  if (eyes && closeBirds.length>budget) {
    closeBirds.sort((a,b)=>a.depth-b.depth);
    for(const {b,px,py,length,opacity} of closeBirds.splice(budget)) {
      const v=camera.facing(px,py,b.vx,b.vy,b.vz);
      const bank=.82*birdBank(b,time,flock.turn)+eyes.roll*mix*Math.tanh(v.z/30);
      flightProfile(ctx,px,py,length,v.x,v.y,v.z,time*(9.55+1.7*b.radius)+b.phase/6.28,
        bank,b.radius,camera.focal,opacity);
    }
  }
  // Evaluate once per visible bird, before splitting it across focus layers.
  if (mix > .85) {
    const visible = new Set(closeBirds.filter(s=>!s.pass && s.opacity>.18).map(s=>s.b));
    for (const subject of closeBirds) {
      const {b, length, pass} = subject;
      if (pass || length<45) continue;
      let gaze = gazes.get(b);
      if (!gaze) {
        gaze = new Gaze<Bird>();
        gazes.set(b,gaze);
      }
      const v = camera.facing(subject.px,subject.py,b.vx,b.vy,b.vz);
      const offset = (other:Bird) => camera.facing(subject.px,subject.py,other.x-b.x,other.y-b.y,other.z-b.z);
      subject.look = gaze.update(cameraTime,b.radius,previous=>{
        let best: Bird | undefined, score = -Infinity;
        for (let i=0;i<b.degree;i++) {
          const other = birds[b.near[i]];
          const d = offset(other);
          const aim = glanceAngles(v,d);
          if (!aim) continue;
          const value = (visible.has(other) ? 2 : 0) + Math.abs(aim.yaw)
            - .025*Math.hypot(d.x,d.y,d.z) - (previous===other ? .7 : 0);
          if (value>score) { score=value; best=other; }
        }
        return best;
      },other=>glanceAngles(v,offset(other)));
    }
  }
  closeBirds.sort((a,b)=>b.depth-a.depth);

  function draw({b,px,py,length,depth,opacity,pass,look=forward}:Subject, subjectIsNearest=false) {
    const v=pass ? {x:pass.vx,y:pass.vy,z:pass.vz} : camera!.facing(px,py,b.vx,b.vy,b.vz);
    const relativeRoll = eyes ? eyes.roll*mix*Math.tanh(v.z/30) : 0;
    const bank = pass?.bank ?? (eyes ? .82 : 1)*birdBank(b,time,flock.turn)+relativeRoll;
    const tailBank = pass?.tailBank ?? (flock.before.close
      ? (eyes ? .82 : 1)*(b.tailBank+(b.previousTail-b.tailBank)*behind)+relativeRoll : bank);
    const cycles=time*(9.55+1.7*b.radius)+b.phase/6.28+(pass ? .37 : 0);
    if (renderer) renderer.draw(px,py,length,depth,v.x,v.y,v.z,cycles,bank,opacity,b.radius,width,height,tailBank,look,subjectIsNearest);
    else starling(ctx,px,py,length,v.x,v.y,v.z,cycles,bank,opacity,b.radius,camera!.focal,tailBank,look);
  }
  if (eyes) {
    // The distant canvas has its own soft focus. Keep the nearby meshes
    // sharp in a single pass, without two full-screen lens composites.
    for (const bird of closeBirds) draw(bird, bird === closeBirds.at(-1));
    return renderer?.canvas;
  }
  const aperture=Math.min(1.35,Math.max(.6,camera.focal/850));
  const far:Subject[]=[], sharp:Subject[]=[], near:Subject[]=[];
  for (const bird of closeBirds) {
    const blur=defocus(bird.depth,camera.distance,mix);
    const amount=Math.abs(blur);
    // Preserve silhouette opacity through the overlap of two focus layers.
    const softAlpha=bird.opacity*amount;
    const sharpAlpha=bird.opacity-softAlpha;
    if(amount<.99) sharp.push({...bird,opacity:blur<0 ? sharpAlpha/(1-softAlpha) : sharpAlpha});
    if(amount>.01) (blur>0?far:near).push({...bird,opacity:blur>0 ? softAlpha/(1-sharpAlpha) : softAlpha});
  }
  function layer(birds:Subject[],radius:number) {
    if(!birds.length) return;
    const render=()=>{for(const bird of birds) draw(bird);};
    if(!radius) render();
    else if(renderer) renderer.soften(width,height,radius,birds===far,render);
    else {
      ctx.filter=`blur(${radius*.5}px)`;
      render();
      ctx.filter="none";
    }
  }
  if(renderer) layer(sharp,0);
  layer(far,2.65*aperture);
  if(!renderer) layer(sharp,0);
  layer(near,6.2*aperture);
  return renderer?.canvas;
}
