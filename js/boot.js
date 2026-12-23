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
  let frame, timeout, origin, size, renderCloud;

  // Project the same tube, normals and occlusion as flow.js. Packets fly in
  // on horizontal lanes, then settle onto their vertices in ring order.
  function pointCloud({mesh, rings, sides}) {
    const stride = sides+1;
    const spread = Float32Array.from({length:rings*stride}, () => Math.random());
    const palette = ['#97200b','#e2360b','#f64a0d','#ff5e0d','#ff7219','#ff9d3e','#ffce7e','#fff4ca'];
    return time => {
      const wind = (1-clamp(time/ready))**2;
      const x = .07-wind*1.08, y = .325+wind*3.1, z = .91-wind*1.36;
      const sx=sin(x), cx=cos(x), sy=sin(y), cy=cos(y), sz=sin(z), cz=cos(z);
      const scan = clamp((time-.5)/1.63);
      const scanY = size*(.25+scan);
      const heat = sin(PI*clamp((time-ready)/.39));
      beam.style.transform = 'translateY('+scan*size+'px)';
      beam.style.opacity = clamp(12*Math.min(scan,1-scan));
      ctx.clearRect(0,0,size*1.5,size*1.5);
      ctx.globalCompositeOperation = 'lighter';
      const unit = Math.max(1,size/390);
      const pixel = unit*(1.42+.4*heat);
      const scale = size*(.133-.031*wind+.005*heat);
      const center = size*.75;
      const small = size<320;
      for(let i=0;i<rings;i++) {
        const u = i/rings;
        const pulse = (u*6-time*1.55+6)%1;
        const wave = cos(u*PI*12-time*5);
        // An interleaved sweep builds all three lobes together.
        const arrival = (u*3)%1;
        for(let j=0;j<sides;j+=small?2:1) {
          const index = i*stride+j, k = index*7, r = spread[index];
          const loose = 1-smooth((time-r*.54-arrival*.96+.14)/.73);
          if (loose>.82 && r>.28) continue;
          const vx=mesh[k], vy=mesh[k+1]*cx-mesh[k+2]*sx, vz=mesh[k+1]*sx+mesh[k+2]*cx;
          const rx=vx*cy-vz*sy, depth=vx*sy+vz*cy;
          const zoom=scale/(1-depth*.025);
          let a=center+(rx*cz-vy*sz+.04)*zoom;
          let b=center-(rx*sz+vy*cz-.075)*zoom;
          const ny=mesh[k+4]*cx-mesh[k+5]*sx, nz=mesh[k+4]*sx+mesh[k+5]*cx;
          const front=mesh[k+3]*sy+nz*cy;
          if(front<-.05 && loose<.01 && j%4) continue;
          const light=mesh[k+6]*(.52+.39*front+.23*ny+.10*wave);
          const beamDist=abs(b-scanY)/size;
          const highlight=beamDist<.042 ? 1-beamDist/.042 : 0;
          const spark=pulse<.086 && j%6===0;
          if(loose>0) {
            a+=loose*size*((index%2?1:-1)*(.46+r+.15*wave));
            b+=loose*(size*(.15+.019*(index%64))-b);
          }
          if(heat && i%18<3) a+=heat*wave*size*.056;
          const energy=clamp(light+.55*highlight+.22*heat+(spark?.48:0));
          ctx.fillStyle=palette[Math.floor(energy*7)];
          ctx.globalAlpha=clamp((.56+.61*energy+.32*highlight)*(front<-.05?.32:1)*(1-loose*.76));
          const dot=pixel*(spark?1.65:1);
          ctx.fillRect(a,b,dot+loose*unit*(3+15*r),dot);
        }
      }
      ctx.globalAlpha=1;
    };
  }

  function resize() {
    if (!dialog.open) return;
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
    renderCloud?.(t);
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
    if (ctx && typeof flowMesh!=='undefined') renderCloud ||= pointCloud(flowMesh);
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
