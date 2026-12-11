// Runtime profile: one baked triangle mesh, FLOAT positions/normals, UNSIGNED_SHORT
// indices and a constant PBR base color. Unsupported assets keep the CSS fallback.
// Container/accessor layout: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
export function parseGlbMesh(buffer) {
  const header = new DataView(buffer);
  if (buffer.byteLength < 28 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== buffer.byteLength) throw new Error('Invalid GLB header');
  let json, binary;
  for (let offset = 12; offset < buffer.byteLength;) {
    if (offset + 8 > buffer.byteLength) throw new Error('Invalid GLB chunk');
    const length = header.getUint32(offset, true);
    const type = header.getUint32(offset + 4, true);
    offset += 8;
    if (length % 4 || offset + length > buffer.byteLength) throw new Error('Truncated GLB chunk');
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)));
    if (type === 0x004e4942) binary = buffer.slice(offset, offset + length);
    offset += length;
  }
  if (json?.asset?.version !== '2.0' || !binary || json.extensionsRequired?.length || json.buffers?.length !== 1 || json.buffers[0].uri) throw new Error('Unsupported GLB asset');
  const primitive = json.meshes?.[0]?.primitives?.[0];
  if (json.meshes.length !== 1 || json.meshes[0].primitives.length !== 1 || (primitive.mode ?? 4) !== 4) throw new Error('Expected one triangle primitive');
  const nodes = json.nodes || [];
  if (nodes.length !== 1 || nodes[0].mesh !== 0 || ['matrix', 'translation', 'rotation', 'scale', 'skin'].some(key => key in nodes[0])) throw new Error('Bake object transforms before export');
  function accessor(index, type, componentType, ArrayType, components) {
    const entry = json.accessors?.[index];
    const view = json.bufferViews?.[entry?.bufferView];
    if (!entry || !view || entry.type !== type || entry.componentType !== componentType || entry.sparse || entry.normalized || view.buffer !== 0 || !Number.isInteger(entry.count) || entry.count < 1) throw new Error('Unsupported GLB accessor');
    const packed = components * ArrayType.BYTES_PER_ELEMENT;
    const stride = view.byteStride || packed;
    const start = (view.byteOffset || 0) + (entry.byteOffset || 0);
    const end = start + (entry.count - 1) * stride + packed;
    if (stride < packed || start % ArrayType.BYTES_PER_ELEMENT || stride % ArrayType.BYTES_PER_ELEMENT || end > binary.byteLength || end > (view.byteOffset || 0) + view.byteLength) throw new Error('Invalid GLB buffer range');
    const data = new ArrayType(entry.count * components);
    for (let i = 0; i < entry.count; i++) data.set(new ArrayType(binary, start + i * stride, components), i * components);
    return data;
  }
  const vertices = accessor(primitive.attributes.POSITION, 'VEC3', 5126, Float32Array, 3);
  const normals = accessor(primitive.attributes.NORMAL, 'VEC3', 5126, Float32Array, 3);
  const indices = accessor(primitive.indices, 'SCALAR', 5123, Uint16Array, 1);
  if (vertices.length !== normals.length || indices.length % 3 || indices.some(index => index >= vertices.length / 3) || !vertices.every(Number.isFinite) || !normals.every(Number.isFinite)) throw new Error('Invalid GLB geometry');
  const color = json.materials?.[primitive.material]?.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
  return { vertices, normals, indices, color: color.slice(0, 3) };
}

let request;
export function loadPaperBallMesh() {
  request ??= fetch(new URL('../glsl/paper/paper-ball.glb', import.meta.url), { signal: AbortSignal.timeout(8000) })
    .then(response => { if (!response.ok) throw new Error('Paper model unavailable'); return response.arrayBuffer(); })
    .then(parseGlbMesh).catch(error => { request = undefined; throw error; });
  return request;
}
