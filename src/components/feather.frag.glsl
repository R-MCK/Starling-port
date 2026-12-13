#version 300 es
precision highp float;
in vec3 position;
in vec3 localPoint;
in vec2 uv;
flat in vec2 tract;
uniform vec3 sun;
uniform sampler2D specimen;
uniform sampler2D feathers;
uniform bool hasScan;
uniform bool backlit;
uniform bool wire;
uniform float opacity;
out vec4 color;

float hash(vec2 cell){
  vec3 p=fract(cell.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
// Each quadrant is a projection from AV581. Leave a gutter at the
// borders so minification doesn't pull in neighbouring feather tracts.
vec3 patchColor(vec2 tile, vec2 st) {
  return texture(feathers, .5*(tile+.04+.92*clamp(st,0.,1.)), -.45).rgb;
}

vec3 plumage(float part, float variation) {
  // Rest coordinates keep the shoulder markings continuous across the
  // overlapping rows. Individual shafts follow their own bent surfaces.
  float span=localPoint.x;
  float chord=localPoint.y;
  vec2 shoulder=vec2(1.22*span+.63*chord, .045+3.4*chord+.09*span);
  vec3 spots=patchColor(vec2(0,0),shoulder);
  if(part==3. || part==5.) {
    vec3 cover=patchColor(vec2(1,0),vec2(span*1.22, .13+chord*3.));
    return mix(spots,cover,.62*smoothstep(.35,.92,span+chord));
  }
  float along=.04+.12*variation+uv.y*(.91-.12*variation);
  if(part==6.) {
    float across=.32+.45*(tract.y+.5)+.21*(uv.x-.5);
    vec3 tail=patchColor(vec2(1,1),vec2(.40+.58*uv.y,across));
    vec3 rump=patchColor(vec2(0,0),vec2(uv.y,.5+tract.y*.7+.09*uv.x));
    return mix(rump,tail,smoothstep(.15,.61,uv.y));
  }
  float across=.07+.09*variation+.66*uv.x;
  vec3 flight=patchColor(vec2(0,1),vec2(along,across));
  vec3 cover=patchColor(vec2(1,0),vec2(.2*variation+.75*uv.y,.2+.56*uv.x));
  float outer=smoothstep(.33,.82,tract.y);
  vec3 vane=mix(cover,flight,.55+.45*outer);
  return mix(spots,vane,smoothstep(.03,.47,uv.y+.16*outer));
}

// Backlit plumage in flight retains a little colour in the shadows. Keep
// the sun-facing edges warm without letting specular spots turn white.
vec4 exposure(vec3 base, float rim) {
  if(backlit) base=vec3(.046,.037,.038)+min(base,vec3(.58))*
    vec3(.84,.77,.71)+vec3(.16,.084,.035)*rim;
  return vec4(base*opacity,opacity);
}

void main(){
  if(wire){ color=vec4(.99,.82,.62,1.); return; }
  vec3 n=normalize(cross(dFdx(position),dFdy(position)));
  if(n.z<0.) n=-n;
  float part=abs(tract.x);
  float face=clamp(n.z,0.,1.);
  float diffuse=max(dot(n,sun),0.);
  float rim=pow(1.-face,2.)*max(0.,dot(n.xy,normalize(sun.xy)));
  vec3 gold=vec3(1.,.62,.31);
  vec3 halfLight=normalize(sun+vec3(0.,0.,1.));
  float highlight=max(0.,dot(n,halfLight));
  vec3 base=vec3(.056,.055,.078);
  // Use anatomical coordinates so the colour patches stay on the bird as it rolls.
  float throat=smoothstep(.105,.214,localPoint.x)*(1.-smoothstep(.231,.27,localPoint.x));
  float angleShift=dot(n,sun)*.5+.5;
  vec3 mantle=mix(vec3(.013,.084,.105),vec3(.034,.215,.163),angleShift);
  vec3 violet=mix(vec3(.105,.046,.156),vec3(.255,.094,.203),angleShift);
  vec3 sheen=mix(mantle,violet,throat);
  float gloss=.1+.78*pow(highlight,3.)+.21*(1.-face);
  vec3 ivory=vec3(.88,.77,.57)*(.57+.26*face+.17*diffuse);
  if(part==8.){
    vec3 scan=texture(specimen,uv,-.65).rgb;
    float bill=smoothstep(.335,.39,localPoint.x);
    scan*=mix(vec3(.86,.93,.94),vec3(1.38,1.08,.53),bill);
    base=scan*(.79+.19*face-.10*n.y);
    base+=gold*(.30*rim+.24*diffuse+.08*pow(highlight,14.));
    base+=sheen*gloss*.32*(1.-smoothstep(.28,.34,localPoint.x));
  }else if(part==0.){
    // Staggered contour feathers, finer across the crown.
    vec2 grid=uv*vec2(46.,34.);
    grid.x+=hash(vec2(floor(grid.y),1.));
    float rnd=hash(floor(grid));
    vec2 local=fract(grid)-.5+vec2(.14,.19)*sin(rnd*84.);
    float scallop=local.y-.9*local.x*local.x;
    float visible=1.-smoothstep(.35,1.5,fwidth(grid.y));
    float barb=.5+.5*cos(local.x*17.+abs(local.y)*6.);
    float spots=(1.-smoothstep(.055,.17,length(vec2(local.x,scallop+.26))))*
      smoothstep(.35,.86,rnd)*(1.-smoothstep(.72,.85,uv.y));
    base+=sheen*(.25+gloss)+vec3(.025,.025,.034)*(1.-n.y);
    base+=visible*(vec3(.034)*(barb+rnd-1.)+ivory*spots);
    base+=gold*(rim*.82+.36*diffuse+.17*pow(highlight,19.));
  }else if(part==7.){
    float rachis=abs(uv.x-.5);
    float grooves=sin(uv.y*27.-rachis*15.);
    float tip=smoothstep(.57,.87,uv.y-.84*rachis);
    float speck=tip*smoothstep(.26,.78,tract.y)*(1.-.69*throat);
    base+=sheen*(.34+gloss)*(.72+.42*tract.y);
    base+=vec3(.023,.022,.029)*(1.-n.y)+.014*grooves+.024*(uv.y-.5);
    base+=gold*(.54*rim+.27*diffuse+.13*pow(highlight,12.));
    base+=ivory*speck*.85;
  }else if(part==1.){
    float side=cos(uv.x*6.283);
    float seam=smoothstep(.018,.15,abs(side-.13));
    vec3 horn=mix(vec3(.29,.28,.255),vec3(.89,.565,.105),smoothstep(.08,.52,uv.y));
    base=horn*(.67-.12*side+.23*diffuse+.19*rim)*(.39+.61*seam);
    base+=gold*.19*pow(highlight,9.);
  }else if(part==2.){
    base=vec3(.019,.014,.018)+vec3(.21,.134,.072)*smoothstep(.20,.54,1.-face)
      +vec3(.98,.88,.71)*pow(max(0.,dot(n,normalize(vec3(.43,-.52,1.)))),18.);
  }else{
    float vane=abs(uv.x-.46);
    float shaft=1.-smoothstep(.012,.052,vane);
    float edge=smoothstep(.36,.5,vane);
    if(hasScan) {
      float variation=hash(tract);
      vec3 scan=plumage(part,variation)*vec3(.86,.93,.94);
      float exposed=part==3. ? 0. : smoothstep(.15,.95,uv.y);
      float light=.79+.19*face-.10*n.y;
      base=scan*light*(.91+.14*variation);
      base+=mantle*gloss*(part==5. ? .32 : .13);
      base+=gold*(.30*rim+.24*diffuse+.08*pow(highlight,14.));
      base+=gold*exposed*(.024*shaft+edge*(.064+.19*diffuse+.12*rim));
      color=exposure(base,rim);
      return;
    }
    float filaments=.5+.5*sin(uv.y*180.-vane*20.);
    float grain=1.-smoothstep(.006,.03,fwidth(uv.y));
    float variation=hash(vec2(tract.y,part));
    float transmission=smoothstep(.55,1.,uv.y)*(.27+.73*edge);
    base+=vec3(.037,.031,.032)*variation+sheen*(part==5.?.7:.27)*(.35+gloss);
    base+=vec3(.042,.038,.046)*(.5-.5*n.y);
    if(part!=3.) {
      // Buff fringes on the flight feathers and pale-tipped shoulder coverts.
      float fringe=smoothstep(.396,.50,vane)*smoothstep(.27,.74,uv.y);
      base+=vec3(.41,.29,.16)*fringe*(.5+.5*variation);
      if(part==5.) {
        base+=mantle*(.37+.72*gloss);
        base+=ivory*smoothstep(.65,.89,uv.y-.57*vane)*(.22+.64*variation);
      }
      base+=vec3(.046,.039,.031)*(shaft+edge*.8+grain*filaments*.46);
      base+=gold*transmission*(.20+.53*diffuse+.29*rim+.16*face);
    }
    base+=vec3(.032,.038,.052)*(1.-.52*n.y);
    base+=gold*(.33*diffuse+.27*rim+.34*pow(highlight,10.));
  }
  color=exposure(base,rim);
}
