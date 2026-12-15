import { readGlbDocument, bakedPrimitive } from '../gltf/document.js';
import { createAccessorReader, validateTriangleGeometry } from '../gltf/accessors.js';
// One baked triangle mesh with float positions/normals and uint16 indices.
export function parseGlbMesh(buffer) {
  const document = readGlbDocument(buffer), primitive = bakedPrimitive(document.json);
  const read = createAccessorReader(document);
  const vertices = read(primitive.attributes.POSITION, 'VEC3', 5126, Float32Array, 3);
  const normals = read(primitive.attributes.NORMAL, 'VEC3', 5126, Float32Array, 3);
  const indices = read(primitive.indices, 'SCALAR', 5123, Uint16Array, 1);
  validateTriangleGeometry(vertices, normals, indices);
  const color = document.json.materials?.[primitive.material]?.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
  return { vertices, normals, indices, color: color.slice(0, 3) };
}
