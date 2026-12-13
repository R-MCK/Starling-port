// Camera coordinates use positive Z towards the viewer, as in the flock.
// Rotate world positions and headings through the same basis.
export type Heading = { yaw:number; pitch:number; roll:number };

export function heading(v:{vx:number;vy:number;vz:number}, last?:Heading): Heading {
  const flat = Math.hypot(v.vx,v.vz);
  const yaw = flat < 1 ? last?.yaw ?? 0 : Math.atan2(-v.vx,-v.vz);
  const pitch = Math.atan2(-v.vy,flat);
  if (!last) return {yaw,pitch,roll:0};
  const d = yaw-last.yaw;
  // A right turn tips the horizon left. Damp the roll as the head
  // stabilises, and lose the yaw cue during an almost vertical climb.
  const delta = Math.atan2(Math.sin(d),Math.cos(d));
  const target = .24*Math.tanh(delta*8)*Math.min(1,flat/55);
  return {
    yaw:last.yaw+.24*delta,
    pitch:last.pitch+.24*(pitch-last.pitch),
    roll:last.roll+.14*(target-last.roll),
  };
}

export function flightCamera(width:number,height:number,elapsed:number,zoom:number,eyes?:Heading) {
  const yaw = eyes ? eyes.yaw : zoom*(-.76*Math.cos(elapsed*.53)+.28*Math.sin(elapsed*.83));
  const pitch = eyes ? eyes.pitch : zoom*(.13*Math.sin(elapsed*.64)-.07);
  const bank = eyes ? eyes.roll*zoom : zoom*.085*Math.sin(elapsed*.53);
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const sr=Math.sin(bank),cr=Math.cos(bank);
  const focal = eyes ? Math.min(width*.71,height*.88) : Math.min(height*1.19,width*1.22);
  const range = 13.6+2.8*Math.sin(.86*elapsed+.3)+1.5*Math.cos(.45*elapsed);
  const distance = eyes ? 0 : range+(1-zoom)**3*380;
  const cx = eyes ? width*.5 : width*(.5+.098*zoom*Math.sin(.67*elapsed));
  const centerY = eyes ? height*.5 : height*(.46+.057*zoom*Math.sin(1.07*elapsed));
  function rotate(x:number,y:number,z:number) {
    const u=cy*x-sy*z, w=sy*x+cy*z;
    const v=cp*y-sp*w;
    return {x:cr*u-sr*v, y:sr*u+cr*v, z:sp*y+cp*w};
  }
  function project(x:number,y:number,z:number) {
    const p=rotate(x,y,z);
    const depth=distance-p.z;
    const scale=focal/Math.max(2,depth);
    return {x:cx+p.x*scale,y:centerY+p.y*scale,depth,scale};
  }
  // A bird beside us is seen in profile even when flying parallel. Express
  // its heading in the local sight line instead of the centre of the lens.
  function facing(x:number,y:number,vx:number,vy:number,vz:number) {
    const v=rotate(vx,vy,vz);
    if (!eyes) return v;
    const u=(x-cx)/focal, down=(y-centerY)/focal;
    const flat=Math.sqrt(1+u*u), length=Math.sqrt(flat*flat+down*down);
    const forward=(u*v.x-v.z)/flat;
    return {x:(v.x+u*v.z)/flat, y:(flat*v.y-down*forward)/length,
      z:-(down*v.y+flat*forward)/length};
  }
  return {rotate,project,facing,distance,focal,cx,centerY};
}

// Defocus grows with the difference in inverse distance from the tracked bird.
export function defocus(depth:number, focus:number, zoom:number) {
  const delta = 1 - focus / depth;
  const amount = Math.min(1, Math.max(0, (Math.abs(delta)-.12) * 2.7));
  return Math.sign(delta)*amount*amount*(3-2*amount)*zoom;
}

// A near neighbour overtakes the camera on a shallow curved flight path.
// Its heading is tangent to the path, including through the closest point.
export function flyby(time:number, width:number, height:number, focal:number, seed:number) {
  const index = Math.floor(time / 5);
  const phase = seed + index * 2.4;
  const t = time - 5*index - 2.55 - .44*Math.sin(phase);
  const direction = Math.cos(phase) > 0 ? 1 : -1;
  const depth = 3.9 + .42*Math.sin(phase*3) + 2.7*t*t;
  const speed = 8.5*width/focal;
  const scale = focal/depth;
  const rise = 1.5*Math.sin(phase*2+.4);
  return {
    x:width*.5 + direction*speed*t*scale,
    y:height*(direction>0?.27:.66) + rise*t*scale,
    depth, length:scale*2.6,
    vx:direction*speed*8, vy:rise*8, vz:-43.2*t,
    bank:direction*(.49+.23*Math.sin(phase+3*t)),
    tailBank:direction*(.49+.23*Math.sin(phase+3*(t-.075))),
    alpha:Math.min(1, Math.max(0,(1.8-Math.abs(t))*3))
  };
}


// Rotate the landscape around the same optical axis as the flock. Reserve
// enough sky at entry for the most tilted frame, avoiding a zoom on each bank.
export function landscape(eyes: Heading, mix:number, width:number, height:number) {
  const aspect=width/Math.max(1,height);
  const margin = .24*Math.max(aspect,1/Math.max(.1,aspect));
  const scale = 1+mix*(margin+.18);
  const drift = 6*mix*Math.sin(eyes.yaw);
  const lift = mix*(7*Math.sin(eyes.pitch)-4);
  return `rotate(${eyes.roll*mix}rad) translate(${drift}%,${lift}%) scale(${scale})`;
}
