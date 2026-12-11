// Small, deliberately bounded glTF profile: one UV mesh with a LINEAR weights clip.
// Blender owns the page motion; this module samples the exported morph animation.
export function parsePageAnimation(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buffer.byteLength) throw new Error("Invalid animated GLB header");
  let json, binary;
  for (let offset = 12; offset < buffer.byteLength;) {
    if (offset + 8 > buffer.byteLength) throw new Error("Invalid GLB chunk");
    const size = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
    offset += 8;
    if (size % 4 || offset + size > buffer.byteLength) throw new Error("Invalid GLB range");
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, size)));
    if (type === 0x004e4942) binary = buffer.slice(offset, offset + size);
    offset += size;
  }
  if (json?.asset?.version !== "2.0" || !binary || json.extensionsRequired?.length || json.buffers?.length !== 1 || json.buffers[0].uri) throw new Error("Unsupported animated GLB");
  const primitive = json.meshes?.[0]?.primitives?.[0];
  if (json.meshes?.length !== 1 || json.meshes[0].primitives.length !== 1 || (primitive?.mode ?? 4) !== 4 || json.nodes?.length !== 1 || json.nodes[0].mesh !== 0 || ["matrix", "translation", "rotation", "scale", "skin"].some(key => key in json.nodes[0])) throw new Error("Animated page transforms must be baked");
  function read(index, type, componentType, ArrayType, components) {
    const entry = json.accessors?.[index], range = json.bufferViews?.[entry?.bufferView];
    if (!entry || !range || entry.type !== type || entry.componentType !== componentType || entry.sparse || entry.normalized || range.buffer !== 0 || !Number.isInteger(entry.count) || entry.count < 1) throw new Error("Unsupported animated accessor");
    const packed = components * ArrayType.BYTES_PER_ELEMENT, stride = range.byteStride || packed, start = (range.byteOffset || 0) + (entry.byteOffset || 0);
    if (stride < packed || start % ArrayType.BYTES_PER_ELEMENT || stride % ArrayType.BYTES_PER_ELEMENT || start + (entry.count - 1) * stride + packed > (range.byteOffset || 0) + range.byteLength || start + (entry.count - 1) * stride + packed > binary.byteLength) throw new Error("Invalid animated accessor range");
    const data = new ArrayType(entry.count * components);
    for (let i = 0; i < entry.count; i++) data.set(new ArrayType(binary, start + i * stride, components), i * components);
    if (!data.every(Number.isFinite)) throw new Error("Non-finite animation data");
    return data;
  }
  const vector = index => read(index, "VEC3", 5126, Float32Array, 3);
  const positions = vector(primitive.attributes.POSITION), normals = vector(primitive.attributes.NORMAL), uv = read(primitive.attributes.TEXCOORD_0, "VEC2", 5126, Float32Array, 2), indices = read(primitive.indices, "SCALAR", 5123, Uint16Array, 1);
  const targets = primitive.targets?.map(target => ({ positions: vector(target.POSITION), normals: vector(target.NORMAL) }));
  if (!targets?.length || targets.length > 32 || normals.length !== positions.length || uv.length / 2 !== positions.length / 3 || indices.length % 3 || indices.some(index => index >= positions.length / 3) || targets.some(target => target.positions.length !== positions.length || target.normals.length !== normals.length)) throw new Error("Invalid animated page geometry");
  const clip = json.animations?.[0], channel = clip?.channels?.[0], sampler = clip?.samplers?.[channel?.sampler];
  if (clip?.channels.length !== 1 || channel.target.node !== 0 || channel.target.path !== "weights" || sampler?.interpolation !== "LINEAR") throw new Error("Expected a LINEAR page weights clip");
  const times = read(sampler.input, "SCALAR", 5126, Float32Array, 1), weights = read(sampler.output, "SCALAR", 5126, Float32Array, 1);
  if (times.length < 2 || times.some((time, index) => index > 0 && time <= times[index - 1]) || weights.length !== times.length * targets.length) throw new Error("Invalid animated page timeline");
  return { positions, normals, uv, indices, targets, times, weights, duration: times.at(-1) - times[0] };
}

export function samplePageAnimation(asset, progress, positions, normals) {
  const time = asset.times[0] + Math.max(0, Math.min(1, progress)) * asset.duration;
  let frame = 0;
  while (frame < asset.times.length - 2 && asset.times[frame + 1] < time) frame++;
  const blend = (time - asset.times[frame]) / (asset.times[frame + 1] - asset.times[frame]);
  positions.set(asset.positions); normals.set(asset.normals);
  for (let target = 0; target < asset.targets.length; target++) {
    const count = asset.targets.length;
    const weight = asset.weights[frame * count + target] * (1 - blend) + asset.weights[(frame + 1) * count + target] * blend;
    if (Math.abs(weight) < .00001) continue;
    const delta = asset.targets[target];
    for (let index = 0; index < positions.length; index++) { positions[index] += delta.positions[index] * weight; normals[index] += delta.normals[index] * weight; }
  }
}
let request;
export function loadPageAnimation() {
  request ??= fetch(new URL("../glsl/reader/storybook-page.glb", import.meta.url), { signal: AbortSignal.timeout(8000) })
    .then(response => { if (!response.ok) throw new Error("Animated page unavailable"); return response.arrayBuffer(); })
    .then(parsePageAnimation).catch(error => { request = undefined; throw error; });
  return request;
}
