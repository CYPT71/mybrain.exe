const canvas = document.querySelector("#ink-grain");
const gl = canvas?.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });

if (gl) {
  const vertex = `attribute vec2 position; void main() { gl_Position = vec4(position, 0., 1.); }`;
  const fragment = `precision mediump float; uniform vec2 resolution; uniform vec2 pointer; uniform float time; uniform float intro; float hash(vec2 p){return fract(sin(dot(p,vec2(41.17,289.31)))*43758.54);} float noise(vec2 p){vec2 c=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(c),hash(c+vec2(1.,0.)),f.x),mix(hash(c+vec2(0.,1.)),hash(c+1.),f.x),f.y);} void main(){vec2 uv=gl_FragCoord.xy/resolution;float fibre=noise(gl_FragCoord.xy*.72),wash=noise(gl_FragCoord.xy*.12);vec2 lamp=mix(vec2(.5,.82),pointer,.72);float pool=1.-smoothstep(.05,.78,length((uv-lamp)*vec2(resolution.x/resolution.y,1.)));float arrival=smoothstep(0.,.72,intro-length(uv-vec2(.48,.56))*.82);float livingInk=sin(uv.x*18.+time*.24+wash*5.)*.5+.5;float alpha=step(.70,fibre)*(.02+wash*.052);alpha+=pool*(.014+livingInk*.012)*arrival;gl_FragColor=vec4(.105,.035,.008,alpha*arrival);}`;
  const shader = (type, source) => { const value = gl.createShader(type); gl.shaderSource(value, source); gl.compileShader(value); return value; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position"); gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniform = Object.fromEntries(["resolution","pointer","time","intro"].map(name => [name, gl.getUniformLocation(program, name)]));
    const pointer = [.5,.5], start = performance.now(), reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    const render = (now = performance.now()) => {
      const scale = Math.min(devicePixelRatio || 1, 1.25), width = Math.max(1, Math.round(innerWidth * scale)), height = Math.max(1, Math.round(innerHeight * scale));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
      const elapsed = (now - start) * .001, intro = reduced ? 1 : Math.min(1, elapsed / 1.25);
      gl.uniform2f(uniform.resolution,width,height); gl.uniform2f(uniform.pointer,pointer[0],pointer[1]); gl.uniform1f(uniform.time,elapsed); gl.uniform1f(uniform.intro,intro); gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if (!reduced && intro < 1) frame = requestAnimationFrame(render);
    };
    requestAnimationFrame(now => { document.documentElement.classList.add("ink-experience-ready"); render(now); });
    addEventListener("resize", () => render(), { passive: true });
    addEventListener("pointermove", event => { pointer[0] = event.clientX / innerWidth; pointer[1] = 1 - event.clientY / innerHeight; cancelAnimationFrame(frame); render(); }, { passive: true });
  }
}
