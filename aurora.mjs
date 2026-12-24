// Independent procedural winter sky. No raster assets or remote resources.
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
function seeded(seed = 62847) {
  let v = seed >>> 0;
  return () => { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; return v / 4294967296; };
}
export function createStars(count = 270) {
  const random = seeded();
  return Array.from({ length: count }, () => {
    const size = random(), depth = random();
    return {
      x: random(), y: random() * .82, radius: .18 + size ** 3 * 1.05,
      alpha: .14 + depth * .47, phase: random() * TAU,
      tone: random() > .79 ? '#d9d3fb' : '#edf5ff'
    };
  });
}
export function curtainPoint(u, seconds, side = 'emerald', layer = 0) {
  const t = seconds * .12;
  const green = side === 'emerald';
  const x = green ? lerp(-.13, .71, u) : lerp(.31, 1.13, u);
  const curve = green
    ? .22 + .125 * Math.sin(u * Math.PI * 1.45 + t * .45) + .049 * Math.sin(u * TAU * 2.35 - t * .7)
    : .24 + .105 * Math.sin(u * Math.PI * 1.5 - .6 + t * .42) + .049 * Math.sin(u * TAU * 2.2 + t * .65);
  const folded = Math.sin(u * TAU * 4.3 + (green ? .5 : 1.9) + t * .53);
  const y = curve + folded * .025 + layer * .035;
  const height = (.19 + .14 * Math.sin(u * Math.PI) ** 2 + folded * .045) * (1 - layer * .17);
  const bend = .035 * Math.sin(u * TAU * 2.2 + t * .24 + layer) + (green ? -.025 : .018);
  const fade = Math.sin(u * Math.PI) ** .65;
  const fine = .7 + .3 * Math.sin(u * TAU * 17 + t * .8);
  return { x, y, height, bend, intensity: Math.max(0, fade * fine) };
}

function traceAurora(ctx, width, height, time, side, layer, segments) {
  const palette = side === 'emerald'
    ? { upper: 'rgba(29,143,176,0)', mid: 'rgba(36,178,163,.09)', lower: 'rgba(74,230,176,.45)', edge: 'rgba(157,247,198,.12)', haze: 'rgba(30,190,130,.17)' }
    : { upper: 'rgba(96,83,206,0)', mid: 'rgba(115,72,219,.14)', lower: 'rgba(174,102,236,.46)', edge: 'rgba(219,157,244,.11)', haze: 'rgba(150,80,239,.18)' };
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // Long diffuse layer catches the sky along the lower edge.
  ctx.beginPath();
  for (let n = 0; n <= 64; n++) {
    const p = curtainPoint(n / 64, time, side, layer);
    if (n === 0) ctx.moveTo(p.x * width, p.y * height);
    else ctx.lineTo(p.x * width, p.y * height);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palette.haze;
  ctx.globalAlpha = layer ? .43 : .8;
  ctx.lineWidth = height * .048;
  ctx.filter = `blur(${Math.max(4, height * .015)}px)`;
  ctx.stroke();
  ctx.filter = 'none';
  // Continuous translucent sheets formed by softly overlapping vertical
  // filaments. Height, inclination and intensity vary along the fold.
  const lineWidth = width * .95 / segments;
  for (let n = 1; n < segments; n++) {
    const u = n / segments, p = curtainPoint(u, time, side, layer);
    const x0 = p.x * width, y0 = p.y * height, x1 = x0 + p.bend * width, y1 = y0 - p.height * height;
    const gradient = ctx.createLinearGradient(x1, y1, x0, y0);
    gradient.addColorStop(0, palette.upper);
    gradient.addColorStop(.43, palette.mid);
    gradient.addColorStop(.84, palette.lower);
    gradient.addColorStop(.97, palette.edge);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = gradient;
    ctx.globalAlpha = p.intensity * (layer ? .26 : .54);
    ctx.lineWidth = lineWidth * (layer ? 1.9 : 1.43);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x0, y0); ctx.stroke();
  }
  ctx.restore();
}

