import { sampleMorphAnimation } from "../animation/morph-animation.js";
import { createWebGlBuffer, bindWebGlPosition } from "./webgl-utils.js";

// Owns only the animated geometry. The caller owns its context, shaders,
// textures, uniforms, viewport, clock and resource lifecycle.
export function createMorphMesh(gl, program, asset) {
  const positions = new Float32Array(asset.positions.length);
  const normals = new Float32Array(asset.normals.length);
  const buffers = [];
  try {
    buffers.push(createWebGlBuffer(gl, positions));
    buffers.push(createWebGlBuffer(gl, normals));
    buffers.push(createWebGlBuffer(gl, asset.uv));
    buffers.push(createWebGlBuffer(gl, asset.indices, gl.ELEMENT_ARRAY_BUFFER));
    bindWebGlPosition(gl, program, buffers[0], "aPosition", 3);
    bindWebGlPosition(gl, program, buffers[1], "aNormal", 3);
    bindWebGlPosition(gl, program, buffers[2], "aUv", 2);
  } catch (error) {
    buffers.forEach(buffer => gl.deleteBuffer(buffer));
    throw error;
  }
  return {
    buffers,
    update(progress) {
      sampleMorphAnimation(asset, progress, positions, normals);
      for (const [index, data] of [positions, normals].entries()) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      }
    },
  };
}
