// Library shelf in 3D: the niche (glsl/library/bookcase.glb) and one volume per visible binding
// (glsl/library/book.glb), drawn behind the HTML bindings, which keep their text, links and focus.
//
// One vanishing point for both. The WebGL camera is a pinhole at (eye, distance) in front of the
// shelf's padding box, measured in CSS pixels; the shelf gets the same CSS perspective and
// perspective-origin (--library-perspective and --library-eye, written on .library-stage). A
// binding translated in z by CSS (the chosen book comes forward) is therefore projected exactly
// like its volume, and an untransformed binding covers the front of its volume pixel for pixel.
//
// The eye stays centred on the shelf, so the side faces show on either side of the middle.
// Without WebGL, shaders turned off, or the GPU budget taken by other scenes, .is-glb-shelf is never set and the CSS shelf stays as it was.
import { createWebGlBuffer, createWebGlProgram, destroyWebGlResources, loadGlsl, mountWebGlContext, parseGlbMesh, resizeWebGlCanvas } from "@/engine/index.js";
import { hexToRgb } from "@/books/book-identity.js";
import { webglPixelRatio } from "@/scene/webgl-budget.js";
import { observeWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "@/scene/webgl-registry.js";

const shelfSelector = ".post-grid.bookcase[data-paginated]";
const eyeAboveBooks = 220; // CSS px above the tallest binding: high enough to see the pages sunk between the covers
let assets;
let current;

async function fetchMesh(path) {
  const response = await fetch(new URL(path, import.meta.url), { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Library model unavailable: ${path}`);
  return parseGlbMesh(await response.arrayBuffer());
}

function prepareShelfAssets() {
  assets ||= Promise.all([
    fetchMesh("../../glsl/library/bookcase.glb"),
    fetchMesh("../../glsl/library/book.glb"),
    fetchMesh("../../glsl/library/bookend.glb"),
    loadGlsl("../../glsl/library/library-shelf.vert.glsl", import.meta.url),
    loadGlsl("../../glsl/library/library-shelf.frag.glsl", import.meta.url),
  ]).catch((error) => { assets = undefined; throw error; });
  return assets;
}

// Column-major perspective frustum, as glFrustum.
function frustum(left, right, bottom, top, near, far) {
  return [
    2 * near / (right - left), 0, 0, 0,
    0, 2 * near / (top - bottom), 0, 0,
    (right + left) / (right - left), (top + bottom) / (top - bottom), -(far + near) / (far - near), -1,
    0, 0, -2 * far * near / (far - near), 0,
  ];
}

// Off-axis camera at (eyeX, eyeY, distance) whose z = 0 plane maps onto the canvas 1:1, like CSS perspective.
// World y points up: a CSS top of t is y = -t.
export function shelfViewProjection(width, height, eyeX, eyeY, distance, depth) {
  const near = 40;
  const far = distance + depth + 400;
  const scale = near / distance;
  const projection = frustum(-eyeX * scale, (width - eyeX) * scale, (eyeY - height) * scale, eyeY * scale, near, far);
  // projection × translate(-eyeX, +eyeY, -distance)
  const [tx, ty, tz] = [-eyeX, eyeY, -distance];
  const result = projection.slice();
  for (let row = 0; row < 4; row++) {
    result[12 + row] = projection[row] * tx + projection[4 + row] * ty + projection[8 + row] * tz + projection[12 + row];
  }
  return new Float32Array(result);
}

function createShelf(shelf, [bookcaseMesh, bookMesh, bookendMesh, vertex, fragment]) {
  const id = "library-shelf";
  const stage = shelf.parentElement;
  let canvas;
  let gl;
  let program;
  let meshes;
  let attributes;
  let uniforms;
  let frame = 0;
  let running = false;
  let written = "";
  const listeners = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  };

  function upload(mesh) {
    return {
      position: createWebGlBuffer(gl, mesh.vertices),
      normal: createWebGlBuffer(gl, mesh.normals),
      index: createWebGlBuffer(gl, mesh.indices, gl.ELEMENT_ARRAY_BUFFER),
      count: mesh.indices.length,
    };
  }

  function build() {
    program = createWebGlProgram(gl, vertex, fragment);
    meshes = { bookcase: upload(bookcaseMesh), book: upload(bookMesh), bookend: upload(bookendMesh) };
    attributes = { position: gl.getAttribLocation(program, "aPosition"), normal: gl.getAttribLocation(program, "aNormal") };
    uniforms = Object.fromEntries(
      ["uViewProjection", "uScale", "uOffset", "uKind", "uColor", "uAlpha", "uDepth", "uLightDirection", "uLightColor", "uLamp"]
        .map((name) => [name, gl.getUniformLocation(program, name)]),
    );
  }

  function bind(mesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position);
    gl.enableVertexAttribArray(attributes.position);
    gl.vertexAttribPointer(attributes.position, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal);
    gl.enableVertexAttribArray(attributes.normal);
    gl.vertexAttribPointer(attributes.normal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
  }

  // Layout position (offset*) plus the CSS translation: what the binding's front face covers.
  function volumes() {
    return [...shelf.children].filter((node) => node.classList.contains("book-spine") && !node.hidden).map((node) => {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || !node.offsetWidth) return null;
      const matrix = new DOMMatrixReadOnly(style.transform === "none" ? undefined : style.transform);
      return {
        x: node.offsetLeft + matrix.m41,
        y: node.offsetTop + matrix.m42,
        z: matrix.m43,
        width: node.offsetWidth,
        height: node.offsetHeight,
        alpha: Number(style.opacity),
        color: hexToRgb(style.getPropertyValue("--book-cover").trim()),
      };
    }).filter(Boolean);
  }

  function draw() {
    const width = shelf.clientWidth;
    const height = shelf.clientHeight;
    if (!width || !height) return;
    resizeWebGlCanvas(gl, canvas, width, height, webglPixelRatio("ambient"));
    const floor = height - (parseFloat(getComputedStyle(shelf).paddingBottom) || 0);
    const distance = Math.min(1400, Math.max(760, width * 0.9));
    const depth = Math.min(260, distance * 0.2);
    const books = volumes();
    const eyeX = width / 2;
    const tops = books.map((book) => book.y);
    const eyeY = Math.min(height * 0.5, Math.max(-height * 0.4, (tops.length ? Math.min(...tops) : height * 0.25) - eyeAboveBooks));
    // The CSS camera: same distance, same eye (perspective-origin counts from the border box).
    const css = `${distance}px|${(eyeX + shelf.clientLeft).toFixed(2)}px ${(eyeY + shelf.clientTop).toFixed(2)}px`;
    if (css !== written) {
      written = css;
      const [perspective, origin] = css.split("|");
      stage.style.setProperty("--library-perspective", perspective);
      stage.style.setProperty("--library-eye", origin);
    }
    const light = window.mybrainRoomLight;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(uniforms.uViewProjection, false, shelfViewProjection(width, height, eyeX, eyeY, distance, depth));
    gl.uniform1f(uniforms.uDepth, depth);
    gl.uniform3f(uniforms.uLightDirection, ...(light?.direction || [-0.4, 0.65, 1]));
    gl.uniform3f(uniforms.uLightColor, ...(light?.color || [1, 1, 1]));
    gl.uniform1f(uniforms.uLamp, light?.lamp ?? 0);

    bind(meshes.bookcase);
    gl.uniform1f(uniforms.uKind, 0);
    gl.uniform1f(uniforms.uAlpha, 1);
    gl.uniform3f(uniforms.uScale, width, floor, depth);
    gl.uniform3f(uniforms.uOffset, 0, -floor, 0);
    gl.drawElements(gl.TRIANGLES, meshes.bookcase.count, gl.UNSIGNED_SHORT, 0);

    bind(meshes.book);
    gl.uniform1f(uniforms.uKind, 1);
    for (const book of books) {
      gl.uniform3f(uniforms.uColor, ...book.color);
      gl.uniform1f(uniforms.uAlpha, book.alpha);
      gl.uniform3f(uniforms.uScale, book.width, book.height, Math.min(depth - 18, book.width * 1.55));
      gl.uniform3f(uniforms.uOffset, book.x + book.width / 2, -(book.y + book.height), book.z);
      gl.drawElements(gl.TRIANGLES, meshes.book.count, gl.UNSIGNED_SHORT, 0);
    }

    // A brass bookend right after the last volume, when the shelf has room for it.
    const last = books.reduce((right, book) => (!right || book.x + book.width > right.x + right.width ? book : right), null);
    const bookendWidth = 58;
    const bookendX = last ? last.x + last.width + 2 + bookendWidth / 2 : 0;
    const showBookend = Boolean(last) && bookendX + bookendWidth / 2 < width - 12;
    if (showBookend) {
      bind(meshes.bookend);
      gl.uniform1f(uniforms.uKind, 2);
      gl.uniform1f(uniforms.uAlpha, last.alpha);
      gl.uniform3f(uniforms.uScale, bookendWidth, Math.min(150, last.height * 0.62), Math.min(depth - 30, 120));
      gl.uniform3f(uniforms.uOffset, bookendX, -floor, -6);
      gl.drawElements(gl.TRIANGLES, meshes.bookend.count, gl.UNSIGNED_SHORT, 0);
    }
    canvas.dataset.books = String(books.length);
    canvas.dataset.bookend = String(showBookend);
    // Only once: rewriting the class would wake the mutation observer every frame.
    if (!shelf.classList.contains("is-glb-shelf")) shelf.classList.add("is-glb-shelf");
  }

  function schedule() {
    if (running && !frame) frame = requestAnimationFrame(tick);
  }

  function tick() {
    frame = 0;
    if (!renderWebGlScene(id)) return;
    // Keep following hover transitions, the pagination fade and the room reveal while they run.
    if (shelf.getAnimations({ subtree: true }).some((animation) => animation.playState === "running")) schedule();
  }

  function lost(event) { shelf.classList.remove("is-glb-shelf"); webGlContextLost(id, event); }
  function restored() { webGlContextRestored(id); }

  const unregister = observeWebGlScene(id, shelf, {
    mount(signal) {
      return mountWebGlContext("webgl", signal, (context) => {
        canvas = context.canvas;
        gl = context.gl;
        canvas.className = "library-shelf-webgl";
        // First child: the bindings that follow keep painting above it.
        shelf.prepend(canvas);
        build();
        canvas.addEventListener("webglcontextlost", lost);
        canvas.addEventListener("webglcontextrestored", restored);
      });
    },
    resume() { running = true; schedule(); },
    pause() { running = false; cancelAnimationFrame(frame); frame = 0; },
    render: draw,
    unmount() {
      running = false;
      cancelAnimationFrame(frame);
      frame = 0;
      shelf.classList.remove("is-glb-shelf");
      stage.style.removeProperty("--library-perspective");
      stage.style.removeProperty("--library-eye");
      written = "";
      canvas?.removeEventListener("webglcontextlost", lost);
      canvas?.removeEventListener("webglcontextrestored", restored);
      if (gl && meshes) Object.values(meshes).forEach((mesh) => [mesh.position, mesh.normal, mesh.index].forEach((buffer) => gl.deleteBuffer(buffer)));
      destroyWebGlResources(gl, program, []);
      canvas?.remove();
      canvas = gl = program = meshes = undefined;
    },
    onContextRestored() { build(); schedule(); },
    onError() { shelf.classList.remove("is-glb-shelf"); },
  }, { priority: 30, rootMargin: "120px" });

  // Pagination, search, colour filters and the book journey change hidden / style / class.
  const mutations = new MutationObserver(schedule);
  mutations.observe(shelf, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
  const resize = new ResizeObserver(schedule);
  resize.observe(shelf);
  for (const type of ["pointerover", "pointerout", "focusin", "focusout", "transitionrun"]) listen(shelf, type, schedule);
  listen(window, "roomlightchange", schedule);

  return {
    shelf,
    destroy() {
      mutations.disconnect();
      resize.disconnect();
      listeners.forEach((remove) => remove());
      unregister();
    },
  };
}

async function setup() {
  const shelf = document.querySelector(shelfSelector);
  if (current?.shelf === shelf) return;
  current?.destroy();
  current = undefined;
  if (!shelf || document.documentElement.dataset.shadersActive === "false") return;
  const loaded = await prepareShelfAssets().catch(() => null);
  if (!loaded || !shelf.isConnected || current || document.querySelector(shelfSelector) !== shelf) return;
  current = createShelf(shelf, loaded);
}

document.addEventListener("site:navigation", setup);
window.addEventListener("mybrain:shaders-change", setup);
setup();
