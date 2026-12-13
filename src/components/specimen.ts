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

let pending: ReturnType<typeof fetchSpecimen> | undefined;
export function loadSpecimen() {
  return pending ??= fetchSpecimen().catch(error => {
    pending = undefined;
    throw error;
  });
}

async function fetchSpecimen() {
  const image = new Image();
  const feathers = new Image();
  feathers.src = "/av581-feathers.webp";
  image.src = "/av581.webp";
  const [mesh, compact] = await Promise.all([
    fetch("/av581.bin").then(response => {
      if (!response.ok) throw Error("Missing AV581 mesh");
      return response.arrayBuffer();
    }),
    // A missing optional index buffer must never disable the full scan.
    fetch("/av581-flight.bin").then(async response =>
      response.ok ? new Uint16Array(await response.arrayBuffer()) : undefined
    ).catch(() => undefined),
    image.decode(),
    feathers.decode(),
  ]);
  const body = decodeSpecimen(mesh);
  const flight = compact?.length && compact.length % 3 === 0 &&
    compact.every(i => i < body.vertices.length / 7) ? compact : body.indices;
  return { image, feathers, flight, ...body };
}
