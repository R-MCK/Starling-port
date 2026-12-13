import { flightProfile } from "./flightProfile";
import { starling } from "./starling";
import { ease, type TrackingCamera } from "./trackingCamera";
import { birdBank, escapeBank, flockScale, silhouette, lagged, repulsionRadius, type FlightRules, type makeFlock } from "./flight";

type Flock = ReturnType<typeof makeFlock>;
type Bird = Flock["birds"][number];
export type Inspection = {
  id:number;
  mode:keyof FlightRules;
  tracking:boolean;
  camera:TrackingCamera;
  bottom:number;
  caption:HTMLElement|null;
  explanation?:HTMLElement|null;
};

export function pickBird(f:Flock,x:number,y:number,limit=32,selected=-1) {
  // A faint background bird can project directly over a highlighted neighbour.
  if(selected>=0) {
    const {links}=neighbourhood(f,selected);
    let closest=-1, distance=Math.min(limit,22)**2;
    for(const {other} of links) {
      const d=(other.screenX-x)**2+(other.screenY-y)**2;
      if(d<distance) { closest=other.id; distance=d; }
    }
    if(closest>=0) return closest;
  }
  let best = limit*limit, id = -1;
  for(const b of f.birds) {
    const d=(b.screenX-x)**2+(b.screenY-y)**2;
    if(d<best) { best=d; id=b.id; }
  }
  return id;
}

// Prefer a readable cluster on entry. A manual pick always takes precedence.
export function openingBird(f:Flock,width:number,height:number) {
  let best=-Infinity, selected=0;
  for(const b of f.birds) {
    const centre=Math.hypot(b.screenX/width-.5,b.screenY/height-.426);
    if(b.available*2-centre+1<=best) continue;
    let clearance=6;
    for(let i=0;i<b.available;i++) {
      const other=f.birds[b.near[i]];
      clearance=Math.min(clearance,Math.hypot(other.x-b.x,other.y-b.y));
      for(let j=0;j<i;j++) {
        const prev=f.birds[b.near[j]];
        clearance=Math.min(clearance,Math.hypot(other.x-prev.x,other.y-prev.y));
      }
    }
    const score=b.available*2-centre+clearance/6;
    if(score>best) { best=score; selected=b.id; }
  }
  return selected;
}

// Use the same cached candidates as steering, including while paused.
// Repulsion uses 3D distance even when birds overlap in the projection.
export function neighbourhood(f:Flock,id:number) {
  const b=f.birds[id];
  const radius=repulsionRadius(f.rules.spacing);
  const count=Math.min(b.available,f.rules.neighbours);
  const links=Array.from(b.near.subarray(0,count),index=>{
    const other=f.birds[index];
    const dx=other.x-b.x, dy=other.y-b.y;
    const distance=Math.hypot(dx,dy,other.z-b.z);
    return {other,inside:distance<radius};
  });
  return {b,links,radius};
}

// Describe the same links and 3D separation test that the overlay draws.
export function explainDecision(mode:Inspection["mode"], rules:FlightRules, links:ReturnType<typeof neighbourhood>["links"]) {
  if (!links.length) return "No neighbours in range. The flock still draws this bird back towards the centre.";
  if (mode==="alignment") {
    if (!rules.alignment) return "Alignment is off. This bird still keeps its distance, but ignores its neighbours’ speed and direction.";
    return "The arrows show each neighbour’s heading. Longer arrows mean a stronger pull to match their movement.";
  }
  if (mode==="spacing") {
    const close = links.filter(link=>link.inside).length;
    if (!close) return "All neighbours are outside this bird’s personal space. Spacing draws it closer to them.";
    return (close===1 ? "1 neighbour is" : close+" neighbours are") +
      " too close in 3D. Red links show where this bird steers away.";
  }
  return (links.length===1 ? "This bird tracks one neighbour." : "This bird combines the movements of the linked neighbours.") +
    " Tap a linked bird to follow it.";
}

