const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

export function requireGltf(condition, message) {
  if (!condition) throw new Error(message);
}

export function readGlbDocument(buffer) {
  requireGltf(buffer.byteLength >= 28, "Truncated GLB header");
  const view = new DataView(buffer);
  requireGltf(view.getUint32(0, true) === 0x46546c67, "Invalid GLB magic");
  requireGltf(view.getUint32(4, true) === 2, "Unsupported GLB version");
  requireGltf(view.getUint32(8, true) === buffer.byteLength, "Invalid GLB length");

  let json, binary;
  for (let offset = 12; offset < buffer.byteLength;) {
    requireGltf(offset + 8 <= buffer.byteLength, "Invalid GLB chunk");
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    requireGltf(length % 4 === 0 && offset + length <= buffer.byteLength, "Invalid GLB chunk range");
    if (type === JSON_CHUNK) {
      requireGltf(!json, "Duplicate GLB JSON chunk");
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)));
    }
    if (type === BIN_CHUNK) {
      requireGltf(!binary, "Duplicate GLB binary chunk");
      binary = buffer.slice(offset, offset + length);
    }
    offset += length;
  }

  requireGltf(json?.asset?.version === "2.0" && binary, "Unsupported GLB asset");
  requireGltf(!json.extensionsRequired?.length, "Unsupported required GLB extension");
  requireGltf(json.buffers?.length === 1 && !json.buffers[0].uri, "Expected one embedded GLB buffer");
  return { json, binary };
}

export function bakedPrimitive(json) {
  requireGltf(json.meshes?.length === 1, "Expected one GLB mesh");
  const primitives = json.meshes[0].primitives;
  requireGltf(primitives?.length === 1, "Expected one triangle primitive");
  const primitive = primitives[0];
  requireGltf((primitive.mode ?? 4) === 4, "Expected triangle geometry");
  requireGltf(json.nodes?.length === 1 && json.nodes[0].mesh === 0, "Expected one mesh node");
  const transforms = ["matrix", "translation", "rotation", "scale", "skin"];
  requireGltf(!transforms.some(key => key in json.nodes[0]), "Bake object transforms before export");
  return primitive;
}
