// Indexed rest meshes in body lengths. Wing vertices use span, chord and
// camber coordinates so an entire feather follows the moving arm and wrist.
type Vertex = [number,number,number];
export function plumage(level: number, wingsOnly = false) {
  const vertices:number[] = [], triangles:number[] = [];
  const high = level===2;
  const detail = level>0;
  function sheet(cols:number,rows:number,part:number,variation:number,
    sample:(u:number,v:number)=>Vertex) {
    const start=vertices.length/7;
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      const u=i/cols,v=j/rows;
      vertices.push(...sample(u,v),u,v,part,variation);
      if(i && j) {
        const k=start+j*(cols+1)+i;
        triangles.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
      }
    }
  }

  // Longitudinal sections from rump through keel, throat, crown and face.
  // Each row is [forward, vertical centre, vertical radius, lateral radius].
  const rings=[
    [-.38,0,.018,.046],[-.29,-.006,.045,.065],[-.18,-.006,.078,.091],
    [-.06,0,.105,.109],[.07,.004,.111,.107],[.145,.003,.103,.099],
    [.195,-.011,.083,.082],[.225,-.032,.078,.074],[.26,-.052,.081,.077],
    [.29,-.058,.072,.071],[.318,-.058,.053,.054],[.337,-.055,.023,.026],
    [.34,-.055,0,0]
  ];
  function body(u:number,v:number,lift=0):Vertex {
    const t=v*(rings.length-1),i=Math.min(Math.floor(t),rings.length-2),f=t-i;
    function section(k:number) {
      const a=rings[Math.max(0,i-1)][k],b=rings[i][k],c=rings[i+1][k],d=rings[Math.min(i+2,rings.length-1)][k];
      return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    }
    const angle=u*Math.PI*2;
    return [section(0),section(1)+(section(2)+lift)*Math.cos(angle),(section(3)+lift)*Math.sin(angle)];
  }
  if (!wingsOnly) sheet(high?56:detail?24:10,(rings.length-1)*(high?4:1),0,0,body);
  // Overlapping contour feathers follow the curvature of the keel and neck.
  // Tips lift away from the body, with shorter rows towards the crown.
  if(high && !wingsOnly) for(let row=0;row<20;row++) {
    const count=row<4 ? 30 : 44;
    for(let i=0;i<count;i++) {
      const noise=Math.sin(73.3*i+row*18.1)*43758.54;
      const seed=noise-Math.floor(noise);
      const throat=Math.max(0,Math.cos(i*2*Math.PI/count))*Math.max(0,(row-13)/6);
      const root=.16+row*.031+.014*seed;
      sheet(3,4,7,seed,(u,v)=>{
        const taper=Math.sqrt(1-v**3);
        const across=(i+.5*(row%2)+(u-.5)*1.48*taper+.26*v*Math.sin(i+row*1.7))/count;
        const lift=-.002+v*(.006+.004*seed+.014*throat)+.002*Math.sin(u*Math.PI)*taper;
        return body(across,root-v*(.054+.018*seed+.026*throat),lift);
      });
    }
  }
  if (!wingsOnly) sheet(detail?12:5,5,1,0,(u,v)=>{
    const angle=u*Math.PI*2, taper=(1-v)**.79;
    return [.298+.177*v,-.055-.007*v+.026*taper*Math.cos(angle),.032*taper*Math.sin(angle)];
  });

  for(const side of [-1,1]) {
    if(detail && !wingsOnly) sheet(high?16:8,high?10:5,2,side,(u,v)=>{
      const radius=.0165*Math.sin(v*Math.PI);
      return [.275+radius*Math.cos(u*Math.PI*2),-.072+radius*Math.sin(u*Math.PI*2),
        side*(.069+.012*Math.cos(v*Math.PI))];
    });
    // The contiguous wing under the feather tracts closes gaps on the fold.
    sheet(detail?8:3,detail?16:6,side*3,0,(u,v)=>
      [v*(detail ? .79 : .96),u*(.269*(1-v**2.25))+.05*v**4,.009*Math.sin(u*Math.PI)*(1-.7*v)]);
    if(!detail) {
      sheet(2,3,side*4,0,(u,v)=>[.54+.46*v,u*.23*(1-v),0]);
      continue;
    }
    // Separate, arched vanes with offset tips and overlapping trailing edges.
    // The outer primaries are longer and narrower than the secondaries.
    for(let i=0;i<18;i++) {
      const f=i/17, primary=Math.max(0,(i-8)/9);
      const start=.036+.42*f;
      const end=.045+.958*f;
      const chord=.344-.035*f-.262*primary**2.8;
      // The underside follows the same shafts, with a shallower camber.
      for (const face of high ? [1,-1] : [1]) sheet(high?6:3,high?16:6,side*4,f,(u,v)=>{
        v=1-(1-v)**1.45;
        const w=(u-.5)*(.098-.025*primary)*Math.sqrt(Math.max(0,1-v**24));
        return [start+(end-start)*v+w*(1-.76*primary),
          .088+(chord-.088)*v-w*.99*primary+.018*Math.sin(v*Math.PI),
          face*(.012+.009*Math.sin(v*Math.PI)+.004*Math.sin(Math.PI*u)-.005*u-.006*v)*(face>0?1:.38)*(1-v**8)];
      });
    }
    if(high) for(let row=0;row<2;row++) for(let i=0;i<17;i++) {
      const f=i/16;
      sheet(4,5,side*5,f,(u,v)=>{
        const w=(u-.5)*.085*Math.sqrt(1-v**5);
        return [.04+.46*f+(.27-.085*row)*f*v+w,.015+(.21-.074*row-.09*f*f)*v-w*f*.45,
          (.035+.006*row+.005*Math.sin(Math.PI*u)-.011*v)*Math.min(1,4*v)];
      });
    }
  }
  const tails=detail?12:4;
  for(let i=0;i<tails;i++) {
    const f=i/(tails-1)-.5;
    sheet(detail?4:1,high?12:detail?6:2,6,f,(u,v)=>[
      (wingsOnly ? -.155 : -.205)*(1-v)-(.513-.039*f*f+.002*Math.sin(i*5))*v,.008*Math.sin(Math.PI*v)-.01*Math.abs(f)+.003*u,
      f*(.076+.081*v)+(u-.5)*(detail?.039:.11)*Math.sqrt(1-.86*v**14)
    ]);
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(triangles)};
}
