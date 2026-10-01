/** Dependency-free glTF 2.0 viewer for this collection's rigid, animated model.
 * Supports POSITION/NORMAL indexed primitives, material colors, and LINEAR/STEP TRS.
 * Run from a local HTTP server; browsers cannot fetch GLB data from file:// URLs.
 */
const $ = (id) => document.getElementById(id);
const canvas = $('mascot-canvas');
const stage = $('stage');
const status = $('viewer-status');
const playButton = $('play-toggle');
const timeline = $('motion-timeline');
const repeatCheckbox = $('repeat-preview');
const motionButtons = [...document.querySelectorAll('[data-clip]')];
const motionData = {
  Hello: ['01', 'A warm hello', 'Welcome someone in. A friendly wing wave for first meetings and onboarding.'],
  Idle: ['02', 'Quiet company', 'A gentle breathing loop for a companion who feels present, without asking for attention.'],
  Celebrate: ['03', 'A moment worth celebrating', 'A joyful wing lift for completed tasks, milestones, and little victories.'],
  Think: ['04', 'A curious pause', 'A thoughtful head tilt while the next idea takes shape. Pair it with a clear progress message.'],
  Hop: ['05', 'One happy step', 'A playful bounce to acknowledge progress and give the next step a little energy.'],
  Fly: ['06', 'On to what’s next', 'A buoyant wing beat for transitions, exploration, and fresh starts.'],
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let selected = 'Hello';
let repeat = false;
let playing = !reducedMotion.matches;
let ready = false;
let fallback = false;
let renderer;
let frame = 0;
let lastTime = 0;
let clipTime = 0;

function updatePlaybackUI() {
  playButton.setAttribute('aria-pressed', String(playing));
  const ended=ready && clipTime >= renderer.animations.get(selected).duration;
  $('play-label').textContent = playing ? 'Pause motion' : ended ? 'Replay motion' : 'Play motion';
  $('play-symbol').textContent = playing ? 'Ⅱ' : '▶';
}
function announcePlayback() {
  if (!ready) return;
  const ended=clipTime >= renderer.animations.get(selected).duration;
  status.textContent = `${selected} ${ended && !playing ? 'complete. Press Replay motion to play again' : playing ? (repeat ? 'playing on repeat' : 'playing once') : 'paused'}. ${reducedMotion.matches && !playing && !ended ? 'Reduced motion is on; press Play motion to animate. ' : ''}Drag or use arrow keys to turn the 3D view.`;
}
function requestFrame() {
  if (!frame && ready && !document.hidden) frame = requestAnimationFrame(tick);
}
function tick(time) {
  frame = 0;
  if (!ready || document.hidden) { lastTime = 0; return; }
  if (playing && lastTime) clipTime += Math.min((time - lastTime) / 1000, .08);
  lastTime = time;
  const duration=renderer.animations.get(selected).duration;
  if (clipTime>=duration && playing) {
    if(repeat)clipTime%=duration;
    else {clipTime=duration;playing=false;lastTime=0;updatePlaybackUI();announcePlayback();}
  }
  renderer.render(selected, clipTime);
  updateTimeline();
  if (playing) requestFrame();
}
function setPlaying(value) {
  if (value && ready && clipTime >= renderer.animations.get(selected).duration) {clipTime=0;renderer.beginTransition(false);}
  playing = value;
  lastTime = 0;
  updatePlaybackUI();
  announcePlayback();
  requestFrame();
}
function selectMotion(name) {
  if (ready) renderer.beginTransition(!reducedMotion.matches);
  selected = name;
  clipTime = 0;
  repeat=['Idle','Think'].includes(name);repeatCheckbox.checked=repeat;
  const [index, title, description] = motionData[name];
  $('motion-index').textContent = `${index} / 06`;
  $('motion-title').textContent = title;
  $('motion-description').textContent = description;
  $('stage-number').textContent = `${index} — ${name.toUpperCase()}`;
  motionButtons.forEach((button) => {
    const active = button.dataset.clip === name;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (fallback) {
    $('static-mascot').src = `../posters/${name.toLowerCase()}.png?v=20261001-3`;
    status.textContent = `${name} still pose. Interactive 3D is unavailable in this browser.`;
  } else if (ready) {
    timeline.max=renderer.animations.get(name).duration;updateTimeline();
    setPlaying(!reducedMotion.matches);
  }
}
motionButtons.forEach((button) => button.addEventListener('click', () => selectMotion(button.dataset.clip)));
playButton.addEventListener('click', () => ready && setPlaying(!playing));
function updateTimeline() {
  if(!ready)return;
  const duration=renderer.animations.get(selected).duration;
  timeline.value=clipTime;timeline.setAttribute('aria-valuetext',`${clipTime.toFixed(2)} seconds of ${duration.toFixed(2)} seconds`);
  $('time-readout').textContent=`${clipTime.toFixed(2)} / ${duration.toFixed(2)} s`;
}
timeline.addEventListener('input',()=>{
  if(!ready)return;
  clipTime=Number(timeline.value);renderer.beginTransition(false);playing=false;lastTime=0;updatePlaybackUI();updateTimeline();requestFrame();
});
timeline.addEventListener('change',announcePlayback);
repeatCheckbox.addEventListener('change',()=>{repeat=repeatCheckbox.checked;announcePlayback();});
$('reset-view').addEventListener('click', () => {
  if (!renderer) return;
  renderer.resetView();
  requestFrame();
  status.textContent = 'View reset. The mascot is facing you.';
});
document.addEventListener('visibilitychange', () => {
  lastTime = 0;
  if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; }
  else requestFrame();
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) setPlaying(false);
});
updatePlaybackUI();
playButton.disabled = true;
$('reset-view').disabled = true;

const VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProjection;
out vec3 vNormal;
out vec3 vPosition;
void main(){
  vec4 p=uModel*vec4(aPosition,1.0);
  vPosition=p.xyz;
  vNormal=normalize(transpose(inverse(mat3(uModel)))*aNormal);
  gl_Position=uViewProjection*p;
}`;
const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPosition;
uniform vec4 uColor;
uniform vec3 uCamera;
uniform float uRoughness;
uniform float uMetallic;
out vec4 outColor;
float distribution(float ndh,float rough){
  float a=max(rough*rough,.035);float a2=a*a;
  float d=ndh*ndh*(a2-1.0)+1.0;
  return a2/(3.14159265*d*d);
}
float geometry(float ndv,float rough){
  float k=(rough+1.0)*(rough+1.0)/8.0;
  return ndv/(ndv*(1.0-k)+k);
}
vec3 light(vec3 n,vec3 v,vec3 l,vec3 energy,vec3 base){
  vec3 h=normalize(v+l);float nl=max(dot(n,l),0.0);float nv=max(dot(n,v),.001);float nh=max(dot(n,h),0.0);float hv=max(dot(h,v),0.0);
  vec3 f0=mix(vec3(.04),base,uMetallic);vec3 f=f0+(1.0-f0)*pow(1.0-hv,5.0);
  vec3 spec=distribution(nh,uRoughness)*geometry(nv,uRoughness)*geometry(nl,uRoughness)*f/max(4.0*nv*nl,.001);
  return ((1.0-f)*(1.0-uMetallic)*base/3.14159265+spec)*energy*nl;
}
void main(){
  vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
  vec3 v=normalize(uCamera-vPosition);
  vec3 base=uColor.rgb;
  float hemi=n.y*.5+.5;
  vec3 ambient=mix(vec3(.24,.22,.17),vec3(.62,.66,.59),hemi)*base;
  vec3 color=ambient;
  color+=light(n,v,normalize(vec3(-3.0,5.0,6.0)),vec3(2.5,2.32,1.96),base);
  color+=light(n,v,normalize(vec3(4.0,2.0,3.0)),vec3(.65,.79,.86),base);
  color+=light(n,v,normalize(vec3(2.0,4.0,-4.0)),vec3(1.45,1.1,.58),base);
  color=clamp((color*(2.51*color+.03))/(color*(2.43*color+.59)+.14),0.0,1.0);
  color=pow(max(color,vec3(0.0)),vec3(1.0/2.2));
  outColor=vec4(color,uColor.a);
}`;
const identity = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function multiply(a,b) {
  const out=new Float32Array(16);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++) out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return out;
}
function compose(t,q,s) {
  const [x,y,z,w]=q,xx=x*x,yy=y*y,zz=z*z,xy=x*y,xz=x*z,yz=y*z,wx=w*x,wy=w*y,wz=w*z;
  return new Float32Array([(1-2*(yy+zz))*s[0],2*(xy+wz)*s[0],2*(xz-wy)*s[0],0,2*(xy-wz)*s[1],(1-2*(xx+zz))*s[1],2*(yz+wx)*s[1],0,2*(xz+wy)*s[2],2*(yz-wx)*s[2],(1-2*(xx+yy))*s[2],0,...t,1]);
}
function normalize(v){const l=Math.hypot(...v)||1;return v.map(x=>x/l);}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function lookAt(eye,target){
  const z=normalize(eye.map((x,i)=>x-target[i])),x=normalize(cross([0,1,0],z)),y=cross(z,x);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function perspective(fov,aspect,near,far){
  const f=1/Math.tan(fov/2),nf=1/(near-far);
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);
}
function slerp(a,b,t){
  let cos=a.reduce((s,x,i)=>s+x*b[i],0),target=b;
  if(cos<0){cos=-cos;target=b.map(x=>-x);}
  if(cos>.9995)return normalize(a.map((x,i)=>x+(target[i]-x)*t));
  const angle=Math.acos(Math.min(cos,1)),den=Math.sin(angle),u=Math.sin((1-t)*angle)/den,v=Math.sin(t*angle)/den;
  return a.map((x,i)=>x*u+target[i]*v);
}

