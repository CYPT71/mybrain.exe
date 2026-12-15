import { requireGltf } from "./document.js";

function validateAccessor(entry, range, type, componentType) {
  requireGltf(entry && range, "Missing GLB accessor");
  requireGltf(entry.type === type && entry.componentType === componentType, "Unsupported GLB accessor type");
  requireGltf(!entry.sparse && !entry.normalized && range.buffer === 0, "Unsupported GLB accessor layout");
  requireGltf(Number.isInteger(entry.count) && entry.count > 0, "Invalid GLB accessor count");
}

function accessorLayout(entry, range, ArrayType, components, binaryLength) {
  const packed = components * ArrayType.BYTES_PER_ELEMENT;
  const stride = range.byteStride || packed;
  const start = (range.byteOffset || 0) + (entry.byteOffset || 0);
  const end = start + (entry.count - 1) * stride + packed;
  requireGltf(Number.isInteger(start) && start >= 0, "Invalid GLB accessor offset");
  requireGltf(stride >= packed && start % ArrayType.BYTES_PER_ELEMENT === 0 && stride % ArrayType.BYTES_PER_ELEMENT === 0, "Invalid GLB accessor alignment");
  requireGltf(end <= binaryLength && end <= (range.byteOffset || 0) + range.byteLength, "Invalid GLB accessor range");
  return { start, stride };
}

export function createAccessorReader({ json, binary }) {
  return (index, type, componentType, ArrayType, components) => {
    const entry = json.accessors?.[index];
    const range = json.bufferViews?.[entry?.bufferView];
    validateAccessor(entry, range, type, componentType);
    const { start, stride } = accessorLayout(entry, range, ArrayType, components, binary.byteLength);
    const data = new ArrayType(entry.count * components);
    for (let i = 0; i < entry.count; i++) {
      data.set(new ArrayType(binary, start + i * stride, components), i * components);
    }
    requireGltf(data.every(Number.isFinite), "Non-finite GLB accessor");
    return data;
  };
}

export function validateTriangleGeometry(positions, normals, indices) {
  requireGltf(positions.length === normals.length, "Mismatched GLB normals");
  requireGltf(indices.length % 3 === 0, "Invalid triangle indices");
  requireGltf(!indices.some(index => index >= positions.length / 3), "GLB index out of bounds");
}
