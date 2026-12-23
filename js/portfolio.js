'use strict';

const $ = selector => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// All links and content remain accessible if JavaScript is unavailable.
function navigation() {
  const bar = $('.bar');
  const menu = $('.toggle');
  const links = Array.from(document.querySelectorAll('nav a'));
  const sections = links.map(link => $(link.hash));

  function setOpen(open) {
    bar.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
  }
  menu.hidden = false;
  bar.classList.add('enhanced');
  menu.addEventListener('click', () => {
    const open = !bar.classList.contains('open');
    setOpen(open);
    if (open) links[0].focus({preventScroll: true});
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setOpen(false);
  });
  document.addEventListener('focusin', event => {
    if (!bar.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && bar.classList.contains('open')) {
      setOpen(false);
      menu.focus();
    }
  });
  matchMedia('(max-width: 760px)').addEventListener('change', () => setOpen(false));

  const update = () => {
    const y = bar.offsetHeight + 20;
    const active = sections.findIndex(section => {
      const box = section.getBoundingClientRect();
      return box.top <= y && box.bottom > y;
    });
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', update, {passive: true});
  update();
}

function book() {
  const button = $('.flip');
  const art = $('.book-art');
  button.hidden = false;
  button.addEventListener('click', () => {
    const turned = art.classList.toggle('turned');
    button.firstChild.textContent = turned ? 'Front cover ' : 'Turn book ';
  });
}

function copyEmail() {
  if (!navigator.clipboard?.writeText) return;
  const control = $('button.copy');
  const status = $('.email span');
  let reset;
  control.hidden = false;
  control.addEventListener('click', async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText($('.email a').textContent);
      $('.email').classList.add('copied');
      status.textContent = 'Email copied';
    } catch {
      status.textContent = 'Select the email to copy it';
    }
    reset = setTimeout(() => {
      $('.email').classList.remove('copied');
      status.textContent = '';
    }, 2400);
  });
}

// One clock for visible scenes. Pausing also stops their timelines advancing.
const motion = (() => {
  const button = $('#motion');
  const boot = $('#boot');
  const root = document.documentElement;
  const scenes = new Map();
  let active = !reducedMotion.matches;
  let frame = 0, last = 0;
  try {
    if (localStorage.getItem('portfolio-motion') === 'off') active = false;
  } catch {}
  const paint = (scene, dt) => {
    scene.elapsed += dt;
    try {
      scene.idle = scene.fn(scene.elapsed, dt, active) === false;
    } catch (error) {
      scenes.delete(scene.el);
      console.warn('Animation unavailable', error);
    }
  };
  // Returning false from a scene puts it to sleep until its next input.
  function request(el) {
    const scene = scenes.get(el);
    if (scene) scene.idle = false;
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (boot.open && !boot.classList.contains('revealing')) {
      last = 0;
      return;
    }
    let visible = false;
    const dt = active && last ? Math.min((now-last)/1000, .05) : 0;
    last = now;
    for (const scene of scenes.values()) {
      if (!scene.visible || scene.idle) continue;
      paint(scene, dt);
      if (!scene.idle) visible = true;
    }
    if (visible && active) request();
    else last = 0;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const scene = scenes.get(entry.target);
      if (scene) scene.visible = entry.isIntersecting;
    }
    request();
  });
  const register = (el, fn) => {
    scenes.set(el, {el, fn, elapsed: 0, visible: false});
    observer.observe(el);
  };
  function sync() {
    root.classList.toggle('still', !active);
    for (const scene of scenes.values()) scene.idle = false;
    document.dispatchEvent(new Event('motionchange'));
    button.title = active ? 'Pause motion' : 'Play motion';
    button.setAttribute('aria-label', button.title);
    if (!active) {
      for (const effect of document.getAnimations()) {
        if (effect.id === 'kinetic') effect.cancel();
      }
    }
    last = 0;
    request();
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    active = !active;
    try { localStorage.setItem('portfolio-motion', active ? 'on' : 'off'); } catch {}
    sync();
  });
  reducedMotion.addEventListener('change', e => {
    active = !e.matches;
    sync();
  });
  document.addEventListener('visibilitychange', () => {
    last = 0;
    if (!document.hidden) request();
  });
  window.addEventListener('resize', request, {passive: true});
  boot.addEventListener('reveal', request);
  boot.addEventListener('close', request);
  sync();
  return {register, request, get active() { return active; }};
})();

