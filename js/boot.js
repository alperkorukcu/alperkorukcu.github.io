'use strict';

(() => {
  const dialog = $('#boot');
  const replay = $('#replay');
  if (!dialog.showModal) return;
  const screen = $('.boot-screen');
  const count = $('.boot-number span');
  const bar = $('.track i');
  const rows = [...dialog.querySelectorAll('.log p')];
  const stages = [...dialog.querySelectorAll('.phases span')];
  const blades = [...dialog.querySelectorAll('.shutters i')];
  const canvas = $('.plot canvas');
  const beam = $('.scan-beam');
  const ctx = canvas.getContext('2d');
  const {sin, cos, abs, PI} = Math;
  const smooth = n => { n=clamp(n); return n*n*(3-2*n); };
  const starts = [0,.48,.86,1.21,1.57,1.94];
  const ready = 2.26, open = 2.63, end = 3.46;
  let frame, timeout, origin, size, renderCloud, lastCloud;

  // Project a sparse sampling of the same Y as the hero. This geometry is
  // only created if the terminal plays, and is shared by subsequent replays.
  function pointCloud({glyphs,spans}) {
    const points=[];
    const step=.065;
    function put(x,y,z,light) {
      points.push([x,y,z,light,Math.random()]);
    }
    for(let y=-3.1;y<3.06;y+=step) {
      const row=spans(glyphs[0],y);
      for(let j=0;j<row.length;j+=2){
        for(let x=row[j];x<row[j+1];x+=step)put(x,y,1,.6+.28*sin(x*.93+y*.85));
      }
    }
    const edge=glyphs[0][0];
    for(let i=0;i<edge.length;i++){
      const [x,y,nx,ny]=edge[i], [u,v]=edge[(i+1)%edge.length];
      const n=Math.ceil(Math.hypot(u-x,v-y)/step);
      for(let k=0;k<n;k++)for(let j=0;j<13;j++){
        put(x+(u-x)*k/n,y+(v-y)*k/n,j*.151-.91,.41+.32*ny+.18*nx);
      }
    }
    const palette=['#962611','#de310b','#f64a0d','#ff5e0d','#ff7219','#ff9d3e','#ffce7e','#fff4ca'];
    return time => {
      const wind=(1-clamp(time/ready))**2;
      const x=.21-wind*1.08,y=.41+wind*3.1,z=.075-wind*1.36;
      const sx=sin(x),cx=cos(x),sy=sin(y),cy=cos(y),sz=sin(z),cz=cos(z);
      const scan=clamp((time-.5)/1.63);
      const scanY=size*(.25+scan);
      const heat=sin(PI*clamp((time-ready)/.39));
      beam.style.transform='translateY('+scan*size+'px)';
      beam.style.opacity=clamp(12*Math.min(scan,1-scan));
      ctx.clearRect(0,0,size*1.5,size*1.5);
      ctx.globalCompositeOperation='lighter';
      const unit=Math.max(.84,size/365);
      const pixel=unit*(1.54+.34*heat);
      const scale=size*(.132-.031*wind+.005*heat);
      const center=size*.75;
      for(let i=0;i<points.length;i++){
        const [vx,v0,v1,light,r]=points[i];
        const loose=1-smooth((time-r*.54-(3.06-v0)*.153+.14)/.73);
        if(loose>.82 && r>.28)continue;
        const vy=v0*cx-v1*sx,vz=v0*sx+v1*cx;
        const rx=vx*cy-vz*sy,depth=vx*sy+vz*cy;
        const zoom=scale/(1-depth*.021);
        let a=center+(rx*cz-vy*sz)*zoom;
        let b=center-(rx*sz+vy*cz)*zoom;
        const highlight=Math.max(0,1-abs(b-scanY)/(size*.05));
        if(loose>0) {
          a+=loose*size*((i%2?1:-1)*(.46+r+.12*sin(v0*5-time*4)));
          b+=loose*(size*(.15+.019*(i%64))-b);
        }
        if(heat && i%18<3)a+=heat*sin(v0*5)*size*.056;
        const spark=(i+Math.floor(time*43))%67===0;
        const energy=clamp(light+.55*highlight+.2*heat+(spark?.48:0));
        ctx.fillStyle=palette[Math.floor(energy*7)];
        ctx.globalAlpha=clamp((.59+.5*energy+.33*highlight)*(1-loose*.74));
        const dot=pixel*(spark?1.58:1);
        ctx.fillRect(a,b,dot+loose*unit*(3+15*r),dot);
      }
      ctx.globalAlpha=1;
    };
  }

  function resize() {
    if (!dialog.open) return;
    lastCloud=-1;
    size = canvas.parentElement.clientWidth;
    const ratio = Math.min(1.7,devicePixelRatio,1400/(size*1.5));
    canvas.width=canvas.height=Math.round(size*1.5*ratio);
    ctx?.setTransform(ratio,0,0,ratio,0,0);
  }

  function terminal(t) {
    const p = clamp(t/ready);
    const value = Math.floor(100*p);
    count.textContent = String(value).padStart(3,'0');
    bar.style.transform = 'scaleX('+p+')';
    stages.forEach((stage,i)=>stage.classList.toggle('on',t>=starts[[0,2,4,5][i]]));
    rows.forEach((row,i)=>{
      const part = clamp((t-starts[i])/(i===0?.42:.24));
      const length = row.textContent.length;
      const pos = Math.floor(part*length);
      const writing = t>=starts[i] && t<(starts[i+1]??open);
      row.style.visibility = t>=starts[i]?'visible':'hidden';
      row.classList.toggle('typing',writing);
      if (writing) row.style.setProperty('--cursor',pos/length*100+'%');
      row.style.clipPath = part<1?'inset(0 calc('+(100-100*pos/length)+'% - .6em) 0 0)':'none';
    });
    dialog.classList.toggle('locked',t>=ready);
    const kick = sin(PI*clamp((t-ready)/.32));
    const offset = Math.round(sin(Math.floor(t*27)*3.54)*kick*11);
    screen.style.textShadow = kick ? offset+'px 0 #ff460895, '+(-offset)+'px 2px #ffc26190':'';
    screen.style.opacity = 1-smooth((t-open+.14)/.14);
    if (t-lastCloud>=1/32) {
      renderCloud?.(t);
      lastCloud=t;
    }
  }

  function tick(now) {
    if (!dialog.open) return;
    const t = Math.max(0,(now-origin)/1000);
    if (t>=end || !motion.active || document.hidden) { dialog.close(); return; }
    if(t<open) terminal(t);
    else {
      if (!dialog.classList.contains('revealing')) {
        screen.style.opacity=0;
        dialog.classList.add('revealing');
        dialog.dispatchEvent(new Event('reveal'));
      }
      blades.forEach((blade,i)=>{
        const delay=(abs(i-4.5)-.5)*.053;
        const shift=smooth((t-open-delay)/.60);
        blade.style.transform='translate3d('+(i%2?1:-1)*shift*101+'%,0,0)';
      });
    }
    frame=requestAnimationFrame(tick);
  }

  function stop() {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    dialog.classList.remove('locked','revealing');
    for(const blade of blades) blade.style.transform='';
    canvas.width=canvas.height=1;
  }
  function play() {
    stop();
    if (!dialog.open) {
      replay.focus({preventScroll:true});
      dialog.showModal();
    }
    timeout=setTimeout(()=>dialog.close(),4400);
    resize();
    if (ctx && typeof initials!=='undefined') renderCloud ||= pointCloud(initials);
    origin=performance.now();
    tick(origin);
  }
  dialog.addEventListener('close',()=>{ if(!dialog.open) stop(); });
  dialog.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('wheel',()=>dialog.close(),{passive:true});
  dialog.addEventListener('touchmove',e=>{ if(e.touches.length===1)dialog.close(); },{passive:true});
  dialog.addEventListener('keydown',e=>{
    if (['Escape',' ','Enter','ArrowDown','PageDown'].includes(e.key)) {
      e.preventDefault();
      dialog.close();
    }
  });
  const skip=()=>{ if(dialog.open) dialog.close(); };
  window.addEventListener('pagehide',skip);
  window.addEventListener('hashchange',skip);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden)skip(); });
  reducedMotion.addEventListener('change',skip);
  window.addEventListener('resize',resize);
  replay.addEventListener('click',()=>{ if(motion.active) play(); });
  replay.hidden=false;
  if (dialog.open) {
    if (scrollY || !motion.active || document.hidden || location.hash) skip();
    else play();
  }
})();
