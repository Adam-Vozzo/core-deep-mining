// CORE's dock camera. One indexed set of selectable parts serves both shots.
// The fleet and berth remain in the same world as the camera moves.
(function (G) {
  "use strict";
  const mesh = G.HangarMesh;
  const { sub, add, mul, dot, unit, cross } = mesh;
  const blend = (a,b,t)=>a+(b-a)*t;
  const smooth = t=>t*t*(3-2*t);
  const clip = t=>Math.max(0,Math.min(1,t));
  const glsl = `#version 300 es
    precision highp float;
    precision highp sampler2DArray;
  `;
  // Store the nearest surface height along the fixed key light. No need
  // to render another shadow map until a physical part changes.
  const sun = `
    vec3 lamp(vec3 p) {
      return vec3((p.x+.55*p.y)/23., (p.z+.42*p.y)/23., -p.y/12.);
    }
  `;
  const projection = `
    uniform vec3 eye, rightDir, upDir, viewDir;
    uniform vec2 lens;
    uniform float offsetY;
    vec4 project(vec3 pos) {
      vec3 v = pos-eye;
      float d = dot(v,viewDir);
      vec2 xy = vec2(dot(v,rightDir), dot(v,upDir))*lens;
      return vec4(xy.x,xy.y+offsetY*d,1.001*d-.25,d);
    }
  `;
  const shadowVert = glsl + sun + `
    layout(location=0) in vec3 pos;
    void main() { gl_Position=vec4(lamp(pos),1); }
  `;
  const modelVert = glsl + projection + `
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 coords;
    layout(location=3) in vec4 spec;
    out vec3 point, norm;
    out vec2 uv;
    flat out vec4 style;
    void main() {
      point=pos; norm=normal; uv=coords; style=spec;
      gl_Position=project(pos);
    }
  `;
  const modelFrag = glsl + sun + `
    in vec3 point, norm;
    in vec2 uv;
    flat in vec4 style;
    out vec4 color;
    uniform vec3 eye;
    uniform sampler2DArray tiles;
    uniform highp sampler2DShadow depthMap;
    uniform float zoom, focus, flash;
    float blocked(vec3 p,vec3 n) {
      vec3 q=lamp(p+n*.018)*.5+.5;
      q.z-=.00125;
      return texture(depthMap,q);
    }
    void main() {
      vec3 view=normalize(eye-point);
      vec3 n=dot(view,norm)<0. ? -norm:norm;
      float key=dot(n,normalize(vec3(-.55,1.,-.42)));
      float lit=max(0.,key)*blocked(point,n);
      float edge=pow(1.-max(0.,dot(n,view)),3.);
      vec4 paint=texture(tiles,vec3(uv,style.x),-.36);
      vec3 diffuse=paint.rgb*style.w;
      vec3 rim=vec3(.34,.64,.85)*max(0.,dot(n,normalize(vec3(1.,.23,.4))));
      vec3 light=vec3(.24,.335,.46)+lit*vec3(1.02,.89,.71)+rim*.50;
      light+=vec3(.42,.14,.04)*max(0.,-n.y);
      float reactor=1./(1.+dot(point.xz,point.xz)*.32);
      light+=vec3(1.2,.34,.06)*reactor;
      vec3 rgb=diffuse*light;
      rgb+=edge*vec3(.075,.14,.18)*(.4+lit);
      // Painted glass catches a pale blue horizon. No metallic PBR highlights.
      if(style.x==${G.DockPaint.names.indexOf("glass")}.) rgb=diffuse*(.79+.6*lit)+vec3(.02,.22,.28)*edge;
      float litPart=float(style.y==focus && focus>0.);
      rgb=mix(rgb,paint.rgb*1.22,paint.a);
      rgb+=litPart*(.07+flash*.5)*vec3(.25,.94,.95);
      // Dim the runway around the cutter on approach. Keep the station's
      // running lights visible so the pilot can recognise the same bay.
      float shade=zoom*(1.-style.z);
      float deck=exp(-dot((point.xz-vec2(0,14))*vec2(.44,.36),(point.xz-vec2(0,14))*vec2(.44,.36)));
      rgb*=1.-shade*(.42+.29*deck-.20*paint.a);
      float mist=clamp((length(eye-point)-(64.-zoom*46.))*.009,0.,.27);
      rgb=mix(rgb,vec3(.024,.059,.111),mist);
      color=vec4(floor(max(rgb,vec3(.0))*63.+.5)/63.,1);
    }
  `;
  // The hit pass runs only on tap. Depth testing selects the closest plate,
  // including any optional tool, through the identical camera projection.
  const idFrag = glsl + `
    flat in vec4 style;
    out vec4 color;
    void main(){ color=vec4((style.y+1.)/255.,0.,0.,1.); }
  `;
  const flareVert = glsl + projection + `
    layout(location=0) in vec4 source;
    layout(location=1) in vec4 tint;
    uniform float height,zoom;
    out vec3 glow;
    void main(){
      gl_Position=project(source.xyz - viewDir*source.w*.28);
      gl_PointSize=clamp(source.w*height*lens.y/gl_Position.w,3.,185.);
      glow=tint.rgb*(1.-zoom*(1.-tint.a)*.45);
    }
  `;
  const flareFrag = glsl + `
    in vec3 glow;
    out vec4 color;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=dot(p,p);
      color=vec4(glow*(.55*exp(-5.*r)+.56*exp(-58.*r)),0.);
    }
  `;
  const skyVert = glsl + `
    void main() {
      gl_Position=vec4(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.,.99999,1.);
    }
  `;
  const skyFrag = glsl + `
    uniform vec2 size;
    uniform float zoom, drift, offsetY;
    out vec4 color;
    float hash(vec2 p) {
      vec3 k=fract(p.xyx*vec3(.1031,.1030,.0973));
      k+=dot(k,k.yzx+33.33);
      return fract((k.x+k.y)*k.z);
    }
    float noise(vec2 p) {
      vec2 q=floor(p), t=smoothstep(vec2(0),vec2(1),fract(p));
      return mix(mix(hash(q),hash(q+vec2(1,0)),t.x),mix(hash(q+vec2(0,1)),hash(q+vec2(1)),t.x),t.y);
    }
    void main() {
      float height=size.y*(1.-offsetY);
      vec2 p=(gl_FragCoord.xy-vec2(.5*size.x,size.y-.5*height))/height;
      p+=vec2(.10*drift,-zoom*.48);
      float band=noise(p*3.1)+noise(p*9.)*.6+noise(p*23.)*.29;
      vec3 rgb=vec3(.009,.017,.031)+vec3(.023,.051,.081)*pow(band*.71,3.);
      vec2 stars=p*255.;
      vec2 cell=floor(stars*.20);
      float a=hash(cell);
      vec2 star=fract(stars*.20)-.25-.5*vec2(hash(cell+.33),hash(cell+.81));
      float pin=1.-smoothstep(.02,.21,length(star));
      rgb+=step(.86,a)*pin*vec3(.68,.82,.97)*(.12+.80*hash(cell+45.));
      // A dark planetary limb beyond the wheel. Its silhouette and light
      // direction are independent of the rotating station.
      vec2 disk=(p-vec2(-.51*size.x/height-.21,-.6))/.79;
      float r=length(disk);
      if (r<1.) {
        vec3 normal=vec3(disk,sqrt(1.-r*r));
        float l=max(0.,dot(normal,normalize(vec3(.6,.86,-.54))));
        vec2 q=disk*8.+normal.z*3.;
        float clouds=noise(q)*.5+noise(q*3.)*.28+noise(q*9.)*.18+noise(q*23.)*.13;
        rgb=vec3(.012,.021,.033)+l*l*vec3(.21,.33,.49)*(.24+clouds);
      }
      rgb+=vec3(.19,.44,.65)*exp(-abs(r-1.)*67.)*.68;
      color=vec4(rgb,1.);
    }
  `;

  function program(gl, vertex, fragment) {
    const link = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(link,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(link);
    if(!gl.getProgramParameter(link,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(link));
    const loc={};
    for(let i=0;i<gl.getProgramParameter(link,gl.ACTIVE_UNIFORMS);i++) {
      const name=gl.getActiveUniform(link,i).name;
      loc[name]=gl.getUniformLocation(link,name);
    }
    return {link,loc};
  }

  function buffer(gl,layout) {
    const vao=gl.createVertexArray(), data=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,data);
    const stride=layout.reduce((a,b)=>a+b,0);
    let offset=0;
    layout.forEach((size,index)=>{
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride*4,offset*4);
      offset+=size;
    });
    return {
      count:0,
      load(vertices) {
        gl.bindBuffer(gl.ARRAY_BUFFER,data);
        gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
        this.count=vertices.length/stride;
      },
      draw(mode=gl.TRIANGLES) {
        gl.bindVertexArray(vao);
        gl.drawArrays(mode,0,this.count);
      }
    };
  }

  const shadowSize=1536;
  function renderer(canvas) {
    const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,powerPreference:"low-power"});
    if(!gl) return null;
    const model=program(gl,modelVert,modelFrag);
    const shadow=program(gl,shadowVert,glsl+"void main(){}");
    const flares=program(gl,flareVert,flareFrag);
    const sky=program(gl,skyVert,skyFrag);
    const ids=program(gl,modelVert,idFrag);
    const body=buffer(gl,[3,3,2,4]), lamps=buffer(gl,[4,4]);
    gl.disable(gl.DITHER);
    const array=gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(array,gl.createTexture());
    gl.texImage3D(array,0,gl.RGBA8,64,64,G.DockPaint.names.length,0,gl.RGBA,gl.UNSIGNED_BYTE,G.DockPaint.atlas());
    gl.generateMipmap(array);
    gl.texParameteri(array,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(array,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_LINEAR);
    gl.texParameteri(array,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(array,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const map=gl.createTexture(), depth=gl.createFramebuffer(), tex=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(tex,map);
    gl.texStorage2D(tex,1,gl.DEPTH_COMPONENT24,shadowSize,shadowSize);
    gl.texParameteri(tex,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,depth);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,tex,map,0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error("No dock shadow buffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.useProgram(model.link);
    gl.uniform1i(model.loc.tiles,0);
    gl.uniform1i(model.loc.depthMap,1);

    function load(scene) {
      body.load(scene.vertices);
      lamps.load(scene.lights);
      gl.bindFramebuffer(gl.FRAMEBUFFER,depth);
      gl.viewport(0,0,shadowSize,shadowSize);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadow.link);
      body.draw();
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    function use(pass,cam) {
      gl.useProgram(pass.link);
      const u=pass.loc;
      gl.uniform3fv(u.eye,cam.eye);
      gl.uniform3fv(u.rightDir,cam.right);
      gl.uniform3fv(u.upDir,cam.up);
      gl.uniform3fv(u.viewDir,cam.dir);
      gl.uniform2fv(u.lens,cam.lens);
      gl.uniform1f(u.offsetY,cam.offsetY);
      if(u.zoom) gl.uniform1f(u.zoom,cam.zoom);
      return u;
    }
    function draw(cam,index,flash) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
      gl.useProgram(sky.link);
      gl.uniform2f(sky.loc.size,canvas.width,canvas.height);
      gl.uniform1f(sky.loc.drift,cam.drift);
      gl.uniform1f(sky.loc.offsetY,cam.offsetY);
      gl.uniform1f(sky.loc.zoom,cam.zoom);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      const u=use(model,cam);
      gl.uniform1f(u.focus,index);
      gl.uniform1f(u.flash,flash);
      body.draw();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.depthMask(false);
      const lights=use(flares,cam);
      gl.uniform1f(lights.height,canvas.height);
      lamps.draw(gl.POINTS);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    function hit(cam,x,y) {
      const px=Math.floor(canvas.width*x),py=canvas.height-1-Math.floor(canvas.height*y);
      const sample=new Uint8Array(4);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(px,py,1,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      use(ids,cam);
      body.draw();
      gl.readPixels(px,py,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample);
      gl.disable(gl.SCISSOR_TEST);
      return sample[0]-1;
    }
    return {load,draw,hit};
  }

  // Both views share a slowly turning orbital frame. Restrict the arc so
  // starboard never swaps with port under the six fixed HTML controls.
  function camera(zoom, seconds, width, height, approach=0, viewHeight=height) {
    // Ship instruments take up more space than Station's work order.
    // Move the optical centre continuously as the available height changes.
    const aspect=width/viewHeight;
    const drift=Math.sin(seconds*.063);
    const yaw=blend(-.04+drift*.32,-.71+drift*.18,zoom);
    const pitch=blend(.715,.79,zoom) + .028*Math.sin(seconds*.071) -.12*Math.sin(Math.PI*zoom);
    const target=[0,blend(.45,.12,zoom),blend(2.8,14.2,zoom)+2.7*Math.sin(Math.PI*zoom)];
    const distance=61*Math.pow(11.4/61,zoom)*(1+approach*.25);
    const span=blend(Math.max(34,38/(aspect*.49)),Math.max(7.1,6.9/(aspect*.47)),zoom);
    const phone=width<=665;
    const mobileSpan=blend(Math.max(48,36.5/(aspect*.87)),Math.max(10.05,6.95/(aspect*.86)),zoom);
    const f=2*blend(61,11.4,zoom)/(phone ? mobileSpan : span);
    const dir=[-Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
    const right=unit(cross(dir,[0,1,0])), up=cross(right,dir);
    // Centre the near wing and thrusters in the inspection shot.
    const centre=add(target,add(mul(right,.49*zoom),mul(up,-.79*zoom)));
    const eye=sub(centre,mul(dir,distance));
    return {eye,dir,right,up,lens:[f/aspect,f*viewHeight/height],offsetY:1-viewHeight/height,drift,zoom};
  }

  function project(cam,p,w,h) {
    const v=sub(p,cam.eye), d=dot(v,cam.dir);
    return [(1+dot(v,cam.right)*cam.lens[0]/d)*w*.5,(1-cam.offsetY-dot(v,cam.up)*cam.lens[1]/d)*h*.5];
  }

  let canvas, gpu, scene, signature, current, frame, failed;
  let seconds=0, stamp=0, pose=0;
  function stop(){
    cancelAnimationFrame(frame);
    current=null;
    stamp=0;
  }
  function fallback(){
    failed=true;
    const stage=current?.stage;
    stop();
    if(stage){
      stage.classList.remove("spatial");
      canvas.remove();
      G.DockDisplay.wire(stage);
    }
  }
  function mount(stage, game, tab, active, inspected, update, reduced, confirm) {
    if(failed) return false;
    const goal=tab==="ship"?1:0;
    const previous=current, first=!previous;
    const change=previous && previous.tab!==tab;
    try {
      if(!gpu) {
        canvas=document.createElement("canvas");
        canvas.className="berth";
        canvas.setAttribute("aria-hidden","true");
        canvas.addEventListener("webglcontextlost",fallback);
        gpu=renderer(canvas);
        if(!gpu){ failed=true; return false; }
      }
      const key=JSON.stringify([game.state.levels,game.state.augments,game.state.active,game.wreckBearing(),
        !!game.shipyard,game.factories.map(f=>f.bots.length), game.mission.rescued,
        G.Expedition.outposts(game).length,G.DEV.allAugments]);
      if(key!==signature) {
        scene=mesh.build(game);
        gpu.load(scene);
        signature=key;
      }
      cancelAnimationFrame(frame);
      stage.classList.add("spatial");
      stage.prepend(canvas);
      if(first || reduced) pose=goal;
      const hasTool=tab==="ship" && scene.anchors[inspected] && inspected!==active;
      const index=scene.parts.findIndex(p=>p.tab===tab && p.id===active && (hasTool ? p.fitting===inspected : !p.fitting));
      const now=performance.now();
      // Selecting a part can rebuild the menu mid-flight. Keep the move
      // running, and give each purchase its own clock for the fitting light.
      const travel=change || first || reduced ?
        {start:now, from:pose, duration:pose===goal ? 0 : 950+Math.abs(goal-pose)*650} : previous.travel;
      current={stage,tab,index,goal,update,reduced,active,inspected,
        links:[...stage.querySelectorAll("[data-link]")].map(g=>g.dataset.link),
        start:now, travel, confirm, intro:first ? now : previous.intro,
        oldHeight:!reduced && previous ? previous.viewHeight : null};
      resize();
      return true;
    } catch(e) {
      console.warn("Dock camera unavailable",e);
      fallback();
      return false;
    }
  }
  function resize(){
    const c=current;
    if(!c) return;
    const w=c.stage.clientWidth,h=c.stage.clientHeight;
    if(!w || !h) return;
    const scale=Math.min(1,960/w,410/h);
    c.w=w;c.h=h;
    const width=Math.round(w*scale), height=Math.round(h*scale);
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width;canvas.height=height;
    }
    cancelAnimationFrame(frame);
    tick(performance.now());
  }
  function tick(now) {
    const c=current;
    if(!c || !c.stage.isConnected) return;
    const age=Math.max(0,now-c.start), move=c.travel;
    const t=move.duration ? clip((now-move.start)/move.duration) : 1;
    if(!c.reduced && stamp) seconds+=Math.max(0,Math.min(.06,(now-stamp)/1000));
    stamp=now;
    pose=blend(move.from,c.goal,smooth(t));
    const intro=c.reduced ? 0 : 1-smooth(clip((now-c.intro)/1300));
    c.viewHeight=blend(c.oldHeight || c.h,c.h,smooth(clip(age/850)));
    const cam=c.camera=camera(pose,c.reduced?0:seconds,c.w,c.h,intro,c.viewHeight);
    c.flash=c.confirm && !c.reduced ? Math.max(0,1-Math.abs(age-400)/370) : 0;
    gpu.draw(cam,c.index,c.flash);
    const anchors={};
    for(const id of c.links){
      const q=c.tab==="ship" && id===c.active && scene.anchors[c.inspected] || scene.anchors[id];
      if(q) anchors[id]=project(cam,q,c.w,c.h);
    }
    c.update(anchors,Math.abs(c.goal-pose));
    if(!c.reduced) frame=requestAnimationFrame(tick);
  }
  function hit(event){
    const c=current;
    if(!c || event.target!==canvas) return null;
    const rect=canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || !c.camera) return null;
    const id=gpu.hit(c.camera,(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);
    gpu.draw(c.camera,c.index,c.flash);
    return scene.parts[id];
  }
  G.Hangar = {mount, resize, stop, hit, camera, project, visible:()=>!!current};
})(window.G);
