// Orthographic texture bake from the original AV581 triangles (xyzuv).
// Each patch maps two cross-sections of the folded plumage onto a square.
// Landmarks use the specimen frame in prepare-av581.py at 1100 pixels/unit.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const input = readFileSync(0);
const bytes = input.readUInt32LE(0);
const triangles = new Float32Array(input.buffer, input.byteOffset + 4, bytes / 4);
const size = 8192;
const source = execFileSync("ffmpeg", [
  "-loglevel","error","-i","pipe:0","-pix_fmt","rgb24","-f","rawvideo","-"
], { input: input.subarray(bytes + 4), maxBuffer: size * size * 4 });
if (source.length !== size * size * 3) throw Error("Expected the 8K AV581 texture");

const tile = 512, width = tile * 2;
const atlas = Buffer.alloc(width * width * 3);

function bake(index, x0, top0, bottom0, x1, top1, bottom1, dorsal = false) {
  const depth = new Float32Array(tile * tile).fill(-Infinity);
  const offset = (index % 2) * tile + Math.floor(index / 2) * tile * width;
  function project(j) {
    const x = (triangles[j]*1100 + 693 - x0)/(x1-x0);
    const y = triangles[j+(dorsal ? 2 : 1)]*1100 + 230;
    const top = top0 + (top1-top0)*x;
    const height = bottom0 + (bottom1-bottom0)*x - top;
    return [x*tile, (y-top)*tile/Math.max(1,height),
      dorsal ? -triangles[j+1] : triangles[j+2], triangles[j+3], triangles[j+4]];
  }
  for (let j=0; j<triangles.length; j+=15) {
    const a=project(j), b=project(j+5), c=project(j+10);
    const dx=b[0]-a[0], dy=b[1]-a[1], ex=c[0]-a[0], ey=c[1]-a[1];
    const det=dx*ey-dy*ex;
    if (!det) continue;
    const min = i => Math.max(0,Math.ceil(Math.min(a[i],b[i],c[i])));
    const max = i => Math.min(tile-1,Math.max(a[i],b[i],c[i]));
    const left=min(0), right=max(0), bottom=max(1);
    if (right<left) continue;
    for (let y=min(1); y<=bottom; y++) for (let x=left; x<=right; x++) {
      const l=((x-a[0])*ey-(y-a[1])*ex)/det, m=((y-a[1])*dx-(x-a[0])*dy)/det;
      if (l<0 || m<0 || l+m>1) continue;
      const at=i=>a[i]*(1-l-m)+b[i]*l+c[i]*m;
      if (at(2)<depth[y*tile+x]) continue;
      depth[y*tile+x]=at(2);
      const src=(Math.floor(at(4)*size)*size+Math.floor(at(3)*size))*3;
      atlas.set(source.subarray(src,src+3),(offset+y*width+x)*3);
    }
  }
  if (depth.includes(-Infinity)) throw Error("Uncovered feather patch " + index);
}

// Spotted shoulders, overlapping coverts, long flight feathers, dorsal tail.
bake(0, 768,110,255, 512,104,193);
bake(1, 495,146,218, 300,163,185);
bake(2, 516,243,274, 286,188,225);
bake(3, 436,185,268, 144,177,245,true);

execFileSync("cwebp", ["-quiet","-q","91","-o","public/av581-feathers.webp","--","-"],
  { input: Buffer.concat([Buffer.from(`P6\n${width} ${width}\n255\n`), atlas]) });
