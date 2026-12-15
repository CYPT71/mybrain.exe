import { parseGlbMesh } from "@/engine/index.js";
export { parseGlbMesh };

let request;
export function loadPaperBallMesh() {
  request ??= fetch(new URL("../../glsl/paper/paper-ball.glb", import.meta.url), { signal: AbortSignal.timeout(8000) })
    .then((response) => {
      if (!response.ok) throw new Error("Paper model unavailable");
      return response.arrayBuffer();
    })
    .then(parseGlbMesh)
    .catch((error) => { request = undefined; throw error; });
  return request;
}
