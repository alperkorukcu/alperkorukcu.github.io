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

function pipeline() {
  const tabs = $('.tabs');
  const buttons = Array.from(tabs.children);
  function select(index) {
    buttons.forEach((button, i) => {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-pressed', i === index);
      panel.setAttribute('aria-hidden', i !== index);
    });
  }
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => {
      button.focus({preventScroll: true});
      select(i);
    });
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const delta = event.key === 'ArrowLeft' ? -1 : 1;
      const next = (i + delta + buttons.length) % buttons.length;
      buttons[next].focus();
      select(next);
    });
  });
  select(0);
  tabs.hidden = false;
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

// Sample the same trefoil and camera angles used for the Blender render.
// Generate paths once, then only advance the packets along them.
function traceChannels() {
  const {sin, cos, PI, hypot} = Math;
  const TAU = 2 * PI;
  const steps = 400;
  const rotate = (x, y, angle) => [x*cos(angle) - y*sin(angle), x*sin(angle) + y*cos(angle)];
  const points = [];
  let distance = 0;
  let previous;
  for (let i = 0; i <= steps; i++) {
    const t = TAU * i / steps;
    const x = sin(t) + 2*sin(2*t);
    const y = cos(t) - 2*cos(2*t);
    const z = -sin(3*t);
    const dx = cos(t) + 4*cos(2*t);
    const dy = -sin(t) + 4*sin(2*t);
    const dz = -3*cos(3*t);
    const len = hypot(dx, dy, dz);
    const xy = hypot(dx, dy);
    if (previous) distance += hypot(x-previous.x, y-previous.y, z-previous.z);
    const u = [dy/xy, -dx/xy, 0];
    const v = [dz*dx/(xy*len), dz*dy/(xy*len), -xy/len];
    previous = {x, y, z, distance, u, v};
    points.push(previous);
  }
  const lines = [];
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (let j = 0; j < 24; j++) {
    const phase = TAU * j / 24;
    const path = new Path2D();
    for (const p of points) {
      const twist = TAU * (20/360 - p.distance/distance);
      const [u,v] = rotate(.69*cos(phase), .64*sin(phase), twist);
      const x = p.x + p.u[0]*u + p.v[0]*v;
      const y = p.y + p.u[1]*u + p.v[1]*v;
      const z = p.z + p.u[2]*u + p.v[2]*v;
      const [ry, rz] = rotate(y, z, TAU*4/360);
      const [rx] = rotate(x, rz, TAU*19/360);
      const [px, py] = rotate(rx, ry, TAU*52/360);
      left = Math.min(left, px);
      right = Math.max(right, px);
      bottom = Math.min(bottom, py);
      top = Math.max(top, py);
      path.lineTo(px, py);
    }
    path.closePath();
    lines.push(path);
  }
  return {lines, x: (left+right)/2, y: (bottom+top)/2, scale: Math.max(right-left,top-bottom)*1.05};
}

function sculpture() {
  const figure = $('#sculpture');
  const button = $('#xray');
  const canvas = $('.model canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !window.Path2D || !window.IntersectionObserver) return;
  let model, frame, last = 0, visible = true, enabled = false;

  function draw(time) {
    const {lines, x, y, scale} = model;
    const k = canvas.width / scale;
    ctx.setTransform(k, 0, 0, -k, canvas.width/2 - x*k, canvas.height/2 + y*k);
    ctx.clearRect(-10,-10,20,20);
    ctx.lineWidth = .012;
    ctx.strokeStyle = '#1717159e';
    ctx.setLineDash([]);
    for (const path of lines) ctx.stroke(path);
    ctx.strokeStyle = '#f24b08';
    ctx.lineCap = 'round';
    lines.forEach((path, i) => {
      ctx.setLineDash([.14 + (i % 3)*.10, 3.2 + i*.12]);
      ctx.lineWidth = .036;
      ctx.lineDashOffset = -time*(.0008 + i*.000022) - i*1.912;
      ctx.stroke(path);
    });
  }
  function tick(time) {
    if (time-last >= 32) {
      draw(time);
      last = time;
    }
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (!enabled || !visible || document.hidden) return;
    model ??= traceChannels();
    draw(0);
    if (!reducedMotion.matches) frame = requestAnimationFrame(tick);
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    enabled = !enabled;
    button.setAttribute('aria-pressed', enabled);
    figure.classList.toggle('x-ray', enabled);
    refresh();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(figure);
  document.addEventListener('visibilitychange', refresh);
  reducedMotion.addEventListener('change', refresh);
}

navigation();
pipeline();
book();
copyEmail();
sculpture();
