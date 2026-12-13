import { forward, type Look } from "./gaze";
// Body lengths, radians and cycles. See docs/starling-flight.md for sources
// and the distinction between measured timing and artistic pose parameters.
const tau = 2*Math.PI;
function smooth(x:number) {
  const t = Math.min(1,Math.max(0,x));
  return t*t*(3-2*t);
}

export function flightPose(cycles:number, effort:number, seed:number) {
  const phase = cycles-Math.floor(cycles);
  const down = .44+.045*effort;
  const stroke = Math.PI*(phase<down ? phase/down : 1+(phase-down)/(1-down));
  // Elbow closes first. The primaries follow the wrist through reversal.
  const elbow = smooth((phase-.39)/.22)*smooth((.9-phase)/.21);
  const hand = smooth((phase-.44)/.24)*smooth((.99-phase)/.24);
  const period = 12+Math.floor(seed*5);
  const run = (cycles+seed*period)%period;
  const glide = smooth((run-period+2.5)/.65)*smooth((period-run)/.65)*(1-effort);
  const flap = 1-glide;
  const strength = .93+.11*effort+.04*Math.sin(cycles*1.7);
  return {
    arm: (.1+.61*Math.cos(stroke+.15))*strength*flap+.08*glide,
    outer: (.06+.79*Math.cos(stroke-.29))*strength*flap+.04*glide,
    elbow:elbow*flap, hand:hand*flap,
    twist: Math.sin(stroke-.18)*flap,
    // Signed bending trails the wrist. The softer primaries reverse last.
    curvature: .58*strength*flap*Math.sin(stroke-.51),
    shaftLoad: strength*flap*Math.sin(stroke-.81),
    heave: .018*Math.cos(stroke-.33)*flap,
    pitch: .026*Math.sin(stroke-.48)*flap,
    tail: .06*Math.sin(stroke-.8)*flap,
    glide
  };
}

// Respond promptly on entry and let the feathers settle more slowly on exit.
export function followBank(previous:number, bank:number, dt:number) {
  const opening = Math.abs(bank)>Math.abs(previous) || bank*previous<0;
  return previous+(bank-previous)*(1-Math.exp(-dt/(opening ? .048 : .105)));
}

export function tailPose(bank:number) {
  const spread=smooth((Math.abs(bank)-.075)/.87);
  const turn=Math.tanh(bank*1.45);
  return {spread, twist:-.48*turn, steer:.039*turn};
}

type Pose = ReturnType<typeof flightPose>;
type Point = {x:number,y:number,z:number};
type Project = (forward:number, down:number, span:number)=>Point;

// Body-fixed axes. Turning through a head-on pose keeps both wings
// attached to the same shoulder instead of flipping the drawing.
export function birdFrame(vx:number,vy:number,vz:number,roll:number,pitch:number,ratio:number) {
  const heading=Math.atan2(vz,vx);
  const angle=.75*Math.atan2(vy,Math.hypot(vx,vz,8))-.08+pitch;
  const a=Math.cos(heading), b=Math.sin(heading);
  const c=Math.cos(angle), d=Math.sin(angle);
  const s=Math.sin(roll), r=Math.cos(roll);
  return (forward:number,down:number,span:number):Point => {
    const vertical=down*r-span*s, lateral=span*r+down*s;
    const h=forward*c-vertical*d;
    const z=h*b+lateral*a;
    const k=1/(1-ratio*z);
    return {x:(h*a-lateral*b)*k,y:(forward*d+vertical*c)*k,z};
  };
}

// A separate level frame lets the eyes stay horizontal while the torso rolls.
export function headFrame(vx:number,vy:number,vz:number,look:Look):Project {
  const heading = Math.atan2(vz,vx)+look.yaw;
  const pitch = .58*Math.atan2(vy,Math.hypot(vx,vz,8))-.045+look.nod;
  const a = Math.cos(heading), b = Math.sin(heading);
  const c = Math.cos(pitch), d = Math.sin(pitch);
  return (x,y,z) => ({
    x: (x*c-y*d)*a-z*b, y:x*d+y*c, z:(x*c-y*d)*b+z*a,
  });
}

