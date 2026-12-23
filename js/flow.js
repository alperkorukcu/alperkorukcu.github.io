'use strict';

const flowMesh = (() => {
  const panel = $('#sculpture');
  const canvas = $('.knot');
  const grab = $('.grab');
  const xray = $('#xray');
  const remix = $('#remix');
  const { PI, sin, cos, hypot, exp } = Math;
  const tau = PI * 2;
  const paths = [
    t => [sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-sin(3*t)],
    t => [2.67*sin(t),1.68*sin(2*t),1.06*cos(t)],
    t => [(2.25+.54*cos(5*t))*cos(t),(2.25+.54*cos(5*t))*sin(t),.95*sin(5*t)]
  ];

  // Sweep a closed, twisted bundle along each curve. Bake contact shadows
  // once so the fragment shader can spend its time on light and flow.
  const rings = 312, sides = 48;
  function geometry(shape) {
    const path = paths[shape];
    const radius = [.693,.71,.535][shape];
    const verts = new Float32Array((rings+1)*(sides+1)*7);
    const centers = Array.from({length:52}, (_,i)=>path(tau*i/52));
    let offset = 0;
    for (let i=0; i<=rings; i++) {
      const t = tau*i/rings;
      const center = path(t);
      const next = path(t+.001);
      const [x,y,z] = path(t-.001).map((v,j)=>next[j]-v);
      const h = hypot(x,y), len = hypot(x,y,z);
      const U = [y/h,-x/h,0], V = [z*x/(h*len),z*y/(h*len),-h/len];
      for (let j=0; j<=sides; j++) {
        const angle = tau*j/sides-t+.35;
        const normal = U.map((u,k)=>u*cos(angle)+V[k]*sin(angle));
        const [nx,ny,nz] = normal;
        const px = center[0]+radius*nx;
        const py = center[1]+radius*ny;
        const pz = center[2]+radius*nz;
        let occlusion = 0;
        for (const c of centers) {
          const ax = c[0]-px, ay = c[1]-py, az = c[2]-pz;
          const d2 = ax*ax+ay*ay+az*az;
          const lit = ax*nx+ay*ny+az*nz;
          if (d2<9 && lit>0) occlusion+=lit*(1-d2/9)/(d2*d2+.05);
        }
        verts[offset++] = px; verts[offset++] = py; verts[offset++] = pz;
        verts[offset++] = nx; verts[offset++] = ny; verts[offset++] = nz;
        verts[offset++] = .21+.79*exp(-occlusion*.56);
      }
    }
    return verts;
  }

  // The terminal samples this same mesh before the solid filaments take over.
  const mesh = geometry(0);
  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 positionA;
    layout(location=1) in vec3 normalA;
    layout(location=2) in float lightA;
    layout(location=3) in vec3 positionB;
    layout(location=4) in vec3 normalB;
    layout(location=5) in float lightB;
    uniform vec3 spin;
    uniform float mixShape, clock, spread, zoom;
    out vec3 norm;
    out vec2 uv;
    out float depth, shade;
    mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    vec3 orbit(vec3 v) {
      v.yz=rotate(spin.x)*v.yz;
      v.xz=rotate(spin.y)*v.xz;
      v.xy=rotate(spin.z)*v.xy;
      return v;
    }
    void main() {
      uv=vec2(float(gl_VertexID/${sides+1})/${rings}.0,float(gl_VertexID%${sides+1})/${sides}.0);
      vec3 n=normalize(mix(normalA,normalB,mixShape));
      vec3 pos=mix(positionA,positionB,mixShape);
      float wave=sin(uv.x*18.84956-clock*2.7);
      pos += n*(.032*wave+spread*(.62+wave*.15));
      norm=orbit(n);
      pos=orbit(pos);
      shade=mix(lightA,lightB,mixShape);
      depth=pos.z;
      gl_Position=vec4((pos.xy+vec2(.04,-.075))*zoom/4.08, -pos.z*.15, 1.-pos.z*.025);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 norm;
    in vec2 uv;
    in float depth, shade;
    uniform float clock, scan, spread;
    out vec4 pixel;
    const float TAU = 6.28318530718;
    float band(float x, float width) {
      float d = abs(fract(x+.5)-.5);
      float aa=max(.00001,fwidth(x)*.62);
      return 1.-smoothstep(width-aa,width+aa,d);
    }
    void main(){
      vec3 n=normalize(norm);
      float ridge=uv.y*64.;
      float aa=1.-smoothstep(.19,.62,fwidth(ridge));
      float rib=sin(TAU*ridge);
      vec3 widthDir=normalize(dFdx(uv.y)*dFdx(norm)+dFdy(uv.y)*dFdy(norm)+vec3(.000001));
      vec3 fine=normalize(n+widthDir*rib*.37*aa);
      float fresnel=pow(1.-abs(n.z),2.6);
      float top=dot(n,normalize(vec3(-.2,.9,.45)));
      float gleam=pow(max(0.,dot(fine,normalize(vec3(-.52,.47,.74)))),19.);
      gleam+=.77*pow(max(0.,dot(fine,normalize(vec3(.82,.14,.59)))),26.);
      gleam+=.38*pow(max(0.,dot(fine,normalize(vec3(-.08,-.92,.38)))),34.);
      float groove=(.18*pow(.5+.5*cos(ridge*TAU),4.)+.11*rib)*aa;
      float lux=.75+.31*top+.07*depth+.18*fresnel;
      float strength=max(0.,lux*shade-groove);
      vec3 base=mix(vec3(.14,.013,.003),vec3(1.,.215,.024),clamp(strength*1.22,0.,1.));
      base+=vec3(.24,.163,.064)*pow(max(0.,strength),2.);
      base+=(vec3(1.,.71,.42)*gleam*.9+vec3(.65,.29,.12)*fresnel)*shade;
      float fiber=floor(ridge+.5);
      float phase=fract(sin(fiber*83.21)*837.17);
      float travel=fract(uv.x*3.-clock*(.32+.51*phase)+phase*3.);
      float pulse=pow(travel,15.)*band(ridge,.16)*aa;
      base+=vec3(1.,.75,.41)*pulse*1.14;
      float line=band(uv.y*26.,.048);
      float packets=band(uv.y*26.,.09)*pow(fract(uv.x*6.-clock*1.1+floor(uv.y*26.+.5)*.381),7.);
      float crossline=band(uv.x*64.,.025);
      vec3 wires=(vec3(.91,.34,.12)*line+vec3(.14,.28,.34)*crossline)*(.8+depth*.13);
      wires+=vec3(1.05,.95,.75)*packets*1.8;
      float xray=smoothstep(.0,.32,scan*1.35-uv.x*.8);
      float slash=1.-smoothstep(.0,.08,abs(scan*1.35-uv.x*.8-.14));
      float alpha=mix(1.,max(.0,line+.26*crossline+packets),xray);
      pixel=vec4(mix(base,wires,xray)+vec3(1.,.46,.1)*slash,alpha);
    }`;
  function renderer() {
    const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, text) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms = {};
    for (const key of ['spin','clock','mixShape','spread','zoom','scan']) uniforms[key]=gl.getUniformLocation(program,key);
    const buffers = [];
    function bind(shape, loc) {
      if (!buffers[shape]) {
        buffers[shape]=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,buffers[shape]);
        gl.bufferData(gl.ARRAY_BUFFER,shape===0?mesh:geometry(shape),gl.STATIC_DRAW);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[shape]);
      for(let i=0;i<3;i++) {
        gl.enableVertexAttribArray(i+loc);
        gl.vertexAttribPointer(i+loc,i===2?1:3,gl.FLOAT,false,28,i*12);
      }
    }
    const indices = new Uint16Array(rings*sides*6);
    let at = 0;
    for(let i=0;i<rings;i++) for(let j=0;j<sides;j++) {
      const a=i*(sides+1)+j, b=a+sides+1;
      indices.set([a,a+1,b,b,a+1,b+1],at);
      at+=6;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const resize = () => {
      const size = clamp(Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.8)),300,1120);
      if(canvas.width!==size) {
        canvas.width=canvas.height=size;
        gl.viewport(0,0,size,size);
      }
      motion.request();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    return ({from,to,morph,x,y,z,time,wire,spread,zoom}) => {
      bind(from,0); bind(to,3);
      gl.uniform3f(uniforms.spin,x,y,z);
      gl.uniform1f(uniforms.mixShape,morph);
      gl.uniform1f(uniforms.clock,time);
      gl.uniform1f(uniforms.scan,wire);
      gl.uniform1f(uniforms.spread,spread);
      gl.uniform1f(uniforms.zoom,zoom);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(wire>.001) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        gl.cullFace(gl.BACK);
      } else {
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
      }
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    };
  }

  // CPU path for browsers without WebGL. Retain the poster until interaction.
  function fallback() {
    const spare = document.createElement('canvas');
    spare.className = 'knot';
    spare.setAttribute('aria-hidden','true');
    spare.width=spare.height=780;
    canvas.replaceWith(spare);
    const ctx = spare.getContext('2d');
    return ({from,to,morph,x,y,z,time,wire,zoom})=>{
      const showing = wire>.1 || to!==0 || dragged;
      spare.style.opacity = showing?1:0;
      $('.model img').style.opacity = showing?0:1;
      if (!showing) return;
      ctx.clearRect(0,0,780,780);
      const lines = Array.from({length:28},()=>new Path2D());
      for(let i=0;i<=200;i++) {
        const t=tau*i/200;
        const a=paths[from](t), b=paths[to](t);
        const point=a.map((v,j)=>v+(b[j]-v)*morph);
        lines.forEach((line,j)=>{
          const s=tau*j/28;
          let [u,v,w]=point;
          u+=.65*cos(s)*cos(t);
          v+=.65*cos(s)*sin(t);
          w+=.65*sin(s);
          [v,w]=[v*cos(x)-w*sin(x),w*cos(x)+v*sin(x)];
          u=u*cos(y)-w*sin(y);
          line.lineTo(390+(u*cos(z)-v*sin(z))*94*zoom,390-(u*sin(z)+v*cos(z))*94*zoom);
        });
      }
      for(const [j,line] of lines.entries()) {
        ctx.setLineDash([]);
        ctx.lineWidth=wire>.1?1.4:3;
        ctx.strokeStyle=wire>.1?'#ff8b49ad':'#ff611e';
        ctx.stroke(line);
        ctx.strokeStyle='#ffe0b6';ctx.setLineDash([12,90+j*8]);ctx.lineDashOffset=-time*90;
        ctx.stroke(line);
      }
    };
  }

  let draw;
  try { draw = renderer(); } catch(error) { console.warn(error); }
  draw ||= fallback();
  let drag = null, dragged = false, vx=0, vy=0, rx=0, ry=0;
  let px=0, py=0, tx=0, ty=0, scroll=0;
  let from=0,to=0,transition=1,wire=0,inspect=false;
  function change() {
    if (transition<.5) return;
    from=to;
    to=(to+1)%paths.length;
    transition=0;
    vx=0; vy=0; rx=0; ry=0;
    motion.request();
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    panel.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    draw=renderer() || fallback();
    motion.request();
  });
  for (const el of [grab,xray,remix,$('.drag-hint')]) el.hidden=false;
  document.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch') return;
    tx=(e.clientX/innerWidth-.5)*.68;
    ty=(e.clientY/innerHeight-.5)*.5;
  },{passive:true});
  grab.addEventListener('pointerdown', e=>{
    if(!e.isPrimary || e.button!==0) return;
    grab.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,distance:0,stamp:e.timeStamp};
    vx=vy=0;
  });
  grab.addEventListener('pointermove', e=>{
    if(!drag||!e.isPrimary)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    const dt=Math.max(.009,(e.timeStamp-drag.stamp)/1000);
    drag.x=e.clientX;drag.y=e.clientY;drag.stamp=e.timeStamp;
    drag.distance+=hypot(dx,dy);
    if (drag.distance<5) return;
    dragged=true;
    const k=4/grab.clientWidth;
    rx+=dy*k; ry-=dx*k;
    vx=clamp(dy*k/dt,-7,7);
    vy=clamp(-dx*k/dt,-7,7);
    motion.request();
  });
  grab.addEventListener('pointerup',e=>{
    if (!drag) return;
    if (drag.distance<5) change();
    if(e.timeStamp-drag.stamp>80) vx=vy=0;
    drag=null;
  });
  grab.addEventListener('pointercancel',()=>{drag=null;vx=vy=0;});
  grab.addEventListener('click',e=>{ if(e.detail===0)change(); });
  grab.addEventListener('keydown',e=>{
    if(!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    dragged=true;
    ry+=e.key==='ArrowRight'?-.27:e.key==='ArrowLeft'?.27:0;
    rx+=e.key==='ArrowUp'?-.27:e.key==='ArrowDown'?.27:0;
    motion.request();
  });
  remix.addEventListener('click',change);
  xray.addEventListener('click',()=>{
    inspect=!inspect;
    panel.classList.toggle('x-ray',inspect);
    xray.setAttribute('aria-pressed',inspect);
    motion.request();
  });

  const fromTerminal = $('#boot').open;
  motion.register(panel,(time,dt,moving)=>{
    if (!moving) {
      vx=vy=px=py=scroll=0; transition=1; wire=Number(inspect);
    } else {
      transition=Math.min(1,transition+dt*1.04);
      wire=clamp(wire+(inspect?1:-1)*dt*1.35);
      px=ease(px,tx,dt);py=ease(py,ty,dt);
      scroll=ease(scroll,clamp(-panel.getBoundingClientRect().top/panel.clientHeight),dt);
      if (!drag) {
        rx+=vx*dt; ry+=vy*dt;
        vx*=exp(-dt*2.7);vy*=exp(-dt*2.7);
      }
    }
    const progress=transition*transition*(3-2*transition);
    const burst=sin(progress*PI);
    const intro=moving&&!fromTerminal?Math.max(0,1-time/1.6)**3:0;
    const t=time;
    draw({from,to,morph:progress,time:t,wire,
      x:.07+rx+py+.24*sin(t*.71)-intro*.84,
      y:.325+ry-px+.27*sin(t*.48)+scroll*1.38+intro*1.75,
      z:.91+.30*sin(t*.43)+burst*.69-scroll*.5-intro*1.05,
      zoom:.921-.23*intro-.09*burst-.11*scroll,
      spread:.42*intro+.32*burst});
    panel.classList.add('ready');
  });
  return {mesh,rings,sides};
})();
