import type { Horizon } from "./density";
import { starling } from "./starling";
import { escapeBank, flockScale, paint, step, type makeFlock, type Point, type Signal } from "./flight";

type Flock = ReturnType<typeof makeFlock>;
const capacity = 61;
const stride = 10;
type Snapshot = {
  tick: number; time: number; zoom: number; panX: number; panY: number;
  turn: number; data: Float32Array;
};

export function chain(signal: Signal | undefined, oldest: number) {
  const path: Signal[] = [];
  while (signal) {
    if (signal.tick < oldest) return [];
    path.push(signal);
    signal = signal.parent;
  }
  return path.reverse();
}

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1,x));
  return t*t*(3-2*t);
};

// Spend the slow part on the actual transfers, even when the gesture is old.
export function playback(ms: number, origin: number, last: number, now: number) {
  const rewind = 820, hold = 320;
  const forward = Math.min(3100, 1250 + (last-origin)*95);
  const progress = (ms-rewind-hold)/forward;
  const release = (ms-rewind-hold-forward)/850;
  const focus = smooth(ms/rewind) * (1-smooth(release));
  const at = ms < rewind ? now - (now-origin)*smooth(ms/rewind)
    : origin + (last-origin)*smooth(progress) + (now-last)*smooth(release);
  return {at, focus, done:release>=1, rewinding:ms<rewind, progress};
}

export type Moment = {
  bird:number; neighbours:number; total:number;
  events:{x:number;y:number;ms:number}[];
};

export class Trace {
  moment?: Moment;
  private frames: Snapshot[] = [];
  private oldest = Infinity;
  private view: Flock;
  private path: Signal[] = [];
  private until = 0;
  private elapsed = 0;
  private start = 0;
  private end = 0;
  private seed?: number;

  constructor(private live: Flock) {
    // Playback writes only to its own projection and interpolation buffers.
    this.view = {...live, close:0, focus:-1, birds: live.birds.map(b => ({...b})), before:{...live.before,close:0},
      x: live.x.slice(), y: live.y.slice(), z: live.z.slice()};
  }

  get playing() { return this.path.length > 0; }
  get busy() { return this.playing || this.seed !== undefined; }

  cancel() {
    this.seed = undefined;
    this.path = [];
  }

  reset() {
    this.cancel();
    this.oldest = Infinity;
  }

  record() {
    const {tick, time, zoom, panX, panY, turn, birds} = this.live;
    const slot = tick % capacity;
    const data = this.frames[slot]?.data ?? new Float32Array(birds.length * stride);
    this.frames[slot] = {tick, time, zoom, panX, panY, turn, data};
    this.oldest = Math.max(Math.min(this.oldest, tick), tick - capacity + 1);
    for (let i=0,j=0; i<birds.length; i++,j+=stride) {
      const b = birds[i];
      data[j]=b.x; data[j+1]=b.y; data[j+2]=b.z;
      data[j+3]=b.vy; data[j+4]=b.vz; data[j+5]=b.ay;
      data[j+6]=b.bank; data[j+7]=b.alarm; data[j+8]=b.recovery; data[j+9]=b.vx;
    }
    if (this.seed !== undefined && tick >= this.until) {
      this.select();
      this.seed = undefined;
    }
  }

  request(point?: Point) {
    if (this.busy || this.select(point)) return;
    // A first tap can start a real local response even without a prior sweep.
    // Pick a bird that others can actually hear in this directed graph.
    const listeners = new Uint16Array(this.live.birds.length);
    for (const b of this.live.birds) {
      if (b.recovery <= 0) {
        for (let i=0;i<b.degree;i++) listeners[b.near[i]]++;
      }
    }
    let distance = Infinity;
    let seed;
    for (const b of this.live.birds) {
      if (b.recovery > 0 || !listeners[b.id]) continue;
      const d = point ? Math.hypot(b.screenX-point.x,b.screenY-point.y) : -listeners[b.id];
      if (d < distance) { distance = d; seed = b; }
    }
    if (!seed || (point && distance>115)) return;
    this.seed = seed.id;
    seed.incoming = 1;
    this.until = this.live.tick + 15;
  }

