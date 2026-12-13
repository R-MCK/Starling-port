import { birdFrame, flightPose, wingSurface } from "./starling";

// A small projected mesh for the middle and far ranks. Use the same pose,
// camera-relative heading and wing joints as the textured near birds.
export function flightProfile(ctx:CanvasRenderingContext2D, x:number, y:number, size:number,
  vx:number, vy:number, vz:number, cycles:number, bank:number, seed:number, focal:number, alpha:number) {
  const effort=Math.min(1,Math.abs(bank)*1.5+Math.max(0,-vy/140));
  const pose=flightPose(cycles,effort,seed);
  const project=birdFrame(vx,vy,vz,bank,pose.pitch,size/focal);
  const root=project(.12,-.025,0), back=project(-.18,.015,0);
  ctx.save();
  ctx.translate(x,y+pose.heave*size);
  ctx.scale(size,size);
  ctx.globalAlpha=alpha;
  ctx.fillStyle="#211d20";
  const shaded=size>32;
  for(let side=-1;side<=1;side+=2) {
    const section=wingSurface(project,pose,bank,side);
    const elbow=section(.21,.005), joint=section(.44,0);
    const edge=section(.74,.007), tip=section(1,.054);
    // Round the wrist through the adjacent sections. Taper the tips
    // separately so an edge-on wing doesn't end in a square stroke cap.
    const front=()=>{
      ctx.beginPath();
      ctx.moveTo(root.x,root.y);
      ctx.quadraticCurveTo(elbow.x,elbow.y,(elbow.x+joint.x)/2,(elbow.y+joint.y)/2);
      ctx.quadraticCurveTo(joint.x,joint.y,(joint.x+edge.x)/2,(joint.y+edge.y)/2);
      ctx.quadraticCurveTo(edge.x,edge.y,tip.x,tip.y);
    };
    front();
    const primary=section(.88,.18), trailing=section(.65,.29);
    const secondary=section(.43,.32), base=section(.22,.31);
    ctx.quadraticCurveTo(primary.x,primary.y,trailing.x,trailing.y);
    ctx.quadraticCurveTo(secondary.x,secondary.y,base.x,base.y);
    ctx.lineTo(back.x,back.y);
    if (shaded) {
      const shade=ctx.createLinearGradient(root.x,root.y,tip.x,tip.y);
      shade.addColorStop(0,"#19191d");
      shade.addColorStop(.48,"#2b2324");
      shade.addColorStop(.84,"#211e22");
      shade.addColorStop(1,"#392b26");
      ctx.fillStyle=shade;
    }
    ctx.fill();
    // Cambered leading edge remains visible when the wing turns edge-on.
    front();
    ctx.lineCap="round";
    ctx.strokeStyle="#251f22";
    ctx.lineWidth=.023;
    ctx.stroke();
  }
  ctx.fillStyle="#19191c";
  const rump=project(-.24,.01,0), bill=project(.42,-.052,0);
  const spread=.076+.027*Math.abs(bank);
  const left=project(-.49,.03,-spread), right=project(-.49,.03,spread);
  ctx.beginPath();
  const tail=project(-.51,.02,0);
  ctx.moveTo(root.x,root.y);
  ctx.lineTo(left.x,left.y);
  ctx.quadraticCurveTo(tail.x,tail.y,right.x,right.y);
  ctx.fill();
  const axis=Math.atan2(bill.y-rump.y,bill.x-rump.x);
  const extent=Math.hypot(bill.x-rump.x,bill.y-rump.y);
  ctx.beginPath();
  ctx.ellipse(0,0,.089+.29*extent,.089,axis,0,2*Math.PI);
  ctx.fill();
  const head=project(.235,-.04,0);
  ctx.beginPath();
  ctx.arc(head.x,head.y,.071,0,2*Math.PI);
  ctx.fill();
  const beak=project(.26,.005,0);
  ctx.beginPath();
  ctx.moveTo(head.x,head.y);
  ctx.lineTo(bill.x,bill.y);
  ctx.lineTo(beak.x,beak.y);
  ctx.fill();
  ctx.restore();
}