export function mountAurora(canvas) {
  if (!canvas) return { dispose() {}, setQuality() {} };
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return { dispose() {}, setQuality() {} };
  let w = 1, h = 1, raf = 0, previous = 0, disposed = false, quality = 'auto';
  const stars = createStars(310);
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = () => !!motion?.matches;
  const base = document.createElement('canvas'), g = base.getContext('2d', { alpha: false });
  if (!g) return { dispose() {}, setQuality() {} };

  function staticSky() {
    base.width = w; base.height = h;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070919');
    sky.addColorStop(.32, '#10122e');
    sky.addColorStop(.64, '#191833');
    sky.addColorStop(.82, '#171529');
    sky.addColorStop(1, '#050811');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const atmosphere = (x, y, radius, color) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    };
    const size = Math.max(w, h);
    atmosphere(.14*w, .24*h, size*.47, 'rgba(7,103,119,.20)');
    atmosphere(.87*w, .20*h, size*.43, 'rgba(104,36,143,.21)');
    atmosphere(.50*w, .66*h, size*.27, 'rgba(78,69,136,.10)');
    // Faraway mountain silhouette in overlapping blue-black layers.
    const mountains = (color, y, amp, offset) => {
      g.fillStyle = color; g.beginPath(); g.moveTo(0,h);
      for(let n=0;n<=60;n++) {
        const u=n/60, centerFade=.52 + .48 * Math.abs(u-.5)*2;
        const v=Math.sin(u*TAU*2.8+offset)*.4 + Math.sin(u*TAU*5.9+offset)*.24 + Math.sin(u*TAU*11.1+offset)*.08;
        g.lineTo(w*u,h*(y+v*amp*centerFade));
      }
      g.lineTo(w,h);g.closePath();g.fill();
    };
    mountains('#101329', .806, .038, .9);
    mountains('#0b101f', .839, .029, 1.7);
    // A broad, subdued reflection under the Christmas scene.
    g.save();g.translate(w*.5,h*.855);g.scale(1,.20);
    const reflection=g.createRadialGradient(0,0,0,0,0,Math.min(w,h)*.48);
    reflection.addColorStop(0,'rgba(232,174,77,.22)');
    reflection.addColorStop(.45,'rgba(120,76,49,.10)');
    reflection.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=reflection;g.fillRect(-w,-h,2*w,2*h);g.restore();
    const vignette=g.createRadialGradient(w*.5,h*.44,Math.min(w,h)*.18,w*.5,h*.46,Math.hypot(w,h)*.61);
    vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(2,3,10,.68)');
    g.fillStyle=vignette;g.fillRect(0,0,w,h);
  }
  function render(time) {
    ctx.drawImage(base, 0, 0);
    ctx.save();
    for (const star of stars) {
      const sparkle = reduced() ? .85 : .82+.18*Math.sin(time*.36+star.phase);
      ctx.globalAlpha = star.alpha * sparkle;
      ctx.fillStyle = star.tone;
      ctx.beginPath();ctx.arc(star.x*w,star.y*h,star.radius,0,TAU);ctx.fill();
      if(star.radius>1.05){ctx.globalAlpha*=.13;ctx.beginPath();ctx.arc(star.x*w,star.y*h,star.radius*2.4,0,TAU);ctx.fill();}
    }
    ctx.restore();
    const segments = quality === 'low' ? 54 : Math.min(138, Math.max(72, Math.round(w/9)));
    traceAurora(ctx,w,h,time,'emerald',1,segments);
    traceAurora(ctx,w,h,time,'violet',1,segments);
    traceAurora(ctx,w,h,time,'emerald',0,segments);
    traceAurora(ctx,w,h,time,'violet',0,segments);
  }
  function resize() {
    const ratio = Math.min(1, quality === 'low' ? .67 : .88);
    w = Math.max(1, Math.round(canvas.clientWidth * ratio));
    h = Math.max(1, Math.round(canvas.clientHeight * ratio));
    canvas.width = w; canvas.height = h;
    staticSky(); render(performance.now() / 1000);
  }
  function tick(now) {
    raf = 0;
    if (disposed || reduced() || document.hidden) return;
    if (document.body?.dataset.opening==='true'){raf=requestAnimationFrame(tick);return;}
    if (now - previous >= (quality === 'low' || w < 580 ? 65 : 42)) {
      render(now / 1000); previous = now;
    }
    raf = requestAnimationFrame(tick);
  }
  function resume() {
    if (disposed) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    render(performance.now() / 1000);
    if (!reduced() && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',resume);
  motion?.addEventListener?.('change',resume);
  const dispose = () => {
    disposed = true; if(raf) cancelAnimationFrame(raf);
    observer?.disconnect();window.removeEventListener('resize',resize);
    document.removeEventListener('visibilitychange',resume);motion?.removeEventListener?.('change',resume);
  };
  resize(); resume();
  return { dispose, setQuality(next) { if (!['auto','low','high'].includes(next)) return; quality=next;resize(); } };
}