// Elevation tangents of the shoulder, wrist and primaries in body space.
// The raised wing yields at the wrist while the lower one draws in slightly.
// Both arcs share the wrist tangent, including during a stroke reversal.
export function wingAngles(p:Pose, bank:number, side:number) {
  const turn=Math.max(-1,Math.min(1,side*bank));
  const load=Math.abs(turn);
  // Under load the shoulder leads the hand through mid-downstroke.
  const pressure=Math.max(0,p.twist)**2*(1-p.hand);
  const shoulder=p.arm*(1-.19*load)+.11-.11*turn-.24*pressure;
  const wrist=(.55*p.arm+.45*p.outer)*(1-.21*load)-.11*turn;
  const tip=wrist+.78*p.curvature+.32*(p.outer-p.arm)-.19-.09*turn+.09*p.shaftLoad+.21*pressure;
  // As the wing bottoms out, pitch the chord before the hand folds.
  const twist=.31-.72*p.twist-.30*Math.min(0,p.outer)*(1-p.hand)
    +.14*turn*(1-.45*p.hand)-.19*p.hand;
  return {shoulder,wrist,tip,twist};
}

// A constant-curvature section of length L has chord L*sin(a)/a,
// where a is half its change of direction. The series is stable at zero.
function arc(length:number, start:number, end:number) {
  const half=.5*(end-start);
  const chord=length*(1-half*half/6);
  return {span:chord*Math.cos(start+half), lift:chord*Math.sin(start+half)};
}

export function wingSurface(project:Project,p:Pose,bank:number,side:number) {
  const angles=wingAngles(p,bank,side);
  const turn=Math.max(-1,Math.min(1,side*bank));
  const inner=.39-.13*p.elbow;
  const outer=(.51-.18*p.hand)*(1+.075*Math.min(0,turn));
  const wrist=arc(inner,angles.shoulder,angles.wrist);
  return (s:number,chord:number)=>{
    const u=Math.min(1,s/.44), v=Math.max(0,(s-.44)/.56);
    const angle=angles.shoulder+(angles.wrist-angles.shoulder)*u+(angles.tip-angles.wrist)*v;
    const a=v>0 ? wrist : arc(inner*u,angles.shoulder,angle);
    const b=arc(outer*v,angles.wrist,angle);
    const sweep=.13-.078*Math.sin(u*Math.PI)-.21*p.elbow*u
      -(.24+.17*p.hand-.048*turn)*v*(.6+.4*v);
    const twist=angles.twist*(.54*u+.46*v*v);
    const offset=chord*Math.sin(twist)-.024*Math.sin(Math.PI*s);
    return project(sweep-chord*Math.cos(twist),-.024-a.lift-b.lift+offset*Math.cos(angle),
      side*(.047+a.span+b.span+offset*Math.sin(angle)));
  };
}

