// AV581, The Watt Institution, CC BY 4.0. See /av581.txt and scripts/prepare-av581.py.
export function decodeSpecimen(buffer: ArrayBuffer) {
  const count = new DataView(buffer).getUint32(0, true);
  const packed = new Uint16Array(buffer, 4, count * 5);
  const indices = new Uint16Array(buffer, 4 + packed.byteLength);
  if (!count || count > 65535 || !indices.length || indices.length % 3 ||
      indices.some(index => index >= count)) throw Error("Invalid AV581 mesh");
  const vertices = new Float32Array(count * 7);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 5; j++) {
      vertices[i * 7 + j] = packed[i * 5 + j] / 65535 - (j < 3 ? .5 : 0);
    }
    vertices[i * 7 + 5] = 8;
  }
  return { vertices, indices };
}

export async function loadSpecimen() {
  const image = new Image();
  const feathers = new Image();
  feathers.src = "/av581-feathers.webp";
  image.src = "/av581.webp";
  const [mesh] = await Promise.all([
    fetch("/av581.bin").then(response => {
      if (!response.ok) throw Error("Missing AV581 mesh");
      return response.arrayBuffer();
    }),
    image.decode(),
    feathers.decode(),
  ]);
  return { image, feathers, ...decodeSpecimen(mesh) };
}