function circle(ctx:CanvasRenderingContext2D,x:number,y:number,r:number) {
  ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI);
}

// A shared orthographic camera keeps the links registered to the actual
// flight paths. Reserve space for the panel and the largest search radius.
export function inspectionCamera(width:number,bottom:number) {
  const top=bottom<300 ? 4 : Math.min(104,bottom*.19);
  const scale=Math.min(width-24,bottom-top)/34;
  return {cx:width/2,cy:(top+bottom)/2,scale:Math.max(2,scale)};
}

function line(ctx:CanvasRenderingContext2D,x:number,y:number,u:number,v:number) {
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
}

function ring(ctx:CanvasRenderingContext2D,b:Bird,r:number,color:string) {
  circle(ctx,b.screenX,b.screenY,r);
  ctx.strokeStyle=color;
  ctx.lineWidth=1.7;
  ctx.stroke();
}

export function drawInspection(ctx:CanvasRenderingContext2D,f:Flock,view:Inspection,
  width:number,height:number,behind:number) {
  if(!view.caption || view.id<0) return;
  const {b,links,radius}=neighbourhood(f,view.id);
  const caption="Bird #"+(b.id+1)+" · "+links.length+(links.length===1?" neighbour":" neighbours");
  if(view.caption.textContent!==caption) view.caption.textContent=caption;
  if (view.explanation) {
    const text=view.tracking ? explainDecision(view.mode,f.rules,links) : "Tap a bird to zoom in and follow its neighbours.";
    if(view.explanation.textContent!==text) view.explanation.textContent=text;
  }
  const gold="#ffdb85", mint="#b4ffea", coral="#ff5544";
  ctx.save();
  const camera=view.camera;
  const zoom=camera.zoom;
  if(!zoom) {
    ctx.shadowColor="#16111a"; ctx.shadowBlur=3;
    ring(ctx,b,14,"#fff8e6");
    ctx.fillStyle=gold; circle(ctx,b.screenX,b.screenY,4); ctx.fill();
    ctx.restore();
    return;
  }

  ctx.clearRect(0,0,width,height);
  const frame=inspectionCamera(width,view.bottom || height*.7);
  const {time,zoom:wideZoom,panX,panY}=lagged(f,behind);
  const wide=flockScale(width,height);
  const focus=new Set([b,...links.map(l=>l.other)]);
  const focal=Math.max(width,height);
  const cycles=(bird:Bird)=>time*(9.55+1.7*bird.radius)+bird.phase/6.28;
  const {x,y,z}=camera.centre(f,behind);
  const wideScale=wideZoom*(1+.32*Math.tanh(z/160));
  // Interpolate magnification logarithmically, bringing the target into
  // frame before the most magnified part of the approach.
  const pan=1-(1-zoom)**2;
  const anchorX=frame.cx+(x*wideScale+panX)*wide.horizontal*(1-pan);
  const anchorY=frame.cy+(height*.426-frame.cy+(y*wideScale+panY)*wide.vertical)*(1-pan);
  const magnify=(start:number)=>start*(frame.scale/start)**zoom;
  const sx=magnify(wide.horizontal*wideScale), sy=magnify(wide.vertical*wideScale);
  const detail=ease((zoom-.35)/.46);
  const reveal=ease((zoom-.62)/.36);
  const size=Math.min(62,frame.scale*2.75)*reveal;
  ctx.fillStyle="#201f1b";
  for(const bird of f.birds) {
    const i=bird.id;
    const bx=bird.x+(f.x[i]-bird.x)*behind;
    const by=bird.y+(f.y[i]-bird.y)*behind;
    const bz=bird.z+(f.z[i]-bird.z)*behind;
    const dz=bz-z;
    const perspective=1+.32*Math.tanh(bz/160);
    const depthShift=(wideZoom*perspective-wideScale)*(1-pan);
    // Near ranks sweep past faster during travel. At rest the projection
    // stays orthographic so the spacing circle keeps its meaning.
    const parallax=1+.38*Math.tanh(dz/38)*4*zoom*(1-zoom);
    const px=anchorX+(bx-x)*sx*parallax+bx*depthShift*wide.horizontal;
    const py=anchorY+(by-y)*sy*parallax+by*depthShift*wide.vertical;
    bird.screenX=px;
    bird.screenY=py;
    if(focus.has(bird) && reveal===1) continue;
    const fade=Math.max(0,1-Math.abs(dz)/64);
    const opacity=(1-detail+detail*(.06+.42*fade*fade))*(focus.has(bird)?1-reveal:1);
    if((detail===1 && fade<.1 && !focus.has(bird)) ||
      px< -62 || py< -62 || px>width+62 || py>height+62) {
      bird.screenX=bird.screenY=-1e6;
      continue;
    }
    const length=bird.size*wide.birdSize*perspective;
    if(detail<1) {
      ctx.globalAlpha=opacity*(1-detail);
      silhouette(ctx,bird,px,py,length*(1+zoom*2),time,f.turn,
        escapeBank(bird.alarm,bird.recovery,f.time-time,bird.drift));
    }
    if(detail>0) flightProfile(ctx,px,py,Math.max(2,sx*(.38+.94*fade)),bird.vx,bird.vy,bird.vz,
      cycles(bird),birdBank(bird,time,f.turn),bird.radius,focal,opacity*detail);
  }
  const cx=b.screenX,cy=b.screenY,scale=frame.scale;
  ctx.globalAlpha=1;
  if(!reveal) {
    ring(ctx,b,12,gold);
    ctx.restore();
    return;
  }
  ctx.globalAlpha=reveal;
  const spacing=view.mode==="spacing";
  const inner=12+(size*.81-12)*reveal, outer=size*.48;
  ctx.shadowColor="#201425bd"; ctx.shadowBlur=4;
  if(spacing) {
    circle(ctx,cx,cy,radius*scale);
    ctx.fillStyle="#cb52421c"; ctx.fill();
    ctx.strokeStyle="#fff1de"; ctx.lineWidth=1.4;
    ctx.setLineDash([5,5]); ctx.stroke(); ctx.setLineDash([]);
  }
  for(const {other,inside} of links) {
    const color=spacing && inside ? coral : mint;
    const ox=other.screenX,oy=other.screenY;
    const angle=Math.atan2(oy-cy,ox-cx);
    const u=Math.cos(angle),v=Math.sin(angle);
    const gap=Math.min(1,Math.hypot(ox-cx,oy-cy)/(inner+outer+10));
    ctx.strokeStyle=color; ctx.lineWidth=1.65;
    line(ctx,cx+u*inner*gap,cy+v*inner*gap,ox-u*outer*gap,oy-v*outer*gap);
    ring(ctx,other,outer,color);
    if(view.mode==="alignment" && f.rules.alignment>0) {
      ctx.save();
      ctx.translate(ox,oy);
      ctx.rotate(Math.atan2(other.vy,other.vx));
      const end=outer+scale*f.rules.alignment*.018;
      ctx.lineWidth=2.4;
      line(ctx,outer,0,end,0);
      ctx.fillStyle=mint; ctx.beginPath(); ctx.moveTo(end+6,0);
      ctx.lineTo(end-2,-4); ctx.lineTo(end-2,4); ctx.fill();
      ctx.restore();
    }
  }
  ring(ctx,b,inner,gold);
  ctx.shadowBlur=0;
  for(const bird of [...focus].reverse()) {
    starling(ctx,bird.screenX,bird.screenY,size*(.6+.4*camera.weight(bird.id)),
      bird.vx,bird.vy,bird.vz,cycles(bird),birdBank(bird,time,f.turn),reveal,bird.radius,focal);
  }
  ctx.restore();
}
