import { forward } from "./gaze";
import { loadSpecimen } from "./specimen";
import { createLens } from "./lens";
import blur from "./lens.frag.glsl?raw";
import { plumage } from "./plumage";
import { birdFrame, flightPose, headFrame, tailPose, wingAngles } from "./starling";
import vertex from "./feather.vert.glsl?raw";
import fragment from "./feather.frag.glsl?raw";

function createRenderer(study=false) {
  const canvas=document.createElement("canvas");
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true});
  if (!gl) return null;
  function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const program=gl.createProgram()!;
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader=gl.createShader(type)!;
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? "Shader error");
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? "Link error");
    return program;
  }
  const program=link(gl,vertex,fragment);
  const lens=createLens(gl,link(gl,`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`,blur));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  function uniform(name:string) { return gl!.getUniformLocation(program,name); }
  const placement=uniform("placement"),screen=uniform("screen"),sun=uniform("sun");
  const stroke=uniform("stroke"),flex=uniform("flex"),basis=uniform("basis"),opacity=uniform("opacity");
  const headBasis=uniform("headBasis");
  const steering=uniform("steering");
  const roll=uniform("bank"), load=uniform("shaftLoad");
  const left=uniform("leftWing"), right=uniform("rightWing");
  function upload(gl: WebGL2RenderingContext, {vertices,indices}: ReturnType<typeof plumage>, withLines=false) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
    const triangles=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const lines = withLines ? gl.createBuffer() : null;
    if (lines) {
      const edges = new Uint16Array(indices.length*2);
      for (let i=0;i<indices.length;i+=3) {
        const a=indices[i], b=indices[i+1], c=indices[i+2];
        edges.set([a,b,b,c,c,a],i*2);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,lines);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
    }
    return {vao,count:indices.length,lines,triangles};
  }
  function renderMesh(mesh:ReturnType<typeof upload>) {
    gl!.bindVertexArray(mesh.vao);
    if (mesh.lines) gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER,wireframe ? mesh.lines : mesh.triangles);
    gl!.drawElements(wireframe ? gl!.LINES : gl!.TRIANGLES,mesh.count*(wireframe ? 2 : 1),gl!.UNSIGNED_SHORT,0);
  }
  const meshes = [0,1,2].map(level => upload(gl, plumage(level)));
  let body: ReturnType<typeof upload> | undefined;
  let wings: ReturnType<typeof upload> | undefined;
  let flightBody: typeof body;
  let flightWings: typeof wings;
  // The lens owns texture unit 0. Keep the specimen atlas on a separate unit.
  gl.uniform1i(uniform("specimen"), 1);
  gl.uniform1i(uniform("feathers"), 2);
  const wire = uniform("wire");
  let wireframe=false;
  let firstPerson=false;
  const backlit = uniform("backlit");
  const hasScan = uniform("hasScan");
  let loading = true;
  const ready = loadSpecimen().then(scan => {
    if (gl.isContextLost()) return;
    for (const [unit, image] of [scan.image, scan.feathers].entries()) {
      gl.activeTexture(gl.TEXTURE1 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(hasScan, 1);
    body = upload(gl, scan);
    wings = upload(gl, plumage(2, true));
    flightBody = upload(gl, {vertices: scan.vertices, indices: scan.flight}, study);
    flightWings = upload(gl, plumage(1, true), study);
    return true;
  }).catch(error => console.warn("Using procedural plumage", error))
    .finally(() => { loading = false; });
  return {
    canvas, ready, loading: () => loading,
    soften(width:number,height:number,radius:number,behind:boolean,draw:()=>void) {
      // Reuse one buffer size for both depth ranges.
      const scale=Math.min(.68, 900/Math.max(width,height));
      lens.begin(Math.ceil(width*scale), Math.ceil(height*scale));
      draw();
      lens.composite(radius,width,height,behind);
      gl.useProgram(program);
    },
    lost: () => gl.isContextLost(),
    begin(width:number,height:number,focal:number,eyes=false,quality=1,showMesh=false) {
      wireframe=showMesh;
      gl.uniform1i(wire,showMesh ? 1 : 0);
      firstPerson=eyes;
      gl.uniform1i(backlit,eyes ? 1 : 0);
      // Change the render target in steps, never on every animation frame.
      const pixels=quality<.72 ? 880 : quality<.92 ? 1160 : 1600;
      const scale=study ? 1 : eyes ? Math.min(1.5,pixels/Math.max(width,height)) : Math.min(2,Math.max(1,1800/Math.max(width,height)));
      const w=Math.round(width*scale),h=Math.round(height*scale);
      if(canvas.width!==w || canvas.height!==h) {
        canvas.width=w;
        canvas.height=h;
      }
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(screen,width,height,focal);
    },
    draw(x:number,y:number,length:number,depth:number,vx:number,vy:number,vz:number,
         cycles:number,bank:number,alpha:number,seed:number,width:number,height:number,tailBank=bank,look=forward,nearest=false) {
      const effort=Math.min(1,Math.abs(bank)*1.5+Math.max(0,-vy/140));
      const p=flightPose(cycles,effort,seed);
      const frame=birdFrame(vx,vy,vz,bank,p.pitch,0);
      const a=frame(1,0,0),b=frame(0,1,0),c=frame(0,0,1);
      const head=headFrame(vx,vy,vz,look);
      const h=head(1,0,0),i=head(0,1,0),j=head(0,0,1);
      gl.uniformMatrix3fv(headBasis,false,[h.x,h.y,h.z,i.x,i.y,i.z,j.x,j.y,j.z]);
      const tail=tailPose(tailBank);
      gl.uniform3f(steering,tail.spread,tail.twist,tail.steer);
      gl.uniform1f(roll,bank);
      gl.uniform1f(load,p.shaftLoad);
      const l=wingAngles(p,bank,-1), r=wingAngles(p,bank,1);
      gl.uniform4f(left,l.shoulder,l.wrist,l.tip,l.twist);
      gl.uniform4f(right,r.shoulder,r.wrist,r.tip,r.twist);
      gl.uniformMatrix3fv(basis,false,[a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z]);
      gl.uniform4f(placement,x,y,length,depth);
      gl.uniform4f(stroke,p.arm,p.outer,p.elbow,p.hand);
      gl.uniform4f(flex,p.twist,p.tail,effort,p.heave);
      gl.uniform1f(opacity,alpha);
      const dx=(width*.73-x)/height,dy=(height*.72-y)/height;
      const norm=Math.hypot(dx,dy,.72);
      gl.uniform3f(sun,dx/norm,dy/norm,-.72/norm);
      // First-person candidates have already passed the screen-size test.
      // Change tessellation under load, never the source of the plumage.
      const close = firstPerson || length > 85;
      const compact = wireframe || (firstPerson && !nearest && length < 210);
      const scan = compact ? flightBody : body;
      const feathers = compact ? flightWings : wings;
      const mesh = close && feathers ? feathers : meshes[close && depth>6 ? 2 : length>36 ? 1 : 0];
      if (close && scan) renderMesh(scan);
      renderMesh(mesh);
    }
  };
}

// A separate target keeps the paused first-person frame intact behind the dialog.
function rendererFor(study:boolean) {
  let renderer: ReturnType<typeof createRenderer> | undefined;
  return () => {
    if(renderer===undefined) {
      try {
        renderer=createRenderer(study);
        renderer?.canvas.addEventListener("webglcontextlost",e=>e.preventDefault());
        renderer?.canvas.addEventListener("webglcontextrestored",()=>{renderer=undefined;});
      } catch(error) {
        console.warn("Using the canvas starling fallback",error);
        renderer=null;
      }
    }
    return renderer?.lost() ? null : renderer;
  };
}
export const closeUpRenderer = rendererFor(false);
export const studyRenderer = rendererFor(true);