class GLBRenderer {
  constructor(gl,document,binary) {
    this.gl=gl;this.document=document;this.binary=binary;this.accessors=new Map();this.meshes=[];
    this.nodes=document.nodes.map(node=>({base:node,translation:[...(node.translation||[0,0,0])],rotation:[...(node.rotation||[0,0,0,1])],scale:[...(node.scale||[1,1,1])],world:identity()}));
    this.roots=document.scenes[document.scene||0].nodes;
    this.program=this.createProgram();
    this.uniforms=Object.fromEntries(['uModel','uViewProjection','uColor','uCamera','uRoughness','uMetallic'].map(name=>[name,gl.getUniformLocation(this.program,name)]));
    document.meshes.forEach(mesh=>this.meshes.push(mesh.primitives.map(primitive=>this.createPrimitive(primitive))));
    this.animations=new Map((document.animations||[]).map(animation=>{
      const samplers=animation.samplers.map(s=>{if(s.interpolation&&!['LINEAR','STEP'].includes(s.interpolation))throw new Error(`Unsupported interpolation: ${s.interpolation}`);return {...s,times:this.readAccessor(s.input),values:this.readAccessor(s.output)};});
      return [animation.name,{channels:animation.channels,samplers,duration:Math.max(...samplers.map(s=>s.times[s.times.length-1]))}];
    }));
    for(const name of Object.keys(motionData))if(!this.animations.has(name))throw new Error(`Missing animation: ${name}`);
    this.setAnimationBounds();this.resetView();
    this.triangles=this.meshes.flat().reduce((s,p)=>s+p.count/3,0);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
  }
  createProgram() {
    const gl=this.gl;
    const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));return shader;};
    const vertex=compile(gl.VERTEX_SHADER,VERTEX_SHADER),fragment=compile(gl.FRAGMENT_SHADER,FRAGMENT_SHADER),program=gl.createProgram();
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    return program;
  }
  readAccessor(index) {
    if(this.accessors.has(index))return this.accessors.get(index);
    const accessor=this.document.accessors[index];
    if(accessor.sparse)throw new Error('Sparse accessors are unsupported by this preview.');
    const view=this.document.bufferViews[accessor.bufferView];
    const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
    const types={5120:[Int8Array,1,'getInt8'],5121:[Uint8Array,1,'getUint8'],5122:[Int16Array,2,'getInt16'],5123:[Uint16Array,2,'getUint16'],5125:[Uint32Array,4,'getUint32'],5126:[Float32Array,4,'getFloat32']};
    const type=types[accessor.componentType],size=sizes[accessor.type];
    if(!type||!size)throw new Error('Unsupported accessor type.');
    const offset=(view.byteOffset||0)+(accessor.byteOffset||0),stride=view.byteStride||size*type[1],data=new type[0](accessor.count*size),source=new DataView(this.binary);
    for(let i=0;i<accessor.count;i++)for(let j=0;j<size;j++)data[i*size+j]=source[type[2]](offset+i*stride+j*type[1],true);
    this.accessors.set(index,data);return data;
  }
  createPrimitive(primitive) {
    if((primitive.mode??4)!==4)throw new Error('Only triangle primitives are supported.');
    const gl=this.gl,vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const bind=(index,location)=>{const accessor=this.document.accessors[index],buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,this.readAccessor(index),gl.STATIC_DRAW);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,3,accessor.componentType,accessor.normalized||false,0,0);};
    bind(primitive.attributes.POSITION,0);bind(primitive.attributes.NORMAL,1);
    let count,type;
    if(primitive.indices!==undefined){const accessor=this.document.accessors[primitive.indices],buffer=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.readAccessor(primitive.indices),gl.STATIC_DRAW);count=accessor.count;type=accessor.componentType;}else{count=this.document.accessors[primitive.attributes.POSITION].count;}
    gl.bindVertexArray(null);
    const material=this.document.materials?.[primitive.material]||{},pbr=material.pbrMetallicRoughness||{};
    return {vao,count,type,color:pbr.baseColorFactor||[1,1,1,1],roughness:pbr.roughnessFactor??1,metallic:pbr.metallicFactor??1,position:primitive.attributes.POSITION};
  }
  beginTransition(animate) {
    this.transition=animate?this.nodes.map(node=>({translation:[...node.translation],rotation:[...node.rotation],scale:[...node.scale]})):null;
  }
  sample(name,time) {
    this.nodes.forEach(node=>{node.translation=node.base.translation||[0,0,0];node.rotation=node.base.rotation||[0,0,0,1];node.scale=node.base.scale||[1,1,1];});
    const animation=this.animations.get(name);if(!animation)return;
    const t=Math.max(0,Math.min(time,animation.duration));
    for(const channel of animation.channels){
      const sampler=animation.samplers[channel.sampler],times=sampler.times,values=sampler.values,path=channel.target.path,size=path==='rotation'?4:3;
      let lo=0,hi=times.length-1;
      while(lo<hi){const mid=Math.floor((lo+hi+1)/2);if(times[mid]<=t)lo=mid;else hi=mid-1;}
      const next=Math.min(lo+1,times.length-1),factor=next===lo||sampler.interpolation==='STEP'?0:(t-times[lo])/(times[next]-times[lo]);
      const a=Array.from(values.slice(lo*size,(lo+1)*size)),b=Array.from(values.slice(next*size,(next+1)*size));
      this.nodes[channel.target.node][path]=path==='rotation'?slerp(a,b,factor):a.map((value,i)=>value+(b[i]-value)*factor);
    }
    if(this.transition){
      const linear=Math.min(time/.28,1),blend=linear*linear*(3-2*linear);
      this.nodes.forEach((node,i)=>{const from=this.transition[i];node.translation=from.translation.map((v,j)=>v+(node.translation[j]-v)*blend);node.rotation=slerp(from.rotation,node.rotation,blend);node.scale=from.scale.map((v,j)=>v+(node.scale[j]-v)*blend);});
      if(linear===1)this.transition=null;
    }
  }
  updateWorld() {
    const visit=(index,parent)=>{const node=this.nodes[index];node.world=multiply(parent,node.base.matrix?new Float32Array(node.base.matrix):compose(node.translation,node.rotation,node.scale));node.base.children?.forEach(child=>visit(child,node.world));};
    this.roots.forEach(index=>visit(index,identity()));
  }
  getBounds() {
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    this.nodes.forEach(node=>{
      if(node.base.mesh===undefined)return;
      this.meshes[node.base.mesh].forEach(primitive=>{
        const a=this.document.accessors[primitive.position],pmin=a.min,pmax=a.max,m=node.world;
        if(!pmin||!pmax)throw new Error('The model needs position bounds.');
        for(let i=0;i<8;i++){const p=[i&1?pmax[0]:pmin[0],i&2?pmax[1]:pmin[1],i&4?pmax[2]:pmin[2]];for(let j=0;j<3;j++){const v=m[j]*p[0]+m[4+j]*p[1]+m[8+j]*p[2]+m[12+j];min[j]=Math.min(min[j],v);max[j]=Math.max(max[j],v);}}
      });
    });
    return {min,max};
  }
  setAnimationBounds() {
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    // One fixed envelope keeps transitions stable and leaves headroom for hops.
    for(const [name,animation] of this.animations){for(let step=0;step<=12;step++){this.sample(name,(animation.duration-.00001)*step/12);this.updateWorld();const bounds=this.getBounds();for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],bounds.min[axis]);max[axis]=Math.max(max[axis],bounds.max[axis]);}}}
    this.target=min.map((v,i)=>(v+max[i])/2);
    this.height=max[1]-min[1];this.width=max[0]-min[0];this.depth=max[2]-min[2];
    this.sample('Hello',0);this.updateWorld();
  }
  resetView(){this.yaw=.32;this.pitch=.035;this.zoom=1;}
  orbit(dx,dy){this.yaw+=dx*.009;this.pitch=Math.max(-.32,Math.min(.6,this.pitch+dy*.006));}
  render(name,time) {
    const gl=this.gl,dpr=Math.min(window.devicePixelRatio||1,2),width=Math.max(1,Math.round(canvas.clientWidth*dpr)),height=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    this.sample(name,time);this.updateWorld();
    const aspect=width/height,fov=.54,distance=Math.max(this.height/2,this.width/2/aspect)/Math.tan(fov/2)*1.15+this.depth*.45;
    const d=distance*this.zoom,eye=[this.target[0]+d*Math.sin(this.yaw)*Math.cos(this.pitch),this.target[1]+d*Math.sin(this.pitch),this.target[2]+d*Math.cos(this.yaw)*Math.cos(this.pitch)];
    const vp=multiply(perspective(fov,aspect,.02,Math.max(100,distance*6)),lookAt(eye,this.target));
    gl.useProgram(this.program);gl.uniformMatrix4fv(this.uniforms.uViewProjection,false,vp);gl.uniform3fv(this.uniforms.uCamera,eye);
    this.nodes.forEach(node=>{
      if(node.base.mesh===undefined)return;
      gl.uniformMatrix4fv(this.uniforms.uModel,false,node.world);
      for(const primitive of this.meshes[node.base.mesh]){
        gl.bindVertexArray(primitive.vao);gl.uniform4fv(this.uniforms.uColor,primitive.color);gl.uniform1f(this.uniforms.uRoughness,primitive.roughness);gl.uniform1f(this.uniforms.uMetallic,primitive.metallic);
        if(primitive.type!==undefined)gl.drawElements(gl.TRIANGLES,primitive.count,primitive.type,0);else gl.drawArrays(gl.TRIANGLES,0,primitive.count);
      }
    });
    gl.bindVertexArray(null);
    canvas.dataset.clip=name;canvas.dataset.time=Math.min(time,this.animations.get(name).duration).toFixed(3);
  }
}