  private select(point?: Point) {
    let best = Infinity;
    const now = this.live.tick;
    for (const b of this.live.birds) {
      if (!b.signal?.parent || b.signal.tick < this.oldest) continue;
      const distance = point ? Math.hypot(b.screenX-point.x,b.screenY-point.y) : 0;
      if (this.seed === undefined && distance > 115) continue;
      const path = chain(b.signal, this.oldest);
      if (path.length < 2) continue;
      const origin = path[0];
      if (this.seed !== undefined && (origin.bird !== this.seed || origin.tick !== this.until-14)) continue;
      const source = this.live.birds[origin.bird];
      const span = Math.hypot(source.screenX-b.screenX,source.screenY-b.screenY);
      const proximity = this.seed === undefined ? distance/85 : 0;
      const score = proximity + (now-b.signal.tick)/60 - Math.min(path.length/15,1) - Math.min(span/170,1);
      if (score < best) { best = score; this.path = path; }
    }
    if (!this.playing) return false;
    this.start = this.path[0].tick;
    this.end = now;
    const bird = this.path[this.path.length-1].bird;
    this.moment = {bird, neighbours:this.live.birds[bird].degree, total:this.live.birds.length,
      events:this.path.map(event=>{
        const {data,panX,panY,zoom} = this.frames[event.tick % capacity];
        const j=event.bird*stride;
        const depth=1+.32*Math.tanh(data[j+2]/160);
        return {x:data[j]*depth*zoom+panX, y:data[j+1]*depth*zoom+panY,
          ms:Math.round((event.tick-this.start)*step*1000)};
      })};

    this.elapsed = 0;
    return true;
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, ms: number, horizon?:Horizon) {
    this.elapsed += ms;
    const last = this.path[this.path.length-1].tick;
    const {at, focus, done, rewinding, progress} = playback(this.elapsed,this.start,last,this.end);
    if (done) { this.cancel(); return ""; }
    const tick = Math.ceil(at);
    const prev = Math.max(this.start,tick-1);
    const a = this.frames[prev % capacity], b = this.frames[tick % capacity];
    if (a?.tick !== prev || b?.tick !== tick) { this.cancel(); return ""; }
    const f = this.view;
    f.time=b.time; f.zoom=b.zoom; f.panX=b.panX; f.panY=b.panY; f.turn=b.turn;
    f.before.time=a.time; f.before.zoom=a.zoom; f.before.panX=a.panX; f.before.panY=a.panY;
    const d = b.data;
    for (let i=0,j=0; i<f.birds.length; i++,j+=stride) {
      const bird=f.birds[i];
      f.x[i]=a.data[j]; f.y[i]=a.data[j+1]; f.z[i]=a.data[j+2];
      bird.x=d[j]; bird.y=d[j+1]; bird.z=d[j+2];
      bird.vy=d[j+3]; bird.vz=d[j+4]; bird.ay=d[j+5];
      bird.bank=d[j+6]; bird.alarm=d[j+7]; bird.recovery=d[j+8]; bird.vx=d[j+9];
    }
    // Fit the entire chain. Compute the lens at both ends of the current
    // interval so its motion is interpolated just like the flock.
    const portrait = width < height;
    const {horizontal, vertical} = flockScale(width,height);
    const frame = (camera: Flock["before"], data: Float32Array) => {
      let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
      for (const {bird} of this.path) {
        const j=bird*stride;
        const depth=1+.32*Math.tanh(data[j+2]/160);
        const x=data[j]*depth, y=data[j+1]*depth;
        left=Math.min(left,x); right=Math.max(right,x);
        top=Math.min(top,y); bottom=Math.max(bottom,y);
      }
      const fit = Math.min(3.4, width*.54/(horizontal*(right-left)),
        height*.36/(vertical*(bottom-top)));
      camera.zoom += (fit-camera.zoom)*focus;
      camera.panX += (-(left+right)*fit/2-camera.panX)*focus;
      camera.panY += (-(top+bottom)*fit/2-camera.panY)*focus;
    };
    frame(f,b.data);
    frame(f.before,a.data);
    ctx.save();
    ctx.globalAlpha=1-.42*focus;
    f.quality=this.live.quality;
    paint(ctx,f,width,height,tick-at,true);
    horizon?.draw(ctx,width,height,0,Math.max(0,1-focus*3),f.quality);
    ctx.restore();

    // Follow the recorded birds themselves. Keep their body lengths steady
    // through each handoff and let the emphasis travel along the chain.
    const time = f.time-(tick-at)*(f.time-f.before.time);
    let count=0;
    for (const signal of this.path) {
      const bird=f.birds[signal.bird];
      const age=at-signal.tick;
      if (age>=0) count++;
      const ink = smooth(1+age/1.5)*(1-.52*smooth(age/4));
      if (ink*focus<.015) continue;
      const roll = (bird.bank*.7 + escapeBank(bird.alarm,bird.recovery,f.time-time,bird.drift))
        * Math.sign(f.turn);
      const length = (portrait ? 10 : 13) * (.9+.12*bird.size);
      starling(ctx,bird.screenX,bird.screenY,length,bird.vx,bird.vy,bird.vz,
        time*(9.55+1.7*bird.radius)+bird.phase/6.28,roll,ink*focus,bird.radius,width);
    }
    if (rewinding) return "Stepping back";
    if (progress>=1) return this.path.length + " birds in " + ((last-this.start)*step).toFixed(2) + " s";
    return count<=1 ? "One bird turns" : count + " birds turning";
  }
}
