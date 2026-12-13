import type { Horizon } from "./density";
import { starling } from "./starling";
import { escapeBank, flockScale, locate, paint, prepareNeighbours, silhouette, step, type makeFlock, type Point, type Signal } from "./flight";

type Flock = ReturnType<typeof makeFlock>;
const capacity = 61;
const stride = 10;
// Steps recorded after a test signal starts, before the replay begins.
const recorded = 15;
type Snapshot = {
  tick: number; time: number; zoom: number; panX: number; panY: number;
  turn: number; data: Float32Array; signals: Signal[];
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

// Playback time is deliberately slower than the recorded simulation clock.
const rewind = 820, hold = 720, relay = 430;
export function playback(ms:number, origin:number, last:number, now:number) {
  const position=Math.max(0,Math.min(last-origin,(ms-rewind-hold)/relay));
  const focus=smooth(ms/rewind);
  return {at:ms<rewind ? now-(now-origin)*focus : origin+position,
    focus, rewinding:ms<rewind, done:position>=last-origin};
}

export type Replay = {
  index:number; moment:Moment; paused:boolean; demo:boolean;
};

export type Moment = {
  bird:number; neighbours:number; total:number;
  events:{x:number;y:number;ms:number;bird:number;reached:number}[];
};

export class Trace {
  moment?: Moment;
  private frames: Snapshot[] = [];
  private oldest = Infinity;
  private view: Flock;
  private path: Signal[] = [];
  private until = 0;
  // The step on which the test signal's alarm is committed.
  private seedTick = 0;
  private elapsed = 0;
  private start = 0;
  private end = 0;
  private seed?: number;
  private demos = new WeakSet<Signal>();
  private responses:Signal[]=[];
  private paused=false;
  private dirty=true;
  replay?:Replay;

  seek(index:number) {
    if(!this.playing) return;
    const target=this.path[Math.max(0,Math.min(index,this.path.length-1))];
    this.elapsed=rewind+hold+(target.tick-this.start)*relay;
    this.paused=true;
    this.dirty=true;
  }

  pick(point:Point) {
    if(!this.replay) return false;
    let selected=-1, nearest=21;
    for(let i=0;i<=this.replay.index;i++) {
      const bird=this.view.birds[this.path[i].bird];
      const distance=Math.hypot(point.x-bird.screenX,point.y-bird.screenY);
      if(distance<nearest) { selected=i; nearest=distance; }
    }
    if(selected<0) return false;
    this.seek(selected);
    return true;
  }

  toggle() {
    if(!this.playing) return;
    if(this.replay?.index===this.path.length-1) {
      this.elapsed=rewind;
      this.paused=false;
    } else this.paused=!this.paused;
    this.dirty=true;
  }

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
    this.replay=undefined;
    this.responses=[];
  }

  reset() {
    this.cancel();
    this.oldest = Infinity;
  }

  record() {
    const {tick, time, zoom, panX, panY, turn, birds} = this.live;
    const slot = tick % capacity;
    const data = this.frames[slot]?.data ?? new Float32Array(birds.length * stride);
    const signals=this.frames[slot]?.signals ?? [];
    signals.length=0;
    this.frames[slot] = {tick, time, zoom, panX, panY, turn, data, signals};
    this.oldest = Math.max(Math.min(this.oldest, tick), tick - capacity + 1);
    for (let i=0,j=0; i<birds.length; i++,j+=stride) {
      const b = birds[i];
      if (b.signal?.tick===tick) {
        signals.push(b.signal);
        if(i===this.seed && tick===this.seedTick) this.demos.add(b.signal);
      }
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
    prepareNeighbours(this.live);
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
    // The alarm set above is committed by the next step.
    this.seedTick = this.live.tick + 1;
    this.until = this.live.tick + recorded;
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
      if (this.seed !== undefined && (origin.bird !== this.seed || origin.tick !== this.seedTick)) continue;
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
    // Track all branches rooted in this exact event, even if a bird has
    // since reacted again. Other birds touched by the same flick are separate roots.
    const related=new Set<Signal>();
    const recipients=new Set<number>();
    const reached=new Map<number,number>();
    this.responses=[];
    for(let tick=this.start;tick<=this.path[this.path.length-1].tick;tick++) {
      for(const event of this.frames[tick%capacity].signals) {
        if(event!==this.path[0] && !(event.parent && related.has(event.parent))) continue;
        related.add(event);
        if(!recipients.has(event.bird)) this.responses.push(event);
        recipients.add(event.bird);
      }
      reached.set(tick,recipients.size);
    }
    this.moment = {bird, neighbours:this.live.birds[bird].degree, total:this.live.birds.length,
      events:this.path.map(event=>{
        const {data,panX,panY,zoom} = this.frames[event.tick % capacity];
        const j=event.bird*stride;
        const depth=1+.32*Math.tanh(data[j+2]/160);
        return {x:data[j]*depth*zoom+panX, y:data[j+1]*depth*zoom+panY,
          bird:event.bird, reached:reached.get(event.tick)!, ms:Math.round((event.tick-this.start)*step*1000)};
      })};

    this.elapsed = 0;
    this.paused=false;
    this.dirty=true;
    return true;
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, ms: number, horizon?:Horizon) {
    if(this.paused && !this.dirty) return this.replay;
    this.dirty=false;
    if(!this.paused) this.elapsed += ms;
    const last = this.path[this.path.length-1].tick;
    const {at, focus, done, rewinding} = playback(this.elapsed,this.start,last,this.end);
    if(done) this.paused=true;
    const tick = Math.ceil(at);
    const prev = Math.max(this.start,tick-1);
    const a = this.frames[prev % capacity], b = this.frames[tick % capacity];
    if (a?.tick !== prev || b?.tick !== tick) { this.cancel(); return; }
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
      const upper=height<=570 ? 66 : Math.min(146,height*.21);
      const lower=height-(height<=570 ? 160 : Math.max(288,height*.22+82));
      const fit = Math.min(16, width*.67/(horizontal*(right-left)),
        Math.max(60,lower-upper)/(vertical*(bottom-top)));
      camera.zoom += (fit-camera.zoom)*focus;
      camera.panX += (-(left+right)*fit/2-camera.panX)*focus;
      camera.panY += (-(top+bottom)*fit/2-(height*.426-(upper+lower)/2)/vertical-camera.panY)*focus;
    };
    frame(f,b.data);
    frame(f.before,a.data);
    ctx.save();
    ctx.globalAlpha=1-.85*focus;
    f.quality=this.live.quality;
    paint(ctx,f,width,height,tick-at,true);
    horizon?.draw(ctx,width,height,0,Math.max(0,1-focus*3),f.quality);
    ctx.restore();

    if(rewinding) return;
    // On a slow device paint thins out birds whose alarm has faded. The
    // replay still needs every recorded participant in its place.
    for(const {bird} of this.responses) {
      const b=f.birds[bird];
      if(b.screenX<-1e5) Object.assign(b,locate(f,bird,width,height,tick-at));
    }
    const time = f.time-(tick-at)*(f.time-f.before.time);
    let index=0;
    while(index+1<this.path.length && this.path[index+1].tick<=at) index++;
    if(this.replay?.index!==index || this.replay.paused!==this.paused) {
      this.replay={index,paused:this.paused,moment:this.moment!,demo:this.demos.has(this.path[0])};
    }

    // Show the wider response faintly, then isolate one recorded parent chain.
    ctx.save();
    ctx.fillStyle="#086068";
    // A wide screen spreads the same birds over more sky, so draw them larger.
    const mark=portrait ? 2.3 : 3.6;
    ctx.globalAlpha=portrait ? .64 : .82;
    for(const event of this.responses) {
      if(event.tick>at) break;
      const b=f.birds[event.bird];
      if(b.screenX<0 || b.screenY<0 || b.screenX>width || b.screenY>height) continue;
      silhouette(ctx,b,b.screenX,b.screenY,mark,time,f.turn,b.alarm);
    }
    ctx.globalAlpha=1;
    const project=(i:number)=>f.birds[this.path[i].bird];
    const current=project(index);
    const next=this.path[index+1];
    const fraction=next ? (at-this.path[index].tick)/(next.tick-this.path[index].tick) : 0;
    const target=next ? project(index+1) : current;
    const px=current.screenX+(target.screenX-current.screenX)*fraction;
    const py=current.screenY+(target.screenY-current.screenY)*fraction;
    ctx.beginPath();
    ctx.moveTo(project(0).screenX,project(0).screenY);
    for(let i=1;i<=index;i++) ctx.lineTo(project(i).screenX,project(i).screenY);
    ctx.lineTo(px,py);
    ctx.lineJoin="round";
    ctx.strokeStyle="#382838aa"; ctx.lineWidth=3.5; ctx.stroke();
    ctx.strokeStyle="#fff1bb"; ctx.lineWidth=1.7; ctx.stroke();
    const disc=(x:number,y:number,r:number,color:string)=>{
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    };
    for(let i=0;i<=index;i++) {
      const bird=project(i);
      const x=bird.screenX,y=bird.screenY;
      const active=i===index;
      const size=portrait ? 15 : 18;
      if(!active && i!==0 && i!==index-1) {
        disc(x,y,4,"#322532"); disc(x,y,2.5,"#fff1bb");
        continue;
      }
      if(active) {
        disc(x,y,size+6,"#fff2ce");
        ctx.strokeStyle="#362231"; ctx.lineWidth=1.5; ctx.stroke();
      }
      const roll=(bird.bank*.7+escapeBank(bird.alarm,bird.recovery,f.time-time,bird.drift))*Math.sign(f.turn);
      starling(ctx,x,y,size,bird.vx,bird.vy,bird.vz,time*(9.55+1.7*bird.radius)+bird.phase/6.28,
        roll,1,bird.radius,width);
    }
    if(fraction>0) disc(px,py,4,"#fff8dd");
    const tag="#"+(current.id+1);
    ctx.font="500 13px Satoshi, sans-serif";
    ctx.textAlign="center";
    const w=ctx.measureText(tag).width+18;
    const previous=index>0 ? project(index-1) : target;
    const below=previous.screenY<current.screenY && current.screenY+66<height-(height<=570 ? 148 : 286);
    const y=current.screenY+(below ? 1 : -1)*(portrait ? 40 : 45);
    ctx.beginPath();ctx.roundRect(current.screenX-w/2,y-12,w,24,12);
    ctx.fillStyle="#171823";ctx.fill();
    ctx.fillStyle="#fff2ce";ctx.fillText(tag,current.screenX,y+4);
    ctx.restore();
    return this.replay;
  }
}
