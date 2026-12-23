'use strict';

(() => {
  const all = selector => Array.from(document.querySelectorAll(selector));
  const {sin,cos,PI,exp,abs} = Math;
  const tau = PI*2;
  const random = i => {
    const n = Math.sin(i*127.1+311.7)*43758.5453;
    return n-Math.floor(n);
  };

  function canvasView(element, render) {
    const ctx = element.getContext('2d');
    if (!ctx) return;
    let width, height, last = -1, dirty=true;
    new ResizeObserver(()=>{
      dirty=true;
      motion.request(element);
    }).observe(element);
    // Defer backing-store allocation until the canvas actually enters view.
    const size = () => {
      dirty=false;
      width=element.clientWidth; height=element.clientHeight;
      const ratio=Math.min(element.classList.contains("signal")?1.25:1.6,devicePixelRatio,1850/width);
      element.width=Math.round(width*ratio);
      element.height=Math.round(height*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      last=-1;
    };
    motion.register(element,(time,dt,moving)=>{
      if (dirty) size();
      if (moving && time-last<1/32) return;
      last=time;
      ctx.clearRect(0,0,width,height);
      return render(ctx,width,height,moving?time:0,moving);
    });
  }

  // Packets move along a family of curves. A pointer bends the local field.
  function signal() {
    const canvas = $('.signal');
    let mouseX=0, mouseY=0, x=0, y=0, force=0, target=0, lastInput=-2, elapsed=0;
    $('.intro').addEventListener('pointermove',event=>{
      if(!motion.active || event.pointerType==='touch')return;
      lastInput=elapsed;
      motion.request(canvas);
      const rect=canvas.getBoundingClientRect();
      mouseX=event.clientX-rect.left;
      mouseY=event.clientY-rect.top;
      target=1;
    },{passive:true});
    $('.intro').addEventListener('pointerleave',()=>{ target=0; lastInput=elapsed; motion.request(canvas); });
    const stars = Array.from({length:360},(_,i)=>[random(i+1),random(i+500),random(i+2000)]);
    const lanes = Array.from({length:57},(_,i)=>({
      v:i/56-.5, n:random(i+24), a:random(i+101)*tau,
      rate:.036+.08*random(i+1002)
    }));
    canvasView(canvas,(ctx,w,h,t,moving)=>{
      elapsed=t;
      const mobile=w<=760;
      force=moving?force+(target-force)*.13:0;
      x+=(mouseX-x)*.16;
      y+=(mouseY-y)*.16;
      const palette=['#ff6325','#fdaf75','#ff6229','#ffcf98','#ff6729'];
      const bend=t*.53;
      for(const [u,v,r] of stars) {
        const a=u*w, b=h*((v+.005*t*r)%1);
        ctx.fillStyle=palette[Math.floor(r*5)];
        ctx.globalAlpha=(.28+.18*sin(4*t*r+u*61))*(mobile?1:clamp((u-.34)*4,.16,1));
        ctx.fillRect(a,b,1.3,1.3);
      }
      const cols=mobile?62:112;
      const row=new Float32Array(cols+1);
      const gradient=ctx.createLinearGradient(0,0,w,0);
      if(!mobile) {
        gradient.addColorStop(0,'#ff682650');
        gradient.addColorStop(.15,'#ff682608');
        gradient.addColorStop(.405,'#ff68260a');
        gradient.addColorStop(.55,'#ff6826bc');
      }
      gradient.addColorStop(1,'#ff873bc7');
      ctx.strokeStyle=gradient;
      for (let i=0;i<lanes.length;i++) {
        const {v,n,a,rate}=lanes[i];
        if(mobile && i%2)continue;
        ctx.beginPath();
        for (let j=0;j<=cols;j++) {
          const u=j/cols;
          const deviation=mobile ? .11*sin(8*u+bend+v) : .102*sin(10*u+bend+v)+.031*cos(21*u-bend);
          const base=mobile?.66-.22*u:.815-.44*u+.174*sin(5.3*u-.76);
          const spread=(mobile?.31:.27)*cos(8*u-1+v*1.6+bend*.8);
          const path=base+deviation+v*spread+sin(7*u+v*10-bend)*.048+sin(14*u+a+bend)*.016;
          const dy=path*h-y,dx=u*w-x;
          const weight=exp(-(dx*dx+dy*dy)/23000);
          row[j]=path*h+force*weight*(dy*1.45+v*55);
          ctx.lineTo(u*w,row[j]);
        }
        ctx.globalAlpha=.095+.2*n;
        ctx.lineWidth=i%8?.56:1;
        ctx.stroke();
        const total=mobile?18:32;
        ctx.fillStyle=palette[i%5];
        for(let k=0;k<total;k++){
          const u=(random(83*i+k)+t*rate)%1;
          const j=Math.floor(u*cols),f=u*cols-j;
          const intensity=mobile?.86:clamp((u-.401)*6,.05,.96);
          const value=random(i+k*71);
          ctx.globalAlpha=intensity*(.46+.45*sin(u*11+value*21+t*1.7));
          const size=value>.94?2:1;
          ctx.fillRect(u*w,row[j]*(1-f)+row[j+1]*f,size*(value>.985?4:1.55),size);
        }
      }
      ctx.globalAlpha=1;
      if(t>=15.5 && t-lastInput>1) return false;
    });
  }

  // Each letter has its own spring response, independent of the text layout.
  function type() {
    const title = $('#name');
    const letters = [];
    for (const child of Array.from(title.childNodes)) {
      if (child.nodeType!==3) continue;
      const fragment=document.createDocumentFragment();
      for (const char of child.nodeValue.trimEnd()) {
        if (char===' ') { fragment.append(' '); continue; }
        const glyph=document.createElement('b');
        glyph.textContent=char;
        glyph.setAttribute('aria-hidden','true');
        glyph.className='glyph';
        fragment.append(glyph);
        letters.push(glyph);
      }
      child.replaceWith(fragment);
    }
    function wave(center,enter) {
      letters.forEach((g,i)=>{
        const distance=Math.abs(i-center);
        if (!enter && distance>3) return;
        g.getAnimations().forEach(a=>a.cancel());
        const move=enter?80:34/(distance+1);
        animate(g,[
          {opacity:enter?0:1,transform:enter?'translateY(.65em) rotateX(-90deg)':'none'},
          {opacity:1,transform:'translateY(-'+move/110+'em) rotateX(12deg) rotateZ('+((i%3)-1)*6+'deg)',color:'#ff6a2a',offset:.39},
          {transform:'translateY(.035em) rotateX(-9deg)',offset:.68},
          {opacity:1,transform:'none'}
        ],{delay:enter?i*24:distance*38,duration:enter?925:640,fill:enter?'backwards':'none',easing:'cubic-bezier(.15,.55,.31,1)'});
      });
    }
    function entrance() {
      wave(0,true);
      for (const [i,el] of all('.status,.role,.pitch,.summary .actions').entries()) {
        animate(el,[{opacity:.08,transform:'translateY(25px)'}, {opacity:1,transform:'none'}],{delay:130+i*100,duration:720,fill:'backwards'});
      }
    }
    entrance();
    $('#boot').addEventListener('reveal', () => { if (scrollY<50) entrance(); });
    letters.forEach((g,i)=>{
      g.addEventListener('pointerenter',()=>wave(i,false));
      g.addEventListener('pointerdown',()=>wave(i,false));
    });
    // A clip reveal and a separate number reel keep the actual numbers in the DOM.
    const watch = new IntersectionObserver(entries=>{
      for(const entry of entries) {
        if(!entry.isIntersecting) continue;
        const el=entry.target;
        watch.unobserve(el);
        if(!motion.active) continue;
        if(el.matches('.stats dd')) {
          const delay = all('.stats dd').indexOf(el)*95;
          const reel=document.createElement('span');
          reel.className='digits';reel.setAttribute('aria-hidden','true');
          const val=el.firstChild.textContent.trim();
          reel.textContent=Array.from({length:8},(_,i)=>val.replace(/\d/g,d=>(+d+8-i)%10)).join('\n')+'\n'+val;
          el.append(reel);
          const inner=el.firstChild;
          const original=document.createElement('b');
          original.className='value';
          original.textContent=inner.textContent;
          inner.replaceWith(original);
          const rect=original.getBoundingClientRect();
          reel.style.width=rect.width+'px';
          original.style.opacity='0';
          const a=animate(reel,[{transform:'translateY(0)'},{transform:'translateY(-8em)'}],{duration:930,delay,fill:'both',easing:'cubic-bezier(.17,.5,.22,1)'});
          const finish=()=>{ original.style.opacity='';reel.remove(); };
          if(a) a.onfinish=a.oncancel=finish; else finish();
        } else if (el.matches('h2')) {
          animate(el,[{clipPath:'inset(0 0 100% -1%)',transform:'perspective(700px) rotateX(-55deg) translateY(36px)',color:'#ff611e'},{clipPath:'inset(-14% -6% -22% -6%)',transform:'none'}],{duration:790});
        } else if(el.matches('.plates')) {
          all('.plates .layer').forEach((part,i)=>{
            animate(part,[{opacity:.1,translate:'0 '+(-40-i*7)+'%',rotate:(i%2?-14:12)+'deg'},{opacity:1,translate:'0 0',rotate:'0deg'}],{delay:(2-i)*160,fill:'backwards',duration:980,easing:'cubic-bezier(.14,.83,.3,1.15)'});
          });
        } else {
          const index=Array.from(el.parentElement.children).indexOf(el);
          animate(el,[{opacity:.15,transform:'translate3d('+(index%2?-22:22)+'px,24px,0)'},{opacity:1,transform:'none'}],{delay:Math.min(index*65,260),fill:'backwards'});
        }
      }
    },{threshold:.12});
    all('h2, .stats dd,.jobs article,.tools div,.results div,.writing li,.credential,.facts div').forEach(el=>watch.observe(el));
    if($('.plates')) watch.observe($('.plates'));
  }

  function scrollEffects() {
    const progress=$('.progress');
    const rail=$('.rail');
    const jobs=$('.jobs');
    const ticker=$('.ticker');
    const items = ['Kafka','Spark','Airflow','Google Cloud','BigQuery','Python','SQL','GoldenGate','HBase'];
    const line=document.createElement('div');
    line.innerHTML=items.map(label=>'<span>'+label+'</span>').join('');
    ticker.append(line,line.cloneNode(true),line.cloneNode(true));
    let scroll=window.scrollY, boost=0, shift=0, tickerWidth=line.offsetWidth;
    new ResizeObserver(()=>tickerWidth=line.offsetWidth).observe(line);
    function update(){
      const box = jobs.getBoundingClientRect();
      const p=clamp((innerHeight*.65-box.top)/box.height);
      rail.style.setProperty('--extent',p*100+'%');
      progress.style.transform='scaleX('+clamp(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')';
      boost+=clamp((window.scrollY-scroll)*.9,-200,200);
      scroll=window.scrollY;
    }
    update();
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    motion.register(ticker,(t,dt,moving)=>{
      if (!moving) { boost=0; return; }
      boost*=exp(-dt*5);
      const length=tickerWidth;
      shift=(shift+(47+clamp(boost*4,-650,650))*dt+length)%length;
      ticker.style.setProperty('--distance',-shift+'px');
    });
    const card=$('.credential');
    card.addEventListener('pointermove',event=>{
      if(!motion.active || event.pointerType==='touch')return;
      const rect=card.getBoundingClientRect();
      const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
      card.style.transform='perspective(1300px) rotateX('+(y-.5)*-8+'deg) rotateY('+(x-.5)*5+'deg)';
      card.style.setProperty('--highlight',100*x+'% '+100*y+'%');
    });
    card.addEventListener('pointerleave',()=>card.style.transform='');
  }

  function sparks() {
    const fx=document.createElement('div');
    fx.className='sparks';
    fx.setAttribute('aria-hidden','true');
    document.body.append(fx);
    document.addEventListener('pointerdown',e=>{
      if(!motion.active || !e.isPrimary || e.button!==0 || e.target.closest('#motion,#replay,#boot')) return;
      const big=e.target.closest('.grab, #remix, .brand, .volume, .run, .plates, .portrait');
      const count=big?34:10;
      for(let i=0;i<count;i++){
        const dot=document.createElement('i');
        dot.style.left=e.clientX+'px';
        dot.style.top=e.clientY+'px';
        fx.append(dot);
        const angle=i*tau/count+.45*Math.random();
        const speed=(big?136:39)*(.45+Math.random());
        const dx=cos(angle)*speed, dy=sin(angle)*speed;
        const a=animate(dot,[{opacity:1, transform:'none'},{opacity:1, offset:.36,transform:'translate('+dx*.61+'px,'+dy*.61+'px) rotate(45deg)'},{opacity:0,transform:'translate('+dx+'px,'+(dy+speed*.28)+'px) rotate(180deg) scale(.25)'}],{duration:420+Math.random()*490,easing:'cubic-bezier(.12,.44,.28,1)'});
        if(a) a.oncancel=a.onfinish=()=>dot.remove(); else dot.remove();
      }
    });
    for(const el of all('.button,.brand,nav a')) {
      el.addEventListener('pointermove',event=>{
        if(!motion.active || event.pointerType==='touch') return;
        const r=el.getBoundingClientRect();
        el.style.translate=((event.clientX-r.left)-r.width/2)*.13+'px '+((event.clientY-r.top)-r.height/2)*.26+'px';
      });
      el.addEventListener('pointerleave',()=>el.style.translate='');
    }
  }

  function portrait() {
    const frame=$('.portrait');
    const photo=$('.portrait img');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    canvas.width=900; canvas.height=990;
    canvas.setAttribute('aria-hidden','true');
    const control=document.createElement('button');
    control.className='ascii mono';
    control.setAttribute('aria-pressed','false');
    control.setAttribute('aria-label','View portrait as ASCII');
    control.textContent='ASCII';
    function sample() {
      ctx.drawImage(photo,-45,0,990,990);
      let pixels;
      try { pixels=ctx.getImageData(0,0,900,990).data; } catch { return; }
      ctx.fillStyle='#0a0a0c';ctx.fillRect(0,0,900,990);
      ctx.font='bold 14px monospace';
      const glyphs=' .:+=oaxX#%@';
      for(let y=0;y<990;y+=12)for(let x=0;x<900;x+=8) {
        const p=(y*900+x)*4;
        const light=(.3*pixels[p]+.58*pixels[p+1]+.12*pixels[p+2])/255;
        const hue=light<.46?'255,102,41':'255,229,202';
        ctx.fillStyle='rgba('+hue+','+Math.min(1,.17+light)+')';
        ctx.fillText(glyphs[Math.floor(light*(glyphs.length-1))],x,y+11);
      }
      frame.append(canvas,control);
      function toggle() {
        const active=frame.classList.toggle('coded');
        control.setAttribute('aria-pressed',active);
        control.textContent=active?'Photo':'ASCII';
      }
      frame.addEventListener('click',toggle);
      frame.addEventListener('pointermove',e=>{
        if(e.pointerType==='touch' || !motion.active) return;
        const box=frame.getBoundingClientRect();
        frame.style.setProperty('--at',(e.clientX-box.left)+'px '+(e.clientY-box.top)+'px');
        frame.classList.add('lens');
      });
      frame.addEventListener('pointerleave',()=>frame.classList.remove('lens'));
      const observer=new IntersectionObserver(entries=>{
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        animate(canvas,[{clipPath:'inset(0 0 0 0)',opacity:1},{clipPath:'inset(0 0 0 0)',opacity:1,offset:.26},{clipPath:'inset(0 0 0 100%)',opacity:1}],{duration:1600,easing:'ease-in-out'});
      },{threshold:.18});
      observer.observe(frame);
    }
    if (photo.complete && photo.naturalWidth) sample();
    else photo.addEventListener('load',sample,{once:true});
  }

  function universe() {
    const book=document.createElement('div'), volume=$('.volume'), scene=$('#beyond');
    book.className='orbit';
    volume.replaceWith(book);book.append(volume);
    const stars=Array.from({length:620},(_,i)=>[random(i*3),random(i*3+1),random(i*3+2)]);
    let yaw=0,pitch=0,parallax=0,mouseX=0,mouseY=0,burst=0;
    const turn=$('.flip');
    volume.addEventListener('click',()=>turn.click());
    turn.addEventListener('click',()=>{burst=1;});
    scene.addEventListener('pointermove',e=>{
      const r=scene.getBoundingClientRect();
      mouseX=e.clientX/r.width-.5;mouseY=(e.clientY-r.top)/r.height-.5;
    });
    scene.addEventListener('pointerleave',()=>{mouseX=mouseY=0;});
    motion.register(book,(t,dt,moving)=>{
      if(!moving) {
        book.style.transform=''; yaw=pitch=parallax=burst=0;
        return;
      }
      const rect=scene.getBoundingClientRect();
      const p=clamp((innerHeight*.6-rect.top)/innerHeight,-.5,.9);
      parallax=ease(parallax,p,dt);
      yaw=ease(yaw,mouseX,dt);pitch=ease(pitch,mouseY,dt);
      const entry=Math.max(0,1-t/1.55)**3;
      burst*=exp(-dt*2);
      book.style.transform='perspective(1000px) translateY('+(sin(t*1.6)*8+28*parallax+entry*95)+'px) rotateY('+(yaw*25+entry*190-14*parallax)+'deg) rotateX('+(-pitch*19)+'deg)';
    });
    canvasView($('.sky'),(ctx,w,h,t)=>{
      const small=w<761;
      const x=w*(small?.5:.772)+yaw*52;
      const y=h*(small?.72:.49)+pitch*40;
      for(let i=0;i<stars.length;i++) {
        const [u,v,d]=stars[i];
        const sx=u*w+(yaw*60+17*sin(t*.4+d*tau))*d;
        const sy=v*h+(parallax*130+pitch*52)*d;
        const size=.6+d*d*1.8;
        ctx.fillStyle=i%4?'#edeaff':'#ffb275';
        ctx.globalAlpha=(.28+.22*sin(t*(d+1)+v*78))*(sx<x*.74?.58:1);
        ctx.fillRect(sx,sy,size,size);
        if(d>.981) {
          ctx.fillRect(sx-3,sy+.6,8,1);
          ctx.fillRect(sx+.6,sy-3,1,8);
        }
      }
      const z=small?Math.min(240,w*.55):Math.min(335,w*.26);
      for(let i=0;i<175;i++){
        const [u,v,d]=stars[i];
        const a=t*.22+v*tau;
        const r=z*(.38+u*.88+burst*.8);
        const ex=x+r*cos(a),ey=y+r*sin(a)*.78-70*u;
        ctx.globalAlpha=(.55+.45*cos(t*2+d*60))*(1-u*.7);
        ctx.fillStyle=i%5?'#ff6c24':'#ffcf73';
        ctx.beginPath();
        ctx.ellipse(ex,ey,.6+d,1+d*2+10*burst,a,0,tau);
        ctx.fill();
      }
      ctx.globalAlpha=1;
    });
  }

  function consolidation() {
    const target=$('.results');
    const button=document.createElement('button');
    button.className='consolidate';
    button.setAttribute('aria-label','Compare Spark job counts before and after consolidation');
    button.setAttribute('aria-pressed','false');
    button.innerHTML='<span class="mono">60 jobs</span><span class="nodes" aria-hidden="true"></span><span class="mono">15 jobs</span>';
    const nodes=button.querySelector('.nodes');
    for(let i=0;i<60;i++) {
      const pin=document.createElement('i');
      const group=Math.floor(i/4);
      pin.style.setProperty('--x',((group*2+(i%2)+.5)/30*100)+'%');
      pin.style.setProperty('--y',i%4<2?'28%':'72%');
      pin.style.setProperty('--merge',(group+.5)/15*100+'%');
      pin.style.transitionDelay=group*34+'ms';
      nodes.append(pin);
    }
    const change=on=>button.setAttribute('aria-pressed',on);
    let timer;
    button.addEventListener('click',()=>{
      clearTimeout(timer);
      change(button.getAttribute('aria-pressed')!=='true');
    });
    target.after(button);
    const observer=new IntersectionObserver(entries=>{
      if(!entries[0].isIntersecting)return;
      observer.disconnect();
      if(motion.active) timer=setTimeout(()=>{if(motion.active)change(true);},1200);
    },{threshold:.8});
    observer.observe(button);
  }

  // Each miniature plays a single turn on entry. Stills stay in place until
  // the turntable is decoded, or throughout a reduced-motion visit.
  function miniatures() {
    for(const view of all('.model-view')) {
      const button=view.querySelector('button');
      const file='assets/img/'+view.dataset.model+'-spin.webp';
      let asset, last=-1, step=0;
      const load=()=>{
        if(asset || !motion.active) return;
        const image=new Image();
        image.src=file;
        asset=image.decode().then(()=>{
          view.style.setProperty('--frames','url("'+file+'")');
          return true;
        }).catch(()=>{ button.hidden=true;return false; });
      };
      const entry=new IntersectionObserver(entries=>{
        if(!entries.some(item=>item.isIntersecting)) return;
        entry.disconnect();
        if(motion.active && !navigator.connection?.saveData) spin();
      },{threshold:.55});
      async function spin() {
        entry.disconnect();
        load();
        if (await asset && motion.active) {
          step=0;
          view.classList.add('turning');
          motion.request(view);
        }
      }
      entry.observe(view);
      button.hidden=false;
      button.addEventListener('focus',load);
      button.addEventListener('click',spin);
      motion.register(view,(_,dt,moving)=>{
        if (!view.classList.contains('turning')) return false;
        if(!moving || (step+=dt/2.5)>=1) {
          view.classList.remove('turning');
          last=-1;
          return false;
        }
        const frame=Math.round(36*step*step*(3-2*step))%36;
        if(frame===last) return;
        last=frame;
        view.style.backgroundPosition=frame%6*20+'% '+Math.floor(frame/6)*20+'%';
      });
    }
    for (const link of all('.covers a')) {
      const art=link.querySelector('.art');
      const preview=new Image();
      preview.alt='';
      preview.className='preview';
      function start() {
        if(!motion.active || navigator.connection?.saveData) return;
        if(!preview.src) preview.src=art.querySelector('img').src.replace('.webp','-live.webp');
        art.append(preview);
      }
      link.addEventListener('pointerenter',e=>{ if (e.pointerType!=='touch') start(); });
      link.addEventListener('focus',start);
      link.addEventListener('pointerleave',()=>preview.remove());
      link.addEventListener('blur',()=>preview.remove());
      document.addEventListener('motionchange',()=>preview.remove());
      link.addEventListener('pointermove',e=>{
        if(!motion.active || e.pointerType==='touch')return;
        const r=art.getBoundingClientRect();
        art.style.setProperty('--dx',(clamp((e.clientX-r.left)/r.width)-.5)*7+'%');
        art.style.setProperty('--dy',(clamp((e.clientY-r.top)/r.height)-.5)*7+'%');
      },{passive:true});
    }
  }

  // The text list is complete on its own. The instrument beside it shows
  // one group at a time and shares the page's pause and visibility clock.
  function toolOrbit() {
    const stage=$('.observatory');
    const orbit=$('#orbit-panel');
    if (!orbit.getContext('2d')) return;
    const groups=[
      ['Kafka','Spark','GoldenGate'],
      ['BigQuery','Dataproc','Dataflow','Pub/Sub','GCS','IAM'],
      ['HBase','Hive','Impala','Hadoop','PostgreSQL','Oracle','Superset'],
      ['Python','SQL','Java','C#','Shell'],
      ['Airflow','Docker','Linux','Git','CI/CD','PyTest','Lineage','Monitoring'],
      ['Spec-driven','Claude Code','Codex']
    ];
    const controls=all('.tools dt').map((term,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=term.textContent;
      button.setAttribute('aria-controls',orbit.id);
      button.addEventListener('click',()=>select(i));
      term.replaceChildren(button);
      return button;
    });
    let group=0, angle=.58, tilt=0, aim=0, vel=0, drag, last=0, burst=0;
    stage.hidden=false;
    function select(i) {
      group=(i+groups.length)%groups.length;
      controls.forEach((b,j)=>b.setAttribute('aria-pressed',j===group));
      $('.orbit-name').textContent=controls[group].textContent;
      burst=1;
      vel=2.1;
      motion.request();
    }
    select(0);
    all('.observatory button').forEach((b,i)=>b.addEventListener('click',()=>select(group+(i?1:-1))));
    orbit.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      angle+=e.key==='ArrowRight'?.36:-.36;
      motion.request();
    });
    orbit.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return;
      drag={x:e.clientX,time:e.timeStamp};
      orbit.setPointerCapture(e.pointerId);
      vel=0;
    });
    orbit.addEventListener('pointermove',e=>{
      const r=orbit.getBoundingClientRect();
      aim=clamp((e.clientY-r.top)/r.height-.5,-.4,.4);
      if(!drag) return;
      const delta=(e.clientX-drag.x)*6/r.width;
      angle+=delta;
      vel=clamp(delta*1000/Math.max(10,e.timeStamp-drag.time),-5,5);
      drag={x:e.clientX,time:e.timeStamp};
      motion.request();
    });
    orbit.addEventListener('lostpointercapture',()=>{drag=null;});
    orbit.addEventListener('pointerleave',()=>{aim=0;});
    const stars=Array.from({length:280},(_,i)=>[random(i*3),random(i+43),random(i+120)]);
    canvasView(orbit,(ctx,w,h,time,moving)=>{
      if(!w||!h) return;
      const dt=moving?clamp(time-last,0,.06):0;
      last=time;
      tilt=ease(tilt,aim,dt);
      if(!drag) { angle+=dt*(.24+vel);vel*=exp(-dt*2); }
      burst=moving?burst*exp(-dt*3.4):0;
      const radius=w*(.20+.02*burst), spin=angle*1.6;
      ctx.save();
      ctx.translate(w/2,h/2);
      for(const [x,y,a] of stars) {
        ctx.fillStyle=a>.82?'#ffa667':'#ff611e';
        ctx.globalAlpha=.35+.26*sin(a*22+time*1.55);
        ctx.fillRect((x-.5)*w,(y-.5)*h,a*1.6,a*1.6);
      }
      ctx.globalAlpha=1;
      // A rotating sphere sampled in latitude bands. Radial pulses travel
      // between the poles, leaving the edge brighter than the centre.
      const ax=.39+tilt*.8, sx=sin(ax), cx=cos(ax);
      const palette=['#ff480d','#ff7123','#ffad60','#ffe2ad'];
      ctx.globalCompositeOperation='lighter';
      ctx.rotate(-.43);
      for(let j=0;j<=46;j++) {
        const lat=PI*(j/46-.5);
        const ring=cos(lat);
        const n=Math.max(2,Math.round(ring*105));
        const wave=sin(lat*9+time*2.7+group*.5);
        for(let i=0;i<n;i++) {
          const lon=tau*i/n+spin+.14*wave;
          const z=cos(lon)*ring, x=sin(lon)*ring, y=sin(lat);
          const depth=y*sx+z*cx;
          const lift=sin(lon*5+lat*3+time)*.021+wave*.039+1;
          const shade=clamp(.65-.43*depth+.22*wave);
          const size=(1.3+shade*1.65)*Math.max(.67,w/550);
          ctx.fillStyle=palette[Math.floor(shade*3.3)];
          ctx.globalAlpha=depth<0?.18:clamp(.72+.5*shade);
          ctx.fillRect(radius*x*lift,radius*(y*cx-z*sx)*lift,size,size);
        }
      }
      ctx.rotate(.43);
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha=1;
      // Sweeping traces around the globe, with one moving pulse per track.
      for(let i=0;i<6;i++) {
        ctx.save();
        ctx.rotate(-.6+i*.29+sin(spin+i)*.15);
        const rx=w*(.37+i*.016),ry=h*(.12+i*.031+tilt*.07);
        ctx.beginPath();
        ctx.ellipse(0,0,rx,ry,0,0,tau);
        ctx.strokeStyle=i===1||i===4?'#ff711f86':'#ffa3773a';
        ctx.lineWidth=.85;
        ctx.stroke();
        const a=i*4+angle*(i%2?2:-2)+time*.3;
        for(let j=0;j<20;j++){
          ctx.fillStyle=j?'#ff7b32':'#ffe6c0';
          ctx.globalAlpha=(1-j/20)**2;
          const s=j===0?3.5:2;
          ctx.fillRect(rx*cos(a-j*.014),ry*sin(a-j*.014),s,s);
        }
        ctx.restore();
      }
      ctx.setLineDash([1,6]);
      ctx.strokeStyle='#ffae725b';
      ctx.lineWidth=1.5;
      ctx.beginPath();ctx.ellipse(0,0,w*.38,h*.405,0,0,tau);ctx.stroke();ctx.setLineDash([]);
      const row=groups[group];
      ctx.textAlign='center';ctx.textBaseline='middle';
      const size=clamp(w/29,12,20);
      ctx.font='560 '+size+'px Instrument, sans-serif';
      row.forEach((tool,j)=>{
        const a=angle+j*tau/row.length;
        const d=ctx.measureText(tool).width/2+size*(w<320?.55:.9);
        const x=clamp(cos(a)*w*.38,-w/2+d+2,w/2-d-2);
        const y=sin(a)*h*.405;
        ctx.beginPath();ctx.roundRect(x-d,y-size*1.06,2*d,size*2.12,8);
        ctx.fillStyle='#111216f7';ctx.fill();
        ctx.strokeStyle='#6b4535';ctx.lineWidth=1;ctx.stroke();
        ctx.fillStyle='#fff5ee';ctx.fillText(tool,x,y+.5);
      });
      ctx.restore();
    });
  }

  signal();
  const boot = $('#boot');
  if (boot.open) {
    // Both skipping and the timed reveal should start the entrance exactly once.
    const start = () => {
      boot.removeEventListener('reveal',start);
      boot.removeEventListener('close',start);
      type();
    };
    boot.addEventListener('reveal',start);
    boot.addEventListener('close',start);
  } else type();
  scrollEffects();
  sparks();
  portrait();
  universe();
  consolidation();
  miniatures();
  toolOrbit();
})();
