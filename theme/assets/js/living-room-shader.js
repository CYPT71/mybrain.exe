const canvas = document.querySelector("#ink-grain");
const gl = canvas?.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });

if (gl) {
  const vertex = `attribute vec2 position; void main(){ gl_Position=vec4(position,0.,1.); }`;
  const fragment = `
    precision mediump float;
    uniform vec2 resolution; uniform float hour;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(41.17,289.31)))*43758.54); }
    void main(){
      vec2 uv=(gl_FragCoord.xy*2.-resolution)/resolution.y;
      float day=smoothstep(5.5,8.,hour)*(1.-smoothstep(17.,20.,hour));
      float warp=.035*sin(uv.x*2.7+sin(uv.x*.55)*1.6)+.012*sin(uv.x*11.);
      float broadGrain=sin((uv.y+warp)*27.+sin(uv.x*1.35+sin(uv.x*.3))*1.3);
      float fineGrain=sin((uv.y+warp)*118.+sin(uv.x*3.1)*1.5);
      float pores=hash(floor(vec2(uv.x*21.,(uv.y+warp)*37.)));
      float tone=clamp(.5+broadGrain*.12+fineGrain*.025+(pores-.5)*.035,.25,.75);
      vec3 wood=mix(vec3(.12,.046,.023),vec3(.39,.17,.07),tone);
      vec2 highlight=vec2(-.58,.78);
      float softReflection=exp(-length(uv-highlight)*1.35);
      float gloss=pow(max(0.,1.-abs(uv.x*.19+uv.y*.88-.32)),18.)*.12;
      vec3 warmLight=mix(vec3(1.,.68,.39),vec3(1.,.87,.67),day);
      vec3 colour=wood*(.9+day*.08)+warmLight*(softReflection*.09+gloss);
      float vignette=.84+.16*(1.-smoothstep(.35,1.8,length(uv)));
      gl_FragColor=vec4(colour,vignette*.56);
    }`;
  const shader = (type, source) => {
    const item = gl.createShader(type);
    gl.shaderSource(item, source); gl.compileShader(item);
    return item;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.useProgram(program);
    const buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,"position"); gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const uniforms=Object.fromEntries(["resolution","hour"].map(name=>[name,gl.getUniformLocation(program,name)]));
    const render=()=>{
      const scale=Math.min(devicePixelRatio||1,1.25), width=Math.max(1,Math.round(innerWidth*scale)), height=Math.max(1,Math.round(innerHeight*scale));
      if(canvas.width!==width||canvas.height!==height){ canvas.width=width; canvas.height=height; gl.viewport(0,0,width,height); }
      const date=new Date(), hour=date.getHours()+date.getMinutes()/60;
      gl.uniform2f(uniforms.resolution,width,height); gl.uniform1f(uniforms.hour,hour);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    document.documentElement.classList.add("ink-experience-ready");
    render();
    addEventListener("resize",()=>render(),{passive:true});
  }
}
