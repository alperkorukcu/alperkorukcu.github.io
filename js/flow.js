'use strict';

// The terminal and the sculpture use the same rounded, custom letterforms.
const initials = (() => {
  const panel=$('#sculpture'), grab=$('.grab'), xray=$('#xray'), next=$('#remix');
  let canvas=$('.knot');
  const {sin,cos,hypot,PI,abs}=Math;
  const letters='YAK', count=13, gap=.151;
  const outlines=[
    [[[-3.4,3.06],[-1.27,3.06],[0,.64],[1.27,3.06],[3.4,3.06],[1,-.68],[1,-3.12],[-1,-3.12],[-1,-.68]]],
    [[[-3.34,-3.05],[-1.17,3.16],[1.17,3.16],[3.34,-3.05],[1.37,-3.05],[1.01,-1.98],[-1.01,-1.98],[-1.37,-3.05]],
     [[-.73,-.6],[.73,-.6],[0,1.66]]],
    [[[-2.91,3.08],[-1,3.08],[-1,.73],[.94,3.08],[3.24,3.08],[.64,.15],[3.33,-3.08],[.94,-3.08],[-1,-.68],[-1,-3.08],[-2.91,-3.08]]]
  ];
  function roundCorners(path) {
    const points=[];
    for (const [i,[x,y]] of path.entries()) {
      const unit=([a,b])=>{
        const length=hypot(a-x,b-y);
        return [(a-x)/length,(b-y)/length];
      };
      const a=unit(path[(i+path.length-1)%path.length]);
      const b=unit(path[(i+1)%path.length]);
      const radius=path.length===3?.18:.245;
      for(let j=0;j<=7;j++){
        const t=j/7, u=1-t;
        const dx=t*b[0]-u*a[0],dy=t*b[1]-u*a[1],len=hypot(dx,dy);
        points.push([x+(u*u*a[0]+t*t*b[0])*radius,y+(u*u*a[1]+t*t*b[1])*radius,-dy/len,dx/len]);
      }
    }
    return points;
  }
  const glyphs=outlines.map(loops=>loops.map(roundCorners));
  // Even-odd horizontal spans handle both the fork in the Y and the A's counter.
  function spans(loops,y) {
    const xs=[];
    for(const loop of loops){
      for(let i=0;i<loop.length;i++){
        const [x0,y0]=loop[i], [x1,y1]=loop[(i+1)%loop.length];
        if((y0>y)!==(y1>y)) xs.push(x0+(x1-x0)*(y-y0)/(y1-y0));
      }
    }
    return xs.sort((a,b)=>a-b);
  }
  function geometry(loops) {
    const data=[], indices=[];
    const vertex=(x,y,z,nx,ny,nz,u)=>data.push(x,y,z,nx,ny,nz,u);
    function quad(a,b,c,d){ indices.push(a,b,c,a,c,d); }
    // One thin, chamfered plate is instanced through the depth of a letter.
    const inset=.052;
    const faces=loops.map(loop=>loop.map(([x,y,nx,ny])=>[x-inset*nx,y-inset*ny]));
    for(const loop of loops){
      let length=0;
      for(let i=0;i<=loop.length;i++){
        const [x,y,nx,ny]=loop[i%loop.length];
        if(i) length+=hypot(x-loop[i-1][0],y-loop[i-1][1]);
        const start=data.length/7;
        for(const [d,z,a] of [[inset,-.069,-1],[.014,-.055,-.5],[0,-.021,0],[0,.021,0],[.014,.055,.5],[inset,.069,1]]){
          const c=cos(a*PI/2);
          vertex(x-nx*d,y-ny*d,z,nx*c,ny*c,sin(a*PI/2),length);
        }
        if(i) for(let j=start;j<start+5;j++) quad(j-6,j,j+1,j-5);
      }
    }
    const rows=[...new Set(faces.flat().map(p=>p[1]))].sort((a,b)=>a-b);
    for(let i=1;i<rows.length;i++){
      const lo=rows[i-1],hi=rows[i],epsilon=(hi-lo)*.00001;
      const a=spans(faces,lo+epsilon), b=spans(faces,hi-epsilon);
      for(let j=0;j<a.length;j+=2){
        for(const side of [-1,1]){
          const start=data.length/7;
          for(const [x,y] of [[a[j],lo],[a[j+1],lo],[b[j+1],hi],[b[j],hi]])
            vertex(x,y,.069*side,0,0,side,-1);
          quad(start,start+1,start+2,start+3);
        }
      }
    }
    return {vertices:new Float32Array(data),indices:new Uint16Array(indices)};
  }

  const vertex=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in float distanceAlong;
    uniform vec3 spin;
    uniform float phase, incoming, zoom;
    out vec3 norm,local;
    out float depth,layer,edge;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      layer=float(gl_InstanceID)/${count-1}.0;
      float p=smoothstep(.0,.72,phase-.28*layer);
      float turn=p-incoming;
      float scale=max(0.,cos(3.141593*turn));
      if(scale<.001){gl_Position=vec4(3.,3.,3.,1.);return;}
      local=point;
      edge=distanceAlong;
      vec3 v=point;
      vec3 n=normal;
      float lift=1.-scale;
      v.xy*=vec2(scale,.99-.17*lift);
      v.z+=(layer-.5)*${gap*count}*(1.+lift*.78);
      mat2 rx=rot(spin.x), ry=rot(spin.y+turn*2.85), rz=rot(spin.z+turn*.28);
      v.yz=rx*v.yz; v.xz=ry*v.xz; v.xy=rz*v.xy;
      n.yz=rx*n.yz; n.xz=ry*n.xz; n.xy=rz*n.xy;
      norm=n;depth=v.z;
      gl_Position=vec4(v.xy*zoom/4.14,-v.z*.14,1.-v.z*.021);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec3 norm,local;
    in float depth,layer,edge;
    uniform float clock,wire;
    out vec4 pixel;
    float band(float a,float size){
      float aa=max(.00001,fwidth(a)*.59);
      return 1.-smoothstep(size-aa,size+aa,abs(fract(a+.5)-.5));
    }
    void main(){
      vec3 n=normalize(norm);
      float face=1.-step(0.,edge);
      float top=dot(n,normalize(vec3(-.2,.9,.45)));
      float gleam=pow(max(0.,dot(n,normalize(vec3(-.48,.5,.75)))),15.);
      gleam+=.86*pow(max(0.,dot(n,normalize(vec3(.8,.16,.58)))),18.);
      float stripe=local.x*.72+local.y*.37+depth*.52;
      float fresnel=pow(1.-abs(n.z),2.6);

      float highlight=.5+.5*sin(stripe+clock*.92);
      float v=.49+.32*top+.043*local.y+.11*layer+.075*depth+.18*fresnel+.13*highlight;
      v*=.59+.41*max(layer,abs(local.z)/.069);
      // Use the explicit color ramp. Metal can drop the red term when mix
      // with a 1.0 endpoint is combined with the highlights below.
      vec3 base=vec3(.36,.028,.001)+vec3(.64,.204,.012)*clamp(v*1.14,0.,1.);
      base+=vec3(.32,.147,.05)*pow(max(0.,v),2.);
      base+=(vec3(1.,.68,.37)*gleam*.78+vec3(.6,.23,.09)*fresnel);
      float ray=fract(edge*.21+clock*.42+layer*7.1);
      base+=vec3(.67,.47,.23)*pow(ray,8.)*(1.-face);
      float grooves=(local.x*.85-local.y*.52)*10.;
      float glint=pow(.5+.5*sin(stripe-clock*1.21),6.);
      base+=face*(vec3(.18,.16,.066)*glint-.067*band(grooves,.13));
      base+=face*vec3(.55,.38,.16)*band(grooves,.09)*pow(fract(stripe*.34-clock*.54+floor(grooves+.5)*.381),19.);
      if(wire<.001){pixel=vec4(base,1.);return;}
      float grid=band(local.y*4.,.026)+band(local.x*4.,.026);
      float lines=mix(band(local.z*7.,.1),grid*.19,face);
      float alpha=min(1.,lines+.02);
      vec3 scan=vec3(1.,.3+.38*layer,.1)*lines+vec3(.008,.002,.001);
      pixel=mix(vec4(base,1.),vec4(scan,alpha),wire);
    }`;
  function renderer(){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
    if(!gl) return null;
    const program=gl.createProgram();
    function attach(type,text){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,text);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms={};
    for(const key of ['spin','clock','phase','incoming','zoom','wire']) uniforms[key]=gl.getUniformLocation(program,key);
    const shapes=[];
    function upload(i){
      const {vertices,indices}=geometry(glyphs[i]);
      const vao=gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      for(let j=0;j<3;j++){
        gl.enableVertexAttribArray(j);
        gl.vertexAttribPointer(j,j===2?1:3,gl.FLOAT,false,28,j*12);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      return {vao,length:indices.length};
    }
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    return ({from,to,phase,x,y,z,time,wire,zoom})=>{
      const size=clamp(Math.round(width*Math.min(devicePixelRatio,1.55)),260,1000);
      if(canvas.width!==size || canvas.height!==size){
        canvas.width=canvas.height=size;
        gl.viewport(0,0,size,size);
      }
      gl.uniform3f(uniforms.spin,x,y,z);
      gl.uniform1f(uniforms.clock,time);
      gl.uniform1f(uniforms.phase,phase);
      gl.uniform1f(uniforms.wire,wire);
      gl.uniform1f(uniforms.zoom,zoom);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(wire>.01){ gl.enable(gl.BLEND);gl.disable(gl.DEPTH_TEST); }
      else { gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST); }
      function paint(i,incoming){
        const {vao,length}=shapes[i] ||= upload(i);
        gl.bindVertexArray(vao);
        gl.uniform1f(uniforms.incoming,incoming);
        gl.drawElementsInstanced(gl.TRIANGLES,length,gl.UNSIGNED_SHORT,0,count);
      }
      if(phase<1) paint(from,0);
      if(phase>0) paint(to,1);
    };
  }

  // Canvas 2D fallback projects the same plates if WebGL is unavailable.
  function fallback() {
    const spare=canvas.cloneNode(false);
    canvas.replaceWith(spare);
    canvas=spare;
    const ctx=canvas.getContext('2d');
    if(!ctx)return null;
    const paths=glyphs.map(loops=>{
      const path=new Path2D();
      for(const loop of loops){
        path.moveTo(loop[0][0],loop[0][1]);
        for(const [x,y] of loop)path.lineTo(x,y);
        path.closePath();
      }
      return path;
    });
    const face=ctx.createLinearGradient(-3,3,2,-3);
    [[0,'#ffb255'],[.22,'#ff6c14'],[.63,'#ff8b23'],[1,'#fa4205']].forEach(([p,c])=>face.addColorStop(p,c));
    return ({from,to,phase,x,y,z,wire,zoom})=>{
      const size=clamp(Math.round(width*Math.min(devicePixelRatio,1.4)),260,940);
      if(canvas.width!==size || canvas.height!==size)canvas.width=canvas.height=size;
      const k=size*zoom/8.28;
      ctx.resetTransform();ctx.clearRect(0,0,size,size);
      for(let j=0;j<count;j++){
        const i=cos(x)*cos(y)<0?count-j-1:j, layer=i/(count-1);
        const t=clamp((phase-.28*layer)/.72), p=t*t*(3-2*t);
        const turn=p<.5?p:p-1;
        const squeeze=cos(turn*PI);
        const depth=(layer-.5)*gap*count*(1+(1-squeeze)*.78);
        const a=y+turn*2.85, b=z+turn*.28;
        ctx.setTransform(k,0,0,-k,size/2,size/2);
        ctx.rotate(b);
        ctx.transform(cos(a),0,-sin(a)*sin(x),cos(x),-depth*cos(x)*sin(a),-depth*sin(x));
        ctx.scale(squeeze,1-.17*(1-squeeze));
        const path=paths[p<.5?from:to];
        ctx.lineWidth=wire>.5?.022:.046;
        ctx.strokeStyle=j===count-1?'#ffc278':'#ff922f';
        ctx.fillStyle=j===count-1?face:'hsl(16 100% '+(29+j*1.3)+'%)';
        if(wire<.5)ctx.fill(path,'evenodd');
        ctx.stroke(path);
      }
    };
  }

  let width=0, draw, dirty=true, lost=false;
  let from=0,to=0,phase=1,wire=0,inspect=false;
  let drag=null, rx=0,ry=0,vx=0,vy=0;
  let auto=6, due=2.45, last=-1;
  const wake=()=>motion.request(panel);
  const mark=()=>{
    panel.dataset.letter=letters[to];
    grab.setAttribute('aria-label','3D '+letters[to]+'. Show '+letters[(to+1)%3]+'. Drag or use arrow keys to rotate.');
  };
  function change(manual=true) {
    if(manual) auto=0;
    from=to;
    to=(to+1)%letters.length;
    phase=motion.active?0:1;
    vx=vy=rx=ry=0;
    mark();
    dirty=true;
    wake();
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();lost=true;panel.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;draw=null;dirty=true;wake();
  });
  new ResizeObserver(()=>{
    width=grab.clientWidth*1.2;
    dirty=true;
    wake();
  }).observe(grab);
  grab.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0) return;
    grab.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,distance:0,stamp:e.timeStamp};
    vx=vy=0;
  });
  grab.addEventListener('pointermove',e=>{
    if(!drag||!e.isPrimary)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    const dt=Math.max(.009,(e.timeStamp-drag.stamp)/1000);
    drag.x=e.clientX;drag.y=e.clientY;drag.stamp=e.timeStamp;
    drag.distance+=hypot(dx,dy);
    if(drag.distance<5)return;
    auto=0;
    const k=4/grab.clientWidth;
    rx+=dy*k; ry-=dx*k;
    vx=clamp(dy*k/dt,-6,6);
    vy=clamp(-dx*k/dt,-6,6);
    dirty=true; wake();
  });
  grab.addEventListener('pointerup',e=>{
    if(!drag || !e.isPrimary)return;
    if(drag.distance<5)change();
    if(e.timeStamp-drag.stamp>80)vx=vy=0;
    drag=null;
    wake();
  });
  grab.addEventListener('pointercancel',()=>{drag=null;vx=vy=0;});
  grab.addEventListener('click',e=>{ if(e.detail===0)change(); });
  grab.addEventListener('keydown',e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    auto=0;
    ry+=e.key==='ArrowRight'?-.27:e.key==='ArrowLeft'?.27:0;
    rx+=e.key==='ArrowUp'?-.27:e.key==='ArrowDown'?.27:0;
    dirty=true;wake();
  });
  next.addEventListener('click',()=>change());
  xray.addEventListener('click',()=>{
    auto=0;inspect=!inspect;
    panel.classList.toggle('x-ray',inspect);
    xray.setAttribute('aria-pressed',inspect);
    dirty=true;wake();
  });

  motion.register(panel,(time,dt,moving)=>{
    if(lost)return false;
    if(!draw) {
      width=canvas.clientWidth;
      try { draw=renderer(); } catch(error) { console.warn(error); }
      draw ||= fallback();
      if(!draw)return false;
      $('.model img').alt='';
      for(const el of [grab,xray,next,$('.drag-hint')])el.hidden=false;
      mark();
    }
    if(!moving) {
      vx=vy=0; phase=1; wire=Number(inspect);
    } else {
      if(auto && time>=due && !drag) {
        due=time+2.45;auto--;
        change(false);
      }
      phase=Math.min(1,phase+dt/.78);
      wire=clamp(wire+(inspect?1:-1)*dt*2.5);
      if(!drag) {
        rx+=vx*dt; ry+=vy*dt;
        vx*=Math.exp(-dt*4);vy*=Math.exp(-dt*4);
      }
    }
    const running=moving && (auto>0 || phase<1 || wire!==Number(inspect) || (!drag && abs(vx)+abs(vy)>.006));
    if(running && !dirty && time-last<1/48)return;
    dirty=false;
    last=time;
    const swing=auto?.1:0;
    const intro=moving?Math.max(0,1-time/1.05)**3:0;
    draw({from,to,phase,time,wire,
      x:.21+rx+swing*sin(time*1.6)+intro*.34,
      y:.41+ry+swing*sin(time*1.32)+intro*.65,
      z:.075+swing*.42*sin(time*.85)-intro*.32,
      zoom:.915-.07*sin(PI*phase)-intro*.16});
    panel.classList.add('ready');
    if(panel.dataset.playing!==String(running))panel.dataset.playing=String(running);
    return running;
  });
  return {glyphs,spans};
})();
