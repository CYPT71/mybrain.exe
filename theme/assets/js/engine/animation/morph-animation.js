import { readGlbDocument, bakedPrimitive, requireGltf } from "../gltf/document.js";
import { createAccessorReader, validateTriangleGeometry } from "../gltf/accessors.js";

function readTimeline(json, read, targetCount) {
  const clip = json.animations?.[0];
  const channel = clip?.channels?.[0];
  const sampler = clip?.samplers?.[channel?.sampler];
  requireGltf(clip?.channels.length === 1 && channel.target.node === 0, "Expected one animation channel");
  requireGltf(channel.target.path === "weights" && sampler?.interpolation === "LINEAR", "Expected a LINEAR morph weights clip");
  const times = read(sampler.input, "SCALAR", 5126, Float32Array, 1);
  const weights = read(sampler.output, "SCALAR", 5126, Float32Array, 1);
  requireGltf(times.length >= 2 && !times.some((time, index) => index > 0 && time <= times[index - 1]), "Invalid morph timeline");
  requireGltf(weights.length === times.length * targetCount, "Invalid morph weight count");
  return { times, weights, duration: times.at(-1) - times[0] };
}

// Authoring owns the poses; the standalone engine validates and samples them.
export function parseMorphAnimation(buffer) {
  const document = readGlbDocument(buffer);
  const primitive = bakedPrimitive(document.json);
  const read = createAccessorReader(document);
  const vector = index => read(index, "VEC3", 5126, Float32Array, 3);
  const positions = vector(primitive.attributes.POSITION);
  const normals = vector(primitive.attributes.NORMAL);
  const uv = read(primitive.attributes.TEXCOORD_0, "VEC2", 5126, Float32Array, 2);
  const indices = read(primitive.indices, "SCALAR", 5123, Uint16Array, 1);
  validateTriangleGeometry(positions, normals, indices);
  requireGltf(uv.length / 2 === positions.length / 3, "Invalid morph UV count");
  const targets = primitive.targets?.map(target => ({
    positions: vector(target.POSITION),
    normals: vector(target.NORMAL),
  }));
  requireGltf(targets?.length > 0 && targets.length <= 32, "Expected 1–32 morph targets");
  requireGltf(!targets.some(t => t.positions.length !== positions.length || t.normals.length !== normals.length), "Invalid morph target geometry");
  return { gltf: document.json, positions, normals, uv, indices, targets, ...readTimeline(document.json, read, targets.length) };
}

export function sampleMorphAnimation(asset, progress, positions, normals) {
  const time = asset.times[0] + Math.max(0, Math.min(1, progress)) * asset.duration;
  let frame = 0;
  while (frame < asset.times.length - 2 && asset.times[frame + 1] < time) frame++;
  const blend = (time - asset.times[frame]) / (asset.times[frame + 1] - asset.times[frame]);
  positions.set(asset.positions);
  normals.set(asset.normals);
  for (let target = 0; target < asset.targets.length; target++) {
    const count = asset.targets.length;
    const weight = asset.weights[frame * count + target] * (1 - blend) + asset.weights[(frame + 1) * count + target] * blend;
    if (Math.abs(weight) < .00001) continue;
    const delta = asset.targets[target];
    for (let index = 0; index < positions.length; index++) {
      positions[index] += delta.positions[index] * weight;
      normals[index] += delta.normals[index] * weight;
    }
  }
}
