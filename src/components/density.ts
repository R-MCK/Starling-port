import { advance, makeFlock } from "./flight";

export function population(width:number) {
  if(width<600) return {main:4600, horizon:600};
  if(width<1000) return {main:9800, horizon:1000};
  return {main:13500, horizon:1500};
}

// Keep IDs, neighbourhoods and replay history intact. Thin only the rendered
// ranks, using sustained frame time and a dead band to avoid flickering.
export class Density {
  quality=1;
  private elapsed=0;
  private frames=0;
  sample(dt:number) {
    if(dt<=0 || dt>.15) return;
    this.elapsed+=dt;
    this.frames++;
    if(this.elapsed<1) return;
    const ms=this.elapsed*1000/this.frames;
    if(ms>25) this.quality=Math.max(.45,this.quality-(ms>38 ? .34 : .12));
    if(ms<18) this.quality=Math.min(1,this.quality+.045);
    this.elapsed=0;
    this.frames=0;
  }
}

export class Horizon {
  readonly flock:ReturnType<typeof makeFlock>;
  private phase=0;

  constructor(count:number) {
    this.flock=makeFlock(count);
    // Approach from the opposite direction with an independent turn clock.
    this.flock.nextTurn=1.1;
    this.flock.panX=0;
    for (const bird of this.flock.birds) {
      bird.x*=-1;
      bird.vx*=-1;
      bird.y=bird.y*.6+bird.z*.24;
    }
  }

  step() {
    this.phase=1-this.phase;
    if(this.phase) advance(this.flock,.95);
  }

  draw(ctx:CanvasRenderingContext2D,width:number,height:number,behind:number,opacity:number,quality:number) {
    if(opacity<=0) return;
    const f=this.flock;
    const lag=f.tick ? (this.phase+behind)*.5 : 0;
    const t=f.time+(f.before.time-f.time)*lag;
    const unit=Math.min(width/920,height/620);
    const cx=width*(.31+.16*Math.sin(t*.21-.5));
    const cy=height*(.656+.023*Math.sin(t*.41));
    const scale=unit*.275*(f.zoom+(f.before.zoom-f.zoom)*lag);
    ctx.save();
    ctx.globalCompositeOperation="destination-over";
    ctx.fillStyle="#3f3036";
    ctx.globalAlpha*=opacity*.53;
    const count=Math.round(f.birds.length*quality);
    for(let i=0;i<count;i++) {
      const b=f.birds[i];
      const x=cx+(b.x+(f.x[i]-b.x)*lag)*scale;
      const y=cy+(b.y+(f.y[i]-b.y)*lag)*scale*.75;
      const size=(.5+b.size*.46+b.bank*.32)*Math.max(.76,unit);
      ctx.fillRect(x,y,size,size*(.56+.22*Math.sin(t*b.frequency+b.phase)));
    }
    ctx.restore();
  }
}
