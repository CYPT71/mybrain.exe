// Build from the repository root with:
// node theme/_includes/components/model-viewer/mi-bois.mjs > theme/assets/glsl/models/mi-bois.glb
//
// A half-lap joint (assemblage à mi-bois): two 40 × 40 × 300 mm beams crossing at their middle,
// each notched to half its depth. Units are metres, as glTF expects.
// Animations: "desassembler" lifts the top beam and turns it aside; "assembler" puts it back.

const half = 0.02; // half of the 40 mm section
const reach = 0.15; // half of the 300 mm length

// One box as 24 vertices (flat normals per face) and 36 indices.
function box([x0, y0, z0], [x1, y1, z1]) {
  const faces = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
  ];
  return faces.map(([normal, corners]) => ({ normal, corners }));
}

// Lower beam runs along X, notched on top; upper beam runs along Z, notched underneath.
const lower = [
  box([-reach, -half, -half], [-half, half, half]),
  box([half, -half, -half], [reach, half, half]),
  box([-half, -half, -half], [half, 0, half]),
];
const upper = [
  box([-half, -half, -reach], [half, half, -half]),
  box([-half, -half, half], [half, half, reach]),
  box([-half, 0, -half], [half, half, half]),
];

function mesh(boxes) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (const face of boxes.flat()) {
    const start = positions.length / 3;
    for (const corner of face.corners) { positions.push(...corner); normals.push(...face.normal); }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  return { positions, normals, indices };
}

// Smooth keyframes sampled every 0.1 s (glTF LINEAR between them).
const ease = (value) => { const t = Math.min(1, Math.max(0, value)); return t * t * (3 - 2 * t); };
const duration = 1.4;
const times = Array.from({ length: 15 }, (_, index) => index / 10);
const lift = (time) => 0.09 * ease(time / 0.8);
const turn = (time) => (20 * Math.PI / 180) * ease((time - 0.6) / 0.8);
const pose = (time) => ({
  translation: [0, lift(time), 0],
  rotation: [0, Math.sin(turn(time) / 2), 0, Math.cos(turn(time) / 2)],
});
const apart = times.map((time) => pose(time));
const together = times.map((time) => pose(duration - time));

// Binary buffer with 4-byte aligned views.
const chunks = [];
let byteLength = 0;
const bufferViews = [];
const accessors = [];
function addAccessor(values, { type, componentType, target, min, max }) {
  const array = componentType === 5123 ? new Uint16Array(values) : new Float32Array(values);
  const bytes = Buffer.from(array.buffer);
  const padding = (4 - (bytes.length % 4)) % 4;
  bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, ...(target ? { target } : {}) });
  chunks.push(bytes, Buffer.alloc(padding));
  byteLength += bytes.length + padding;
  const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
  accessors.push({ bufferView: bufferViews.length - 1, componentType, count: values.length / size, type, ...(min ? { min, max } : {}) });
  return accessors.length - 1;
}
function bounds(values) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  values.forEach((value, index) => { min[index % 3] = Math.min(min[index % 3], value); max[index % 3] = Math.max(max[index % 3], value); });
  return { min, max };
}
function primitive(geometry, material) {
  return {
    attributes: {
      POSITION: addAccessor(geometry.positions, { type: "VEC3", componentType: 5126, target: 34962, ...bounds(geometry.positions) }),
      NORMAL: addAccessor(geometry.normals, { type: "VEC3", componentType: 5126, target: 34962 }),
    },
    indices: addAccessor(geometry.indices, { type: "SCALAR", componentType: 5123, target: 34963 }),
    material,
  };
}
const meshes = [
  { name: "traverse-chene", primitives: [primitive(mesh(lower), 0)] },
  { name: "traverse-noyer", primitives: [primitive(mesh(upper), 1)] },
];
function animation(name, frames) {
  const input = addAccessor(times, { type: "SCALAR", componentType: 5126, min: [0], max: [duration] });
  const translation = addAccessor(frames.flatMap((frame) => frame.translation), { type: "VEC3", componentType: 5126 });
  const rotation = addAccessor(frames.flatMap((frame) => frame.rotation), { type: "VEC4", componentType: 5126 });
  return {
    name,
    samplers: [{ input, output: translation, interpolation: "LINEAR" }, { input, output: rotation, interpolation: "LINEAR" }],
    channels: [{ sampler: 0, target: { node: 1, path: "translation" } }, { sampler: 1, target: { node: 1, path: "rotation" } }],
  };
}
const animations = [animation("desassembler", apart), animation("assembler", together)];

// glTF colour factors are linear: convert the sRGB wood tones.
function linear(hex) {
  const channel = (offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return Math.round((value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * 1000) / 1000;
  };
  return [channel(1), channel(3), channel(5), 1];
}

const json = {
  asset: { version: "2.0", generator: "mybrain mi-bois.mjs" },
  scene: 0,
  scenes: [{ name: "mi-bois", nodes: [0, 1] }],
  nodes: [{ name: "traverse-basse", mesh: 0 }, { name: "traverse-haute", mesh: 1 }],
  meshes,
  materials: [
    { name: "chene", pbrMetallicRoughness: { baseColorFactor: linear("#c49a68"), metallicFactor: 0, roughnessFactor: 0.72 } },
    { name: "noyer", pbrMetallicRoughness: { baseColorFactor: linear("#5a3a26"), metallicFactor: 0, roughnessFactor: 0.62 } },
  ],
  animations,
  accessors,
  bufferViews,
  buffers: [{ byteLength }],
};

const binary = Buffer.concat(chunks);
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + text.length + 8 + binary.length, 8);
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(data.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, data]);
};
process.stdout.write(Buffer.concat([header, chunk(0x4e4f534a, text), chunk(0x004e4942, binary)]));
