import type { makeFlock } from "./flight";

type Flock = ReturnType<typeof makeFlock>;

export function ease(t:number) {
  const u=Math.min(1,Math.max(0,t));
  return u*u*u*(10+u*(-15+6*u));
}

// Integrate a critically damped spring on the *weights* of live birds.
// Each endpoint keeps flying. A second click preserves the current blend
// and its velocity, even while the previous transfer is still in progress.
export class TrackingCamera {
  private weights=new Map<number,{value:number; speed:number}>();
  private progress=0;

  get zoom() { return ease(this.progress); }
  weight(id:number) { return this.weights.get(id)?.value ?? 0; }

  reset() {
    this.weights.clear();
    this.progress=0;
  }

  advance(id:number,tracking:boolean,seconds:number,instant=false) {
    const step=seconds/1.55;
    this.progress=instant ? Number(tracking) :
      Math.max(0,Math.min(1,this.progress+(tracking ? step : -step)));
    if(instant || !this.weights.size || this.progress===0) {
      this.weights.clear();
      this.weights.set(id,{value:1,speed:0});
      return;
    }
    if(!this.weights.has(id)) this.weights.set(id,{value:0,speed:0});
    const frequency=9;
    const decay=Math.exp(-frequency*seconds);
    for(const [key,w] of this.weights) {
      const goal=Number(key===id);
      const delta=w.value-goal;
      const slope=w.speed+frequency*delta;
      w.value=goal+(delta+seconds*slope)*decay;
      w.speed=(w.speed-frequency*seconds*slope)*decay;
      if(!goal && w.value<.00005 && Math.abs(w.speed)<.001) this.weights.delete(key);
    }
  }

  centre(f:Flock,behind:number) {
    let x=0,y=0,z=0,total=0;
    for(const [id,{value}] of this.weights) {
      const b=f.birds[id];
      x+=(b.x+(f.x[id]-b.x)*behind)*value;
      y+=(b.y+(f.y[id]-b.y)*behind)*value;
      z+=(b.z+(f.z[id]-b.z)*behind)*value;
      total+=value;
    }
    return {x:x/total,y:y/total,z:z/total};
  }
}
