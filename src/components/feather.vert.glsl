#version 300 es
precision highp float;
layout(location=0) in vec3 rest;
layout(location=1) in vec4 material;
uniform vec4 placement; // image x,y, projected body length, camera depth
uniform vec3 screen;    // viewport and focal length
uniform vec4 stroke;    // arm, outer, elbow, hand
uniform vec4 flex;      // twist, tail, effort, heave
uniform mat3 basis;
uniform mat3 headBasis;
uniform float bank;
uniform vec3 steering; // tail spread, counter-roll and lateral deflection
uniform float shaftLoad;
uniform vec4 leftWing, rightWing; // shoulder, wrist, primary tangent and twist
out vec3 position;
out vec3 localPoint;
out vec2 uv;
flat out vec2 tract;

void main(){
  localPoint=rest;
  uv=material.xy;
  tract=material.zw;
  float part=abs(tract.x);
  vec3 p=rest;
  if(part>=3. && part<=5.){
    float s=rest.x;
    // Ease the section tangent through the wrist without changing total span.
    float bend=clamp((s-.34)/.20,0.,1.);
    float outerSpan=.10*bend*bend+max(s-.54,0.);
    float arm=(s-outerSpan)/.44, hand=outerSpan/.56;
    float side=sign(tract.x);
    float turn=clamp(bank*side,-1.,1.);
    float load=abs(turn);
    vec4 wing=side<0. ? leftWing : rightWing;
    float inner=(.39-.13*stroke.z)*arm;
    float outer=(.51-.18*stroke.w)*hand*(1.+.075*min(0.,turn));
    float twist=wing.w*(.54*arm+.46*hand*hand);
    float sweep=.13-.078*sin(arm*3.14159)-.21*stroke.z*arm
      -(.24+.17*stroke.w-.048*turn)*hand*(.6+.4*hand);

    // Match wingSurface: the two arcs share one wrist tangent. Twist
    // rotates the chord around the local span, not the body axis.
    float a=.5*arm*(wing.y-wing.x), b=.5*hand*(wing.z-wing.y);
    float angle=wing.x+2.*(a+b);
    float fore=inner*(1.-a*a/6.), reach=outer*(1.-b*b/6.);
    float span=fore*cos(wing.x+a)+reach*cos(wing.y+b);
    float lift=fore*sin(wing.x+a)+reach*sin(wing.y+b);
    float camber=rest.z+.024*sin(3.14159*s);
    if(part==4.){
      // Each primary pivots at its own attachment. Only the free ends
      // fan apart, leaving a continuous surface under the coverts.
      float primary=smoothstep(.48,1.,tract.y);
      float freeEnd=1.-pow(1.-uv.y,1.45);
      float tip=freeEnd*freeEnd*primary;
      float fan=tip*(.045+.88*load)*(1.+.19*turn)*(1.-.43*stroke.w);
      float rank=tract.y*17.-14.;
      float across=(uv.x-.5)*sqrt(max(0.,1.-pow(freeEnd,24.)));
      float spread=.017*rank*fan;
      sweep+=spread-.016*tip*abs(shaftLoad);
      span+=.007*rank*fan;
      // Twist the vane about its shaft and let the lighter tips trail
      // the wing through reversal. Loaded and unloaded wings differ.
      float roll=fan*(.56+.17*stroke.w);
      sweep-=across*.073*(1.-cos(roll));
      camber+=across*.073*sin(roll);
      float bendTip=tip*(.032*shaftLoad+.014*turn+.003*rank*load);
      lift+=bendTip*cos(angle);
      span-=bendTip*sin(angle);
    }
    float offset=rest.y*sin(twist)-camber;
    p=vec3(sweep-rest.y*cos(twist),-.024-lift+offset*cos(angle),
           side*(.047+span+offset*sin(angle)));
  }else if(part==6.){
    // Rotate individual shafts at the rump. Preserve vane width when
    // spreading so the feathers overlap in cruise and separate at the tips.
    float rank=2.*tract.y;
    float edge=abs(rank);
    float freeEnd=max(0.,-rest.x-.205);
    float reach=freeEnd/.308;
    float vane=rest.z-tract.y*(.076+.081*uv.y);
    float fan=rank*(.045+.45*steering.x);
    float twist=steering.y*reach*(.68+.32*reach);
    float span=freeEnd*sin(fan)+vane;
    float cup=.022*rank*rank*steering.x*reach;
    float flexion=flex.y*(.52+.18*edge)+.011-.04*steering.x;
    p.x+=freeEnd*(1.-cos(fan))+vane*sin(fan);
    p.z=.038*rank+span*cos(twist)+steering.z*reach*reach;
    p.y+=reach*flexion-span*sin(twist)+cup
      +vane*rank*steering.x*reach*.38+.01*shaftLoad*edge*reach*reach;
  }
  position=basis*p;
  if(part<3. || part>=7.){
    // Blend through the nape only. The skull, eyes and bill turn together.
    float neck=smoothstep(.115,.232,rest.x);
    vec3 pivot=vec3(.217,-.047,0.);
    vec3 skull=basis*pivot+headBasis*(rest-pivot);
    skull.y-=.74*flex.w;
    position=mix(position,skull,neck);
  }
  float w=1.-position.z*placement.z/screen.z;
  vec2 center=placement.xy/screen.xy*2.-1.;
  vec2 ndc=center*w+2.*placement.z*(position.xy+vec2(0.,flex.w))/screen.xy;
  float depth=placement.w*w;
  gl_Position=vec4(ndc.x,-ndc.y,w*(1.-3./depth),w);
}