const clamp = (x, a=0, b=1) => Math.min(b, Math.max(a, x));
const ease = (a,b,dt,rate=8) => a+(b-a)*(1-Math.exp(-rate*dt));
const animate = (el, frames, options={}) => {
  if (motion.active && el.animate) {
    return el.animate(frames, {id:'kinetic', duration:650, easing:'cubic-bezier(.16,.78,.26,1)', ...options});
  }
};

function pipeline() {
  const tabs = $('.tabs');
  const machine = $('.machine');
  const run = $('.run');
  const stages = $('.stages');
  const buttons = Array.from(tabs.children);
  const plates = $('.plates');
  const layers = Array.from(plates.children);
  // Keep the visitor's choice independent of the page-wide motion setting.
  let index = 0, autoplay = true, elapsed = 0;
  function select(next) {
    index = next;
    buttons.forEach((button, i) => {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-pressed', i === index);
      panel.setAttribute('aria-hidden', i !== index);
      layers[i].classList.toggle('selected', i === index);
      layers[i].style.setProperty('--shift', Math.sign(i-index)*5+'%');
      if (i === index) animate(panel,[{opacity:.4, transform:'translateY(12px)'},{}]);
    });
  }
  function syncFlow() {
    const on = autoplay && motion.active;
    machine.classList.toggle('running',on);
    run.lastChild.textContent = on ? 'Stop flow' : 'Run flow';
    run.setAttribute('aria-pressed', on);
    stages.setAttribute('aria-live', on ? 'off' : 'polite');
  }
  function play(on) {
    autoplay = on;
    elapsed = 0;
    syncFlow();
    motion.request(machine);
    if (on) select(0);
  }
  function choose(i) {
    play(false);
    buttons[i].focus({preventScroll:true});
    select(i);
  }
  buttons.forEach((button,i)=>{
    button.addEventListener('click',()=>choose(i));
    button.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') choose((i+2)%3);
      if (e.key === 'ArrowRight') choose((i+1)%3);
    });
  });
  run.addEventListener('click',()=>play(!autoplay));
  document.addEventListener('motionchange',syncFlow);
  syncFlow();
  select(0);
  tabs.hidden = false;
  // The actual layers double as the no-script illustration. Fetch the
  // composite only as a fallback if one of those images fails.
  function fallback() {
    if (!plates.isConnected) return;
    play(false);
    run.hidden = true;
    const image = new Image(1060,1060);
    image.alt = plates.getAttribute('aria-label');
    image.src = 'assets/img/platform.webp';
    plates.replaceWith(image);
  }
  run.hidden = false;
  layers.forEach(img=>{
    img.addEventListener('error',fallback,{once:true});
    if (img.complete && !img.naturalWidth) fallback();
  });
  plates.addEventListener('click', e => {
    const box = plates.getBoundingClientRect();
    choose(clamp(Math.floor(((e.clientY-box.top)/box.height-.16)*4.3),0,2));
  });
  let x = 0, y = 0, pitch = 0, yaw = 0;
  plates.addEventListener('pointermove', e => {
    const box = plates.getBoundingClientRect();
    x = (e.clientX-box.left)/box.width-.5;
    y = (e.clientY-box.top)/box.height-.5;
    motion.request(machine);
  });
  plates.addEventListener('pointerleave',()=>{x = y = 0; motion.request(machine);});
  motion.register(machine, (time,dt,moving) => {
    if (!moving) {
      plates.style.transform = '';
      return;
    }
    const tilting = Math.abs(pitch-y)+Math.abs(yaw-x)>.001;
    if (!tilting && !autoplay) return false;
    pitch = ease(pitch,y,dt);
    yaw = ease(yaw,x,dt);
    if (tilting) plates.style.transform = 'perspective(900px) rotateX('+(-pitch*16)+'deg) rotateY('+(yaw*21)+'deg)';
    if (autoplay && (elapsed+=dt)>=3) {
      elapsed -= 3;
      select((index+1)%buttons.length);
    }
  });
}

navigation();
pipeline();
book();
copyEmail();
