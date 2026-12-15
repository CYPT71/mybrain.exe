import { parseMorphAnimation, sampleMorphAnimation } from "../engine/index.js";
import { readGltfPageParameters } from "./gltf-page-parameters.js";
export const samplePageAnimation = sampleMorphAnimation;
export function parsePageAnimation(buffer) {
  const asset = parseMorphAnimation(buffer);
  return { ...asset, pageParameters: readGltfPageParameters(asset.gltf) };
}

let request;

export function loadPageAnimation() {
  request ??= fetch(new URL("../../glsl/reader/storybook-page.glb", import.meta.url), { signal: AbortSignal.timeout(8000) })
    .then((response) => {
      if (!response.ok) throw new Error("Animated page unavailable");
      return response.arrayBuffer();
    })
    .then(parsePageAnimation)
    .catch((error) => { request = undefined; throw error; });
  return request;
}
