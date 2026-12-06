const canvas = document.querySelector("#ink-grain");
const gl = canvas?.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });

if (gl) {
  const vertex = `attribute vec2 position; void main(){ gl_Position=vec4(position,0.,1.); }`;
  const fragment = `
    precision mediump float;
    uniform vec2 resolution; uniform float hour; uniform float intro; uniform float time;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(41.17,289.31)))*43758.54); }
    float box(vec2 p, vec2 size){ vec2 edge=abs(p)-size; return 1.-smoothstep(0.,.035,max(edge.x,edge.y)); }
    void main(){
      vec2 uv=(gl_FragCoord.xy*2.-resolution)/resolution.y;
      float day=smoothstep(5.5,8.,hour)*(1.-smoothstep(17.,20.,hour));
      float angle=(hour-6.)/14.*1.8-.9;
      vec2 lamp=mix(vec2(-.9,1.05),vec2(sin(angle)*2.6,2.7),day);
      vec2 desk=uv*.75;
      float grain=sin(desk.x*22.+sin(desk.y*7.+hash(floor(desk*28.))*5.)*2.)*.5+.5;
      vec3 wood=mix(vec3(.09,.027,.008),vec3(.31,.105,.027),grain*.22+.36);
      vec3 light=mix(vec3(.98,.55,.22),vec3(1.,.88,.66),day);
      float glow=exp(-length(desk-lamp)*1.35);
      float window=exp(-abs(desk.x-lamp.x)*5.)*exp(-abs(desk.y-lamp.y)*1.8);
      float ripple=.5+.5*sin(time*.42+desk.x*5.+desk.y*3.);
      float shine=pow(max(0.,1.-length(desk-lamp)*.66),12.)*(.1+ripple*.08);
      float dust=hash(floor(desk*82.+time*.08))*smoothstep(.94,.99,hash(floor(desk*39.-time*.05)));
      /* Reflections only: a small stack of books and a plant live in the
         varnish, so the reading sheet remains the object in the foreground. */
      vec2 reflection=desk*vec2(1.,-.72)+vec2(.12,.36);
      float books=box(reflection-vec2(.56,-.12),vec2(.42,.045))+box(reflection-vec2(.56,-.01),vec2(.33,.036));
      vec2 plant=reflection-vec2(-.76,.09);
      float pot=1.-smoothstep(.1,.2,length(plant));
      float leaves=0.;
      for(int i=0;i<6;i++){ float a=float(i)*1.047+time*.025; leaves+=1.-smoothstep(.018,.085,length(plant+vec2(cos(a),sin(a))*.14)); }
      float windowBars=(smoothstep(.012,0.,abs(fract((desk.x+.3)*2.)-.5))+smoothstep(.012,0.,abs(fract((desk.y+.3)*1.7)-.5)))*day;
      vec3 reflectionInk=vec3(.34,.18,.07)*(books*.18+pot*.14+leaves*.07);
      vec3 colour=wood*(.34+day*.25)+light*(glow*.22+window*.055+shine+dust*.055)+reflectionInk+light*windowBars*.025;
      gl_FragColor=vec4(colour,smoothstep(0.,.72,intro-length(uv)*.34)*.72);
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
    const uniforms=Object.fromEntries(["resolution","hour","intro","time"].map(name=>[name,gl.getUniformLocation(program,name)]));
    const start=performance.now(); const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    const render=(now=performance.now())=>{
      const scale=Math.min(devicePixelRatio||1,1.25), width=Math.max(1,Math.round(innerWidth*scale)), height=Math.max(1,Math.round(innerHeight*scale));
      if(canvas.width!==width||canvas.height!==height){ canvas.width=width; canvas.height=height; gl.viewport(0,0,width,height); }
      const elapsed=(now-start)*.001, date=new Date(), hour=date.getHours()+date.getMinutes()/60;
      gl.uniform2f(uniforms.resolution,width,height); gl.uniform1f(uniforms.hour,hour); gl.uniform1f(uniforms.intro,reduced?1:Math.min(1,elapsed/1.25)); gl.uniform1f(uniforms.time,elapsed);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if(!reduced&&!document.hidden) requestAnimationFrame(render);
    };
    requestAnimationFrame(now=>{ document.documentElement.classList.add("ink-experience-ready"); render(now); });
    addEventListener("resize",()=>render(),{passive:true});
    addEventListener("visibilitychange",()=>{ if(!document.hidden) render(); });
  }
}
