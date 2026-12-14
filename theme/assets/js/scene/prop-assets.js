import { parseMorphAnimation as parsePageAnimation } from '../engine/animation/morph-animation.js';
import { loadGlsl } from '../engine/resources/glsl-loader.js';
const assets = new Map();
const models = { book: '../../glsl/book/book-journey.glb', paper: '../../glsl/paper/paper-discard.glb' };
export function prepareAnimatedProp(model = 'book') {
  if (!models[model]) return Promise.reject(new Error('Unknown animated prop'));
  if (!assets.has(model)) assets.set(model, Promise.all([
    fetch(new URL(models[model], import.meta.url), {signal:AbortSignal.timeout(8000)}).then(response => {if (!response.ok) throw new Error('Animated prop unavailable'); return response.arrayBuffer();}).then(parsePageAnimation),
    loadGlsl('../../glsl/book/animated-prop.vert.glsl', import.meta.url),
    loadGlsl('../../glsl/book/animated-prop.frag.glsl', import.meta.url),
  ]).catch(error => { assets.delete(model); throw error; }));
  return assets.get(model);
}

export function propModelName(model) { return models[model]?.split("/").at(-1) || model; }
