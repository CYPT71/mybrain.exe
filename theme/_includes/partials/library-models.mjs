// Build from the repository root with:
// node theme/_includes/partials/library-models.mjs theme/assets/glsl/library
//
// Three unit models for the library shelf (library/library-shelf-webgl.js), in the engine's GLB profile
// (one mesh, one primitive, positions + normals + uint16 indices, no node transform):
// - bookcase.glb: the inside of the niche, x 0..1, y 0..1 (floor to top), z -1..0 (back to front);
//   back wall, floor, ceiling and both sides face inward. The shelf scales it to its own size.
// - book.glb: one volume, x -0.5..0.5, y 0..1 (foot to head), z -1..0 (fore-edge to spine);
//   two boards, the spine and the page block, set 2 % lower than the covers at head and foot, as on
//   a bound book (the shelf's eye is high enough to see into that step). The shader tells pages from leather
//   by position: |x| < 0.43 behind the spine (z < -0.04) is paper, safely off the boards' inner faces.
// - bookend.glb: x -0.5..0.5, y 0..1, a base plate and an upright plate (right), drawn after the last book.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const sub = (a, b) => a.map((value, index) => value - b[index]);
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);

// A quad whose triangles are wound counter-clockwise when seen from the side its normal points to.
function quad(normal, corners) {
  const facing = dot(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])), normal);
  return { normal, corners: facing >= 0 ? corners : [...corners].reverse() };
}

function box([x0, y0, z0], [x1, y1, z1], skip = []) {
  return [
    ["+x", [1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    ["-x", [-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]],
    ["+y", [0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    ["-y", [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    ["+z", [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    ["-z", [0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]],
  ].filter(([name]) => !skip.includes(name)).map(([, normal, corners]) => quad(normal, corners));
}

function glb(quads) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (const { normal, corners } of quads) {
    const base = positions.length / 3;
    for (const corner of corners) { positions.push(...corner); normals.push(...normal); }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const position = new Float32Array(positions);
  const normal = new Float32Array(normals);
  const index = new Uint16Array(indices);
  const indexBytes = Math.ceil(index.byteLength / 4) * 4;
  const binary = Buffer.alloc(position.byteLength + normal.byteLength + indexBytes);
  Buffer.from(position.buffer).copy(binary, 0);
  Buffer.from(normal.buffer).copy(binary, position.byteLength);
  Buffer.from(index.buffer).copy(binary, position.byteLength + normal.byteLength);
  const bounds = (axis) => {
    const values = positions.filter((_, i) => i % 3 === axis);
    return [Math.min(...values), Math.max(...values)];
  };
  const json = {
    asset: { version: "2.0", generator: "mybrain library-models.mjs" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, mode: 4 }] }],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: position.byteLength, target: 34962 },
      { buffer: 0, byteOffset: position.byteLength, byteLength: normal.byteLength, target: 34962 },
      { buffer: 0, byteOffset: position.byteLength + normal.byteLength, byteLength: index.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: position.length / 3, type: "VEC3", min: [0, 1, 2].map((a) => bounds(a)[0]), max: [0, 1, 2].map((a) => bounds(a)[1]) },
      { bufferView: 1, componentType: 5126, count: normal.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: index.length, type: "SCALAR" },
    ],
  };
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
  return Buffer.concat([header, chunk(0x4e4f534a, text), chunk(0x004e4942, binary)]);
}

// The niche, seen from inside: every face points toward the open front.
const bookcase = [
  quad([0, 0, 1], [[0, 0, -1], [1, 0, -1], [1, 1, -1], [0, 1, -1]]), // back wall
  quad([0, 1, 0], [[0, 0, -1], [1, 0, -1], [1, 0, 0], [0, 0, 0]]), // floor
  quad([0, -1, 0], [[0, 1, -1], [1, 1, -1], [1, 1, 0], [0, 1, 0]]), // ceiling
  quad([1, 0, 0], [[0, 0, -1], [0, 1, -1], [0, 1, 0], [0, 0, 0]]), // left side
  quad([-1, 0, 0], [[1, 0, -1], [1, 1, -1], [1, 1, 0], [1, 0, 0]]), // right side
];

// Boards 6 % of the width each, a 3.5 % spine, pages 2 % below the covers at head and foot.
const board = 0.063;
const spine = 0.035;
const square = 0.02;
const book = [
  ...box([-0.5, 0, -1], [-0.5 + board, 1, -spine]),
  ...box([0.5 - board, 0, -1], [0.5, 1, -spine]),
  ...box([-0.5, 0, -spine], [0.5, 1, 0]),
  ...box([-0.5 + board, square, -0.985], [0.5 - board, 1 - square, -spine], ["+x", "-x", "+z"]),
];

// Bookend: a base plate that slides toward the last book and an upright plate on the outer side,
// so the upright stays in view beside the book's own side face. x -0.5..0.5 like a book.
const bookend = [
  ...box([-0.5, 0, -0.92], [0.24, 0.07, -0.08]),
  ...box([0.24, 0, -0.92], [0.5, 1, -0.08]),
];

const directory = process.argv[2] || "theme/assets/glsl/library";
mkdirSync(directory, { recursive: true });
writeFileSync(path.join(directory, "bookcase.glb"), glb(bookcase));
writeFileSync(path.join(directory, "book.glb"), glb(book));
writeFileSync(path.join(directory, "bookend.glb"), glb(bookend));
console.log(`bookcase.glb ${bookcase.length} faces, book.glb ${book.length} faces, bookend.glb ${bookend.length} faces → ${directory}`);