async function loadGLB() {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'});
  if(!gl)throw new Error('WebGL 2 is unavailable.');
  const response=await fetch('../model/mascot.glb',{cache:'no-store'});
  if(!response.ok)throw new Error(`Model request failed (${response.status}).`);
  const buffer=await response.arrayBuffer(),view=new DataView(buffer);
  if(buffer.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw new Error('This is not a glTF 2.0 binary model.');
  let document,binary;
  for(let offset=12;offset<buffer.byteLength;){const length=view.getUint32(offset,true),type=view.getUint32(offset+4,true),chunk=buffer.slice(offset+8,offset+8+length);if(type===0x4e4f534a)document=JSON.parse(new TextDecoder().decode(chunk));if(type===0x004e4942)binary=chunk;offset+=8+length;}
  if(!document||!binary)throw new Error('The GLB is missing its scene or binary data.');
  if(document.extensionsRequired?.length)throw new Error('This preview cannot render required model extensions.');
  renderer=new GLBRenderer(gl,document,binary);
  ready=true;stage.classList.add('is-ready');playButton.disabled=false;$('reset-view').disabled=false;timeline.disabled=false;repeatCheckbox.disabled=false;timeline.max=renderer.animations.get(selected).duration;updateTimeline();
  announcePlayback();requestFrame();
  // Read-only diagnostics help hosts verify that this is genuine animated geometry.
  Object.defineProperty(window,'explorerPreview',{value:Object.freeze({get clip(){return selected;},get playing(){return playing;},get duration(){return renderer.animations.get(selected).duration;},get triangles(){return renderer.triangles;},get animations(){return [...renderer.animations.keys()];},get time(){return clipTime;},get yaw(){return renderer.yaw;},get repeat(){return repeat;}})});
  let pointer;
  canvas.addEventListener('pointerdown',event=>{pointer={id:event.pointerId,x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);canvas.classList.add('is-dragging');});
  canvas.addEventListener('pointermove',event=>{if(!pointer||event.pointerId!==pointer.id)return;renderer.orbit(event.clientX-pointer.x,event.clientY-pointer.y);pointer.x=event.clientX;pointer.y=event.clientY;requestFrame();});
  const release=()=>{pointer=null;canvas.classList.remove('is-dragging');};canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home',' '].includes(event.key)){event.preventDefault();if(event.key==='Home')renderer.resetView();else if(event.key===' ')setPlaying(!playing);else renderer.orbit(event.key==='ArrowLeft'?-8:event.key==='ArrowRight'?8:0,event.key==='ArrowUp'?-8:event.key==='ArrowDown'?8:0);requestFrame();}});
  new ResizeObserver(requestFrame).observe(stage);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();showFallback('The 3D graphics context was lost.');});
}
function showFallback(reason) {
  ready=false;fallback=true;playing=false;
  if(frame)cancelAnimationFrame(frame);frame=0;
  stage.classList.remove('is-ready');canvas.style.display='none';canvas.tabIndex=-1;$('static-mascot').src=`../posters/${selected.toLowerCase()}.png?v=20261001-3`;
  $('loading-label').textContent='Still preview';$('orbit-hint').textContent='Static mascot preview';playButton.disabled=true;$('reset-view').disabled=true;timeline.disabled=true;repeatCheckbox.disabled=true;updatePlaybackUI();
  status.textContent=`${reason} Showing a still pose instead. Choose a mood to see its still preview.`;
  console.warn('Explorer preview:',reason);
}
loadGLB().catch(error=>showFallback(error.message));