function wing(ctx:CanvasRenderingContext2D,project:Project,p:Pose,side:number,detail:boolean,bank:number) {
  const section=wingSurface(project,p,bank,side);
  const root=section(0,0), elbow=section(.22,.015), wristPoint=section(.44,-.02);
  const edge=section(.76,.018), tip=section(1,.03);
  const back=section(.31,.34-.06*p.hand),base=section(.02,.32);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(root.x,root.y);
  ctx.quadraticCurveTo(elbow.x,elbow.y,wristPoint.x,wristPoint.y);
  ctx.quadraticCurveTo(edge.x,edge.y,tip.x,tip.y);
  const n=detail ? 9 : 4;
  for(let i=1;i<=n;i++) {
    const f=i/n,at=1-.55*f;
    const chord=.03+(.27-.06*p.hand)*Math.sin(f*Math.PI*.53)**.72;
    const end=section(at,chord);
    const notch=section(at-.006,chord-.007-.01*(1-f));
    const curve=section(at+.025,chord-.004);
    ctx.quadraticCurveTo(curve.x,curve.y,end.x,end.y);
    ctx.lineTo(notch.x,notch.y);
  }
  ctx.quadraticCurveTo(back.x,back.y,base.x,base.y);
  ctx.closePath();
  ctx.fillStyle="#25222a";
  if(detail) {
    const shade=ctx.createLinearGradient(root.x,root.y,tip.x,tip.y);
    const top = side*((tip.x-root.x)*(base.y-root.y)-(tip.y-root.y)*(base.x-root.x))>0;
    shade.addColorStop(0,top ? "#304043" : "#1b1923");
    shade.addColorStop(.38,top ? "#413949" : "#2c2732");
    shade.addColorStop(.86,"#181720");
    shade.addColorStop(1,"#684e3d");
    ctx.fillStyle=shade;
  }
  ctx.fill();
  if(detail) {
    ctx.clip();
    for(let i=0;i<18;i++) {
      const f=i/18;
      const start=section(.63*(1-f),.055);
      const end=section(1-.94*f,.03+(.31-.06*p.hand)*Math.min(1,Math.sqrt(2*f)));
      ctx.beginPath();
      ctx.moveTo(start.x,start.y);
      ctx.lineTo(end.x,end.y);
      ctx.strokeStyle="#e4c69c40";
      ctx.lineWidth=.004;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(wristPoint.x,wristPoint.y);
    ctx.quadraticCurveTo(edge.x,edge.y,tip.x,tip.y);
    ctx.strokeStyle="#ffc78a99";
    ctx.lineWidth=.011;
    ctx.stroke();
  }
  ctx.restore();
}

function polygon(ctx:CanvasRenderingContext2D,points:Point[],color:string) {
  ctx.beginPath();
  for (const v of points) ctx.lineTo(v.x,v.y);
  ctx.closePath();
  ctx.fillStyle=color;
  ctx.fill();
}

// Project the long axis of an ellipsoid. Its cross-section remains
// visible when the chest or back faces the camera directly.
function volume(ctx:CanvasRenderingContext2D,front:Point,back:Point,radius:number,detail:boolean) {
  const dx=front.x-back.x,dy=front.y-back.y;
  const x=(front.x+back.x)/2,y=(front.y+back.y)/2;
  const length=Math.sqrt(.25*(dx*dx+dy*dy)+radius*radius);
  ctx.beginPath();
  ctx.ellipse(x,y,length,radius,Math.atan2(dy,dx),0,tau);
  ctx.fillStyle="#191921";
  if(detail) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.scale(length,radius);
    const shade=ctx.createRadialGradient(0,-.32,0,0,0,1);
    shade.addColorStop(0,"#2b3b3e");
    shade.addColorStop(.55,"#252535");
    shade.addColorStop(.96,"#16161c");
    shade.addColorStop(1,"#211f22");
    ctx.fillStyle=shade;
    ctx.fill();
    ctx.restore();
  } else ctx.fill();
}

function tail(ctx:CanvasRenderingContext2D,project:Project,p:Pose,bank:number) {
  const {spread,twist,steer}=tailPose(bank);
  const root=project(-.16,0,0);
  const tip=(rank:number)=>{
    const span=rank*(.053+.13*spread);
    return project(-.512+.045*spread*rank*rank,
      .012+.58*p.tail-.036*spread-span*Math.sin(twist),steer+span*Math.cos(twist));
  };
  for(let i=0;i<12;i++){
    const rank=i/5.5-1;
    polygon(ctx,[root,tip(rank-.1),tip(rank+.1)],i%2 ? "#19181e" : "#26242a");
  }
}

