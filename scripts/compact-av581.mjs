// Run with meshoptimizer 1.1.1 after prepare-av581.py. Reuse original
// vertex positions and UVs so both levels sample the same atlas.
import { MeshoptSimplifier } from "meshoptimizer";
import { readFileSync, writeFileSync } from "node:fs";
await MeshoptSimplifier.ready;
const data = readFileSync("public/av581.bin");
const count = data.readUInt32LE();
const packed = new Uint16Array(data.buffer, data.byteOffset+4, count*5);
const indices = new Uint16Array(data.buffer, data.byteOffset+4+packed.byteLength);
const vertices = Float32Array.from(packed, n => n/65535);
const [lod, error] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(indices), vertices, 5, vertices.filter((_, i) => i%5 >= 3), 2,
  [.08, .08], null, 5400, .035, ["Permissive"]
);
console.log(lod.length, error);
writeFileSync("public/av581-flight.bin", new Uint16Array(lod));