function head(ctx:CanvasRenderingContext2D,project:Project,p:Pose,detail:boolean) {
  const y=-.052-p.heave*.44;
  const bill=project(.51,y-.012-p.pitch*.3,0);
  const nose=project(.28,y,0);
  const towards=bill.z>nose.z;
  const beak=()=>{
    const top=project(.28,y-.034,0),bottom=project(.28,y+.013,0);
    const left=project(.28,y-.009,-.023),right=project(.28,y-.009,.023);
    const visible=left.z>right.z ? left : right;
    polygon(ctx,[top,bill,bottom],"#47352a");
    polygon(ctx,[visible,bill,top],detail ? "#ac874c" : "#312734");
    polygon(ctx,[visible,bill,bottom],"#47352a");
  };
  if (!towards) beak();
  volume(ctx,nose,project(.145,y+.027,0),.081,detail);
  if(towards) beak();
  if(detail) {
    for(const side of [-1,1]) {
      const eye=project(.265,y-.018,side*.076);
      if (eye.z<project(.235,y,0).z) continue;
      ctx.fillStyle="#ac8451";
      ctx.beginPath();
      ctx.arc(eye.x,eye.y,.016,0,tau);
      ctx.fill();
      ctx.fillStyle="#070710";
      ctx.beginPath();
      ctx.arc(eye.x,eye.y,.012,0,tau);
      ctx.fill();
      ctx.fillStyle="#fff3d8";
      ctx.fillRect(eye.x+.002,eye.y-.008,.005,.005);
    }
  }
}

// Apply atmospheric fading to the whole bird so occluded feathers
// cannot show through the chest in distant silhouettes.
let layer: CanvasRenderingContext2D | undefined;
export function starling(ctx:CanvasRenderingContext2D,x:number,y:number,length:number,
  vx:number,vy:number,vz:number,cycles:number,roll:number,opacity:number,seed:number,focal:number,tailBank=roll,look=forward) {
  const effort=Math.min(1,Math.abs(roll)*1.5+Math.max(0,-vy/140));
  const p=flightPose(cycles,effort,seed);
  const project=birdFrame(vx,vy,vz,roll,p.pitch,Math.min(.65,length/focal));
  const anchor=project(.215,-.045,0);
  const gaze=headFrame(vx,vy,vz,look);
  const face:Project=(x,y,z)=>{
    const point=gaze(x-.215,y+.045,z);
    return {x:anchor.x+point.x,y:anchor.y+point.y,z:anchor.z+point.z};
  };
  const detail=length>36;
  const destination=ctx;
  const extent=Math.ceil(length*1.5+3);
  if (opacity<.99 && extent<=192) {
    if (!layer) {
      const image=document.createElement("canvas");
      image.width=image.height=384;
      layer=image.getContext("2d")!;
    }
    ctx=layer;
    ctx.clearRect(0,0,extent*2,extent*2);
  }
  ctx.save();
  ctx.translate(ctx===destination ? x : extent,(ctx===destination ? y : extent)+length*p.heave);
  ctx.scale(length,length);
  ctx.globalAlpha=ctx===destination ? opacity : 1;
  const near=project(0,0,1).z>0 ? 1 : -1;
  wing(ctx,project,p,-near,detail,roll);
  if(vz>=0) tail(ctx,project,p,tailBank);
  else head(ctx,face,p,detail);
  // The tapered rump and neck bridge the volumes even in profile.
  volume(ctx,project(-.08,0,0),project(-.33,0,0),.061,false);
  volume(ctx,project(.23,-.037,0),project(.08,.01,0),.083,false);
  const front=project(.181,-.004,0), back=project(-.18,0,0);
  volume(ctx,front,back,.116,detail);
  if(detail) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle="#f3d8a778";
    for(let i=0;i<95;i++) {
      const angle=i*1.647;
      const f=-.26+.47*((i*.618)%1);
      const speck=project(f,.112*Math.sin(angle),.112*Math.cos(angle));
      if(speck.z<project(f,0,0).z) continue;
      ctx.fillRect(speck.x,speck.y,.009,.005);
    }
    ctx.restore();
  }
  if(vz<0) tail(ctx,project,p,tailBank);
  wing(ctx,project,p,near,detail,roll);
  if(vz>=0) head(ctx,face,p,detail);
  ctx.restore();
  if (destination!==ctx) {
    destination.globalAlpha=opacity;
    destination.drawImage(ctx.canvas,0,0,extent*2,extent*2,x-extent,y-extent,extent*2,extent*2);
    destination.globalAlpha=1;
  }
}
