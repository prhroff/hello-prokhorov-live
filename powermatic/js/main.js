// Powermatic — preloader, hero intro, reveals, smooth scroll (Lenis) with scrubbed effects,
// ASCII art, fact counters, menu overlay, live New York clock, footer logo and lattice.
// html.motion (set in <head>) = JS on and no reduced motion; without it the page is static.
const root = document.documentElement;
const motion = root.classList.contains('motion');
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const fgRGB = getComputedStyle(root).getPropertyValue('--fg-rgb').trim() || '235 235 233'; // text colour for canvas/SVG drawing

const lenis = motion && window.Lenis ? new Lenis({ lerp: .09 }) : null;

// ASCII art: one copy in <template>, four placements. With motion it decodes in when it scrolls into view.
const art = $('#ascii-art')?.content.textContent ?? ''; // pages without the art carry no <template>
const asciis = $$('.ascii');
asciis.forEach((el) => { el.textContent = motion ? '' : art; });

// The drawing's centre of mass, in characters and rows (for CSS centring and the turn's pivot).
{
  let n = 0, sx = 0, sy = 0;
  art.split('\n').forEach((line, y) => {
    for (let x = 0; x < line.length; x++) if (line[x] !== ' ') { n++; sx += x + .5; sy += y + .5; }
  });
  asciis.forEach((el) => {
    el.style.setProperty('--cx', `${(sx / n).toFixed(2)}ch`);
    el.style.setProperty('--cy', `${(sy / n * 10).toFixed(1)}px`);
  });
}

// Final CTA: over the address the cursor is a glass "Contact us" pill. It lives in <body> with position: fixed,
// so it follows the pointer in screen coordinates and never drifts while the page scrolls under it.
if ($('.contact__mail')) {
  const mail = $('.contact__mail'), pill = $('.contact__pill');
  document.body.append(pill);
  let px = -1, py = -1;
  const put = (e) => {
    px = e.clientX; py = e.clientY;
    // <body> is zoomed to the viewport width (--z), which scales fixed coordinates too.
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
    pill.style.setProperty('--x', `${(px / z).toFixed(1)}px`);
    pill.style.setProperty('--y', `${(py / z).toFixed(1)}px`);
  };
  mail.addEventListener('pointerenter', (e) => { put(e); pill.classList.add('on'); });
  mail.addEventListener('pointermove', put);
  mail.addEventListener('pointerleave', () => pill.classList.remove('on'));
  // Scrolling moves the address away from a still pointer without a pointerleave.
  addEventListener('scroll', () => {
    if (pill.classList.contains('on') && !mail.contains(document.elementFromPoint(px, py))) pill.classList.remove('on');
  }, { passive: true });
}

// Each character settles at its own moment, roughly top to bottom; just before that it flickers through glyphs.
const glyphs = '.:-_+=X';
const settle = new Float32Array(art.length);
{
  const rows = art.split('\n').length;
  let row = 0;
  for (let i = 0; i < art.length; i++) {
    if (art[i] === '\n') row++;
    settle[i] = Math.random() * .7 + row / rows * .3;
  }
}
const decode = (el) => {
  const t0 = performance.now();
  const out = new Array(art.length);
  const step = (now) => {
    const p = clamp((now - t0) / 1800) * 1.15;
    for (let i = 0; i < art.length; i++) {
      const c = art[i];
      if (c === ' ' || c === '\n') { out[i] = c; continue; }
      const d = p - settle[i];
      out[i] = d > .12 ? c : d > 0 ? glyphs[(Math.random() * glyphs.length) | 0] : ' ';
    }
    el.textContent = out.join('');
    if (p < 1.15) requestAnimationFrame(step);
    else el.textContent = art;
  };
  requestAnimationFrame(step);
};

// Counters: 0 → value, keeping the suffix (+, %).
const count = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target;
    const to = +el.dataset.count;
    const suffix = el.textContent.replace(/\d/g, '');
    count.unobserve(el);
    if (!motion) continue;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / 1600, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 4))) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}, { threshold: .6 });
$$('[data-count]').forEach((el) => count.observe(el));

// Menu overlay. The links sit on a looping drum: the list is doubled so an item can show at both ends
// (Figma has Contact above Home and again under Blog). pos = the index on the focus line, eased towards target;
// wheel, drag and arrow keys turn it, it snaps to whole items. All links are grey, the hovered one is white.
// On open the drum rolls up to the section you are reading.
const btn = $('.js-menu');
const label = btn.querySelector('span');
const menu = $('.menu');
const drum = $('.menu__drum', menu);
const list = $('.menu__list', drum);
$$('.menu__side > :not(.menu__sp)', menu).forEach((el, i) => el.style.setProperty('--li', i));
const N = list.children.length;
[...list.children].forEach((li) => {
  const copy = li.cloneNode(true);
  copy.setAttribute('aria-hidden', 'true');
  copy.firstChild.tabIndex = -1;
  list.append(copy);
});
const items = [...list.children].map((li, k) => ({ li, a: li.firstChild, k }));
const wrap = (v, m) => ((v % m) + m) % m;
let pos = 0, target = 0, acc = 0, vel = 0, tw = null, hover = null, raf = 0;
const nearest = (i) => target + wrap(i - target + N / 2, N) - N / 2; // the target value closest to item i
// Geometry is read on open and on resize, never inside the frame loop.
let pitch = 100, base = 0, zoom = 1, dpx = 1;
const measure = () => {
  pitch = parseFloat(getComputedStyle(drum).getPropertyValue('--pitch'));
  base = drum.clientHeight * .4125 - items[0].a.offsetHeight / 2; // Figma: the focus line is 396 of 960
  zoom = parseFloat(getComputedStyle(document.body).zoom) || 1;
  dpx = zoom * devicePixelRatio; // device pixels per CSS px inside the zoomed body
};
const snap = (v) => Math.round(v * dpx) / dpx;
// Every move is a tween of fixed length: a cubic Hermite from where the drum is, at the speed it has, to a whole
// item at rest (from rest it is an ease-out cubic). It lands exactly on time, with no creeping tail.
const DUR = .5;
const tween = (t) => {
  const u = Math.min(1, Math.max(0, (t - tw.t0) / tw.dur));
  const p = tw.from + tw.v0 * tw.dur * u * (1 - u) ** 2 + tw.d * u * u * (3 - 2 * u);
  const v = t < tw.t0 || u === 1 ? 0 : tw.v0 * (1 - u) * (1 - 3 * u) + tw.d / tw.dur * 6 * u * (1 - u);
  return { p, v, done: u === 1 };
};
const aim = (to, dur = DUR, delay = 0) => {
  if (!motion) { pos = to; tw = null; return kick(); }
  const t = performance.now() / 1000;
  if (tw) ({ p: pos, v: vel } = tween(t));
  const d = to - pos;
  let v0 = 3 * d / dur;
  if (vel * d > 0 && Math.abs(vel) > Math.abs(v0)) { v0 = vel; dur = 3 * d / vel; } // already faster: keep the speed, land sooner
  tw = { from: pos, to, d, v0, dur, t0: t + delay };
  vel = 0;
  kick();
};
// Slots sit on whole device pixels; between two slots a link moves sub-pixel on its own layer (will-change).
const render = (now = performance.now()) => {
  raf = 0;
  if (tw) {
    const s = tween(now / 1000);
    pos = s.done ? tw.to : s.p;
    if (s.done) tw = null;
  }
  const dOf = (it) => wrap(it.k - pos + 2 * N - 7, 2 * N) - 2 * N + 7; // -7 … 2N-7: a few slots above, the rest below
  for (const it of items) {
    const d = dOf(it), f = Math.floor(d), y = snap(base + f * pitch);
    it.li.style.setProperty('--y', `${(y + (snap(base + (f + 1) * pitch) - y) * (d - f)).toFixed(2)}px`);
  }
  if (tw && menuOpen) raf = requestAnimationFrame(render);
};
const kick = () => { if (!raf) raf = requestAnimationFrame(render); };
const turn = (to) => { acc = target = to; aim(to); };
// Every link is grey, the hovered one (or the keyboard-focused one) is white; CSS fades between them.
const light = () => items.forEach((it) => it.a.classList.toggle('is-lit', hover ? it === hover : it.a === document.activeElement && it.a.matches(':focus-visible')));

// The wheel always heads for a whole item, so nothing settles after the scroll stops: a mouse notch is one item,
// trackpad deltas add up in acc and the target steps on when acc passes the half.
drum.addEventListener('wheel', (e) => {
  e.preventDefault();
  const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
  acc += Math.abs(px) >= 50 ? Math.sign(px) : px / 120;
  if (Math.abs(px) >= 50) acc = Math.round(acc);
  if (Math.round(acc) !== target) aim(target = Math.round(acc));
}, { passive: false });
const side = $('.menu__side', menu);
menu.addEventListener('wheel', (e) => { if (!side.contains(e.target) || side.scrollHeight <= side.clientHeight) e.preventDefault(); }, { passive: false });
// Drag: the drum sticks to the finger (clientY is in screen px, the drum in zoomed px); on release it lands on
// the item a short throw ahead, starting at the finger's speed.
let dragY = null, dragFrom = 0, dragged = false, dragV = 0, dragT = 0;
drum.addEventListener('pointerdown', (e) => { dragY = e.clientY; dragged = false; dragV = 0; dragT = e.timeStamp; });
addEventListener('pointermove', (e) => {
  if (dragY === null) return;
  const dy = (e.clientY - dragY) / zoom / pitch;
  if (!dragged && Math.abs(e.clientY - dragY) > 6) { dragged = true; tw = null; dragFrom = pos + dy; }
  if (!dragged) return;
  const to = dragFrom - dy, dt = (e.timeStamp - dragT) / 1000;
  if (dt > 0) dragV = dragV * .5 + (to - pos) / dt * .5;
  dragT = e.timeStamp;
  acc = target = pos = to;
  kick();
});
const drop = (e) => {
  if (dragY === null) return;
  dragY = null;
  if (!dragged) return;
  vel = e.timeStamp - dragT < 80 ? dragV : 0; // a finger that stopped has no speed
  turn(Math.round(pos + vel * .1));
};
drum.addEventListener('dragstart', (e) => e.preventDefault()); // a link's native drag would cancel the pointer
addEventListener('pointerup', drop);
addEventListener('pointercancel', drop);
drum.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopImmediatePropagation(); dragged = false; } }, true);
// Hover follows real mouse moves only (not links rolling under a resting cursor) and stays on the last link
// until the pointer leaves the drum, so the gaps between links don't flicker.
drum.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const li = e.target.closest('li');
  const it = li && items[[...list.children].indexOf(li)];
  if (it && it !== hover) { hover = it; light(); }
});
drum.addEventListener('pointerleave', () => { if (hover) { hover = null; light(); } });
items.forEach((it) => {
  it.a.addEventListener('focus', () => { turn(nearest(it.k % N)); light(); });
  it.a.addEventListener('blur', light);
});
addEventListener('resize', () => { if (menuOpen) { measure(); render(); } });

// The section in view: the menu target whose top passed 40% of the screen last (shared anchors: the first item).
// On other pages the link marked aria-current="page" is the start; links to other pages are never "in view".
const current = () => {
  let best = Math.max(0, items.slice(0, N).findIndex((it) => it.a.hasAttribute('aria-current'))), bestTop = -Infinity;
  items.slice(0, N).forEach((it, i) => {
    const id = it.a.getAttribute('href');
    if (!id.startsWith('#')) return;
    const top = id === '#top' ? -Infinity : $(id).getBoundingClientRect().top;
    if (top <= innerHeight * .4 && top > bestTop) { best = i; bestTop = top; }
  });
  return best;
};

let menuOpen = false;
const toggle = (open) => {
  menuOpen = open;
  btn.setAttribute('aria-expanded', open);
  // The button glides to its new place (FLIP): right edge when open, back beside "Start Your Project" on close.
  const from = btn.getBoundingClientRect().left;
  label.textContent = open ? 'Close' : 'Menu';
  document.body.classList.toggle('menu-open', open);
  if (motion) {
    btn.animate([{ transform: `translateX(${from - btn.getBoundingClientRect().left}px)` }, { transform: 'none' }], { duration: open ? 900 : 700, easing: 'cubic-bezier(.2, .7, .1, 1)' });
    if (!open) $('.hero__btns .btn--white').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 300, fill: 'backwards' });
  }
  if (open) {
    menu.hidden = false;
    lenis?.stop();
    hover = null;
    light();
    measure();
    acc = target = current();
    tw = null;
    pos = motion ? target - 2.5 : target;
    render();
    aim(target, 1, .25); // the drum rolls up while the wipe passes the focus line (~.47 s)
    requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
  } else {
    menu.classList.remove('is-open');
    lenis?.start();
    setTimeout(() => { if (!menuOpen) menu.hidden = true; }, motion ? 700 : 0);
  }
};
btn.addEventListener('click', () => toggle(!menuOpen));
menu.addEventListener('click', (e) => e.target.closest('a') && toggle(false));
addEventListener('keydown', (e) => {
  if (!menuOpen) return;
  if (e.key === 'Escape') toggle(false);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const to = Math.round(target) + (e.key === 'ArrowDown' ? 1 : -1);
    items[wrap(to, N)].a.focus({ preventScroll: true });
    turn(to);
  }
});

// "New York, USA · 11:08 AM", live.
const clocks = $$('.js-clock');
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
const tick = () => clocks.forEach((c) => { c.textContent = `New York, USA · ${fmt.format(new Date())}`; });
tick();
setInterval(tick, 30000);

// Footer: the new logo over a dot lattice on the mark's own grid (columns and ±30° lines).
// With motion the pointer lights up nodes and the wireframe between them, a soft wave crosses the lattice
// every few seconds, and the logo assembles once it enters the screen. Without motion both are static.
{
  const foot = $('.footer__bottom');
  const cvs = $('.footer__field', foot);
  const ctx = cvs.getContext('2d');
  const S = 22, W = S * Math.sqrt(3) / 2; // node pitch in a column / between columns
  let nodes = [], w = 0, h = 0;
  const size = () => {
    w = cvs.clientWidth; h = cvs.clientHeight;
    const k = cvs.getBoundingClientRect().width / w || 1; // page zoom above 1440
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cvs.width = Math.round(w * k * dpr); cvs.height = Math.round(h * k * dpr);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    nodes = [];
    for (let c = 0; c * W < w + W; c++) for (let r = -1; r * S < h + S; r++) nodes.push([c * W, r * S + (c % 2) * S / 2]);
  };

  // Pointer, eased: (px, py) chase the cursor, pa fades the spotlight in and out.
  let tx = 0, ty = 0, on = false, px = 0, py = 0, pa = 0;
  const R = 190, WAVE = 8000;
  const light = (x, y, t) => {
    const d = Math.hypot(x - px, y - py), s = pa * Math.max(0, 1 - d / R) ** 2;
    const u = .5 * x + .866 * y, c = -150 + (t % WAVE) / (WAVE * .65) * (.5 * w + .866 * h + 300);
    return s + .35 * Math.exp(-(((u - c) / 80) ** 2));
  };
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ctx.strokeStyle = `rgb(${fgRGB})`;
    ctx.lineWidth = .5;
    for (const [x, y] of nodes) {
      const l = motion ? light(x, y, t) : 0;
      if (l > .03) { // wireframe to the three neighbours ahead: down, right-up, right-down
        ctx.globalAlpha = .16 * Math.min(l, 1);
        ctx.beginPath();
        ctx.moveTo(x, y + S); ctx.lineTo(x, y); ctx.lineTo(x + W, y - S / 2);
        ctx.moveTo(x, y); ctx.lineTo(x + W, y + S / 2);
        ctx.stroke();
      }
      const r = 1 + 1.2 * Math.min(l, 1);
      ctx.globalAlpha = .16 + .6 * Math.min(l, 1);
      ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  };
  new ResizeObserver(() => { size(); draw(performance.now()); }).observe(cvs);

  if (motion) {
    foot.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const b = cvs.getBoundingClientRect(), k = b.width / w;
      tx = (e.clientX - b.left) / k; ty = (e.clientY - b.top) / k;
      if (!on) { px = tx; py = ty; }
      on = true;
    });
    foot.addEventListener('pointerleave', () => { on = false; });

    let raf = 0;
    const frame = (t) => {
      px += (tx - px) * .12; py += (ty - py) * .12; pa += ((on ? 1 : 0) - pa) * .08;
      draw(t);
      raf = requestAnimationFrame(frame);
    };
    new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) raf = requestAnimationFrame(frame);
    }).observe(foot);

    // Logo build, ms: each piece slides 10 units in along its iso axis as an outline (120 apart, 1100 each)
    // and fills from 650; the wordmark is uncovered left to right behind a scan line (500–1700).
    // The legal line fades in with it (CSS, .is-in): it sits in the bottom 10 % the reveal observer skips.
    const logo = $('.flogo', foot);
    const pcs = $$('.pc', logo).map((g) => ({ path: g.firstChild, dx: +g.style.getPropertyValue('--dx'), dy: +g.style.getPropertyValue('--dy') }));
    const clip = $('.flogo__clip', logo), scan = $('.flogo__scan', logo);
    const X0 = 34, X1 = 192;
    const eIO = (x) => (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2), eOut = (x) => 1 - (1 - x) ** 3;
    const ph = (t, s, d) => clamp((t - s) / d);
    clip.setAttribute('width', 0);
    const build = (t0) => {
      const step = (now) => {
        const t = now - t0;
        pcs.forEach(({ path, dx, dy }, j) => {
          const u = ph(t, j * 120, 1100), m = 10 * (1 - eIO(u)), f = eOut(ph(t, j * 120 + 650, 600));
          path.setAttribute('transform', `translate(${(dx * m).toFixed(3)} ${(dy * m).toFixed(3)})`);
          path.style.fillOpacity = f;
          path.style.strokeOpacity = .6 * Math.min(1, u * 4) * (1 - f);
        });
        const u = eIO(ph(t, 500, 1200)), x = X0 + (X1 - X0) * u;
        clip.setAttribute('width', x - X0);
        scan.setAttribute('x1', x); scan.setAttribute('x2', x);
        scan.style.opacity = .8 * Math.sin(Math.PI * u);
        if (t < 1800) return requestAnimationFrame(step);
        pcs.forEach(({ path }) => { path.removeAttribute('transform'); path.removeAttribute('style'); });
        scan.removeAttribute('style');
        logo.classList.add('is-built');
      };
      requestAnimationFrame(step);
    };
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || root.classList.contains('is-loading')) return;
      seen.disconnect();
      foot.classList.add('is-in');
      build(performance.now());
    }, { threshold: .4 });
    seen.observe(logo);
  }
}

// Careers board and blog list: a team / topic filter folds away the other rows (the open application row always stays).
const filters = $$('.filters button');
filters.forEach((b) => b.addEventListener('click', () => {
  filters.forEach((f) => f.setAttribute('aria-pressed', f === b));
  $$('.board__row, .jrow, .jfeat').forEach((row) => {
    const off = b.dataset.team !== 'all' && row.dataset.team !== b.dataset.team && row.dataset.team !== 'any';
    row.classList.toggle('is-off', off);
    row.inert = off;
  });
}));

// ---------- blog ----------
// Newsletter (blog list). No backend yet: a valid email shows the "subscribed" line.
const sub = $('.jsub__form');
if (sub) {
  const input = $('input', sub), err = $('.field__err', sub);
  const check = () => {
    const bad = !input.value.trim() ? 'Enter your email.' : !input.validity.valid ? 'Check the email address.' : '';
    sub.classList.toggle('is-bad', !!bad);
    err.textContent = bad;
    return !bad;
  };
  input.addEventListener('input', () => { if (sub.classList.contains('is-bad')) check(); });
  sub.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!check()) { input.focus(); return; }
    $('.js-sub-email').textContent = input.value.trim();
    sub.hidden = true;
    $('.jsub__sent').hidden = false;
  });
}

// List rows: the post's cover follows the pointer (fine pointers only; CSS hides it elsewhere).
const peek = $('.jpeek');
if (peek && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const img = $('img', peek);
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const step = () => {
    x += (tx - x) * .18; y += (ty - y) * .18;
    peek.style.setProperty('--x', `${x.toFixed(1)}px`);
    peek.style.setProperty('--y', `${y.toFixed(1)}px`);
    raf = Math.abs(tx - x) + Math.abs(ty - y) > .3 ? requestAnimationFrame(step) : 0;
  };
  $$('.jrow > a').forEach((a) => {
    a.addEventListener('pointerenter', (e) => {
      if (!peek.classList.contains('on')) { x = tx = e.clientX; y = ty = e.clientY; step(); }
      if (img.getAttribute('src') !== a.dataset.peek) img.src = a.dataset.peek;
      peek.classList.add('on');
    });
    a.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(step); });
    a.addEventListener('pointerleave', () => peek.classList.remove('on'));
  });
}

// Post page: reading progress (top line and the side figure), the current section in the contents, copy link.
const prose = $('.prose');
if (prose) {
  const pct = $('.js-read');
  const links = $$('.toc a');
  const heads = links.map((a) => document.getElementById(a.hash.slice(1)));
  let shown = -1;
  const update = () => {
    const r = prose.getBoundingClientRect();
    const p = clamp((innerHeight * .6 - r.top) / r.height);
    root.style.setProperty('--p', p.toFixed(4));
    const n = Math.round(p * 100);
    if (n !== shown) { shown = n; pct.textContent = `${n}%`; }
    let on = -1;
    heads.forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * .35) on = i; });
    links.forEach((a, i) => a.classList.toggle('is-on', i === on));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}
$$('.js-copy').forEach((b) => b.addEventListener('click', async () => {
  const label = b.textContent;
  try { await navigator.clipboard.writeText(location.href); b.textContent = b.dataset.done; }
  catch { b.textContent = location.href; }
  setTimeout(() => { b.textContent = label; }, 2000);
}));

// Application form (role pages). There is no backend yet: a valid submit shows the "sent" state.
// Errors show under each field after the first submit and then follow the input.
const form = $('.form');
if (form) {
  form.noValidate = true;
  const cv = $('.drop__input', form);
  const drop = cv.closest('.drop');
  const fileBox = $('.drop__file', drop);
  const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
  const problem = (el) => {
    if (el === cv) {
      const f = cv.files[0];
      if (!f) return 'Attach your CV.';
      if (!/\.(pdf|docx?)$/i.test(f.name)) return 'Use a PDF or Word file.';
      return f.size > 10 * 1048576 ? 'The file is over 10 MB.' : '';
    }
    if (el.validity.valueMissing) return el.type === 'checkbox' ? 'Please agree to continue.' : el.tagName === 'SELECT' ? 'Choose one.' : 'Fill in this field.';
    if (el.validity.typeMismatch) return el.type === 'email' ? 'Check the email address.' : 'Use a full link, starting with https://';
    return '';
  };
  const check = (el) => {
    const msg = problem(el);
    const box = el.closest('.field, .check');
    box.classList.toggle('is-bad', !!msg);
    $('.field__err', box).textContent = msg;
    el.setAttribute('aria-invalid', !!msg);
    return !msg;
  };
  const fields = $$('[required]', form);
  let tried = false;
  fields.forEach((el) => el.addEventListener(el.matches('input[type=text], input[type=email], input[type=url], textarea') ? 'input' : 'change', () => tried && check(el)));
  // A link typed without the scheme ("behance.net/anna") gets https:// on leaving the field.
  $$('input[type=url]', form).forEach((el) => el.addEventListener('blur', () => {
    const v = el.value.trim();
    if (v && !/^https?:\/\//i.test(v)) { el.value = `https://${v}`; if (tried) check(el); }
  }));

  const showFile = () => {
    const f = cv.files[0];
    fileBox.hidden = !f;
    drop.classList.toggle('has-file', !!f);
    if (f) { $('b', fileBox).textContent = f.name; $('span', fileBox).textContent = size(f.size); }
  };
  cv.addEventListener('change', showFile);
  $('.drop__rm', drop).addEventListener('click', () => { cv.value = ''; showFile(); if (tried) check(cv); cv.focus(); });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!e.dataTransfer.files.length) return;
    cv.files = e.dataTransfer.files;
    cv.dispatchEvent(new Event('change'));
  });

  const note = $('textarea', form), counter = $('.field__count', form);
  if (note && counter) note.addEventListener('input', () => { counter.textContent = `${note.value.length} / ${note.maxLength}`; });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    tried = true;
    const bad = fields.filter((el) => !check(el));
    if (bad.length) { bad[0].focus(); return; }
    const send = $('.form__submit', form);
    send.disabled = true;
    send.textContent = 'Sending…';
    setTimeout(() => {
      const sent = $('.sent');
      $('.js-sent-name', sent).textContent = form.elements.namedItem('name').value.trim().split(/\s+/)[0];
      $('.js-sent-email', sent).textContent = form.elements.namedItem('email').value.trim();
      form.hidden = true;
      sent.hidden = false;
      sent.focus({ preventScroll: true });
      if (lenis) lenis.scrollTo(sent, { offset: -160, duration: 1.2 });
      else sent.scrollIntoView({ block: 'center' });
    }, 900);
  });
}

if (motion) {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  lenis?.stop();

  // ---------- split text and wrap images ----------
  // Lines: one masked block per <br> line.
  const splitLines = (el) => {
    el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i)
      .map((h, i) => `<span class="ln"><span class="ln__i" style="--li:${i}">${h.trim()}</span></span>`).join('');
  };
  // On phones the h1 flows freely (its <br> is hidden), so it fades up instead of rising by lines.
  const h1Lines = matchMedia('(min-width: 641px)').matches;
  $$(`${h1Lines ? 'h1, ' : ''}h2, .trust__title, .contact__mail`).forEach(splitLines);

  // Words: every word in its own span, lit up by the scroll position.
  const splitWords = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of n.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const w = document.createElement('span');
        w.className = 'w';
        w.textContent = part;
        frag.append(w);
      }
      n.replaceWith(frag);
    }
    return $$('.w', el);
  };

  // Images get a clipping box, so they can wipe in, zoom and drift inside it.
  $$('.case img, .post img, .method img, .lead__photo img, .studio__photo img, .jfeat__cover img, .acover__img img, .cshot__img img').forEach((img) => {
    const box = document.createElement('div');
    box.className = 'media';
    img.before(box);
    box.append(img);
  });
  $$('.plan').forEach((p) => $$('.plan__list li', p).forEach((li, i) => li.style.setProperty('--li', i)));
  $$('.avatars img').forEach((img, i) => img.style.setProperty('--li', i));

  // ---------- reveals ----------
  const play = (el, d) => { el.style.setProperty('--d', `${d}s`); el.classList.add('in'); };
  const mark = (el, kind) => { el.classList.add('rv'); if (kind) el.classList.add(`rv--${kind}`); };

  // Grid lines draw first, then the crosses.
  const gridDelays = (grid, t) => {
    let v = 0, h = 0, x = 0;
    for (const i of grid.children) {
      const d = i.classList.contains('gl-v') ? t + v++ * .07
        : i.classList.contains('gl-h') ? t + .25 + h++ * .12
        : t + .7 + x++ * .02;
      i.style.setProperty('--d', `${d}s`);
    }
  };
  const heroGrid = $('.hero .grid');
  gridDelays(heroGrid, .2);
  const grids = $$('.grid').filter((g) => g !== heroGrid);
  grids.forEach((g) => gridDelays(g, 0));

  // Hero: one timeline after the preloader, in seconds from the moment it starts to lift.
  const heroSeq = [];
  const seq = (sel, kind, d, step = 0) => $$(sel).forEach((el, i) => { mark(el, kind); heroSeq.push([el, d + i * step]); });
  seq('.hero__logo', 'down', .5);
  seq('.hero__located', 'down', .56);
  seq('.hero__btns', 'down', .62);
  seq('.clients, .hero__back', '', .7);
  seq('.hero__contact', '', .76);
  seq('.hero__services', '', .82);
  seq('.rating', '', .85);
  seq('.hero h1', h1Lines ? 'lines' : '', .9);
  seq('.hero__sub', '', 1.15);
  seq('.hero__main .btns', '', 1.25);
  seq('.latest', 'clip', 1.3);
  seq('.hero__stats li', '', 1.4, .07);
  // careers board and role header
  seq('.board__field > *, .rhead__info', '', 1, .1);
  seq('.board__row > a', '', 1.1, .06);
  seq('.board__note p, .rhead__main .btns', '', 1.4);
  // about: intro, then the four portraits wipe up one after another, names follow
  seq('.aintro__field > *', '', 1, .1);
  seq('.lead .media', 'media', 1.05, .1);
  seq('.lead__txt', '', 1.35, .08);
  seq('.lead__name', 'lines', 1.4, .08);
  // blog: the newest post, then the rows; post page: dek, byline, cover
  seq('.jfeat__side > *', '', 1.1, .08);
  seq('.jfeat__cover .media', 'media', 1.15);
  seq('.jfeat__txt > *', '', 1.35, .07);
  seq('.jrow > a', '', 1.5, .06);
  seq('.rhead__dek, .rhead--post .byline', '', 1.15, .1);
  seq('.acover__img .media', 'media', 1.3);
  // case study: client line with the title, the passport beside the cover
  seq('.ccase__client', '', .9);
  seq('.cpass li', '', 1.35, .05);

  // Everything below the hero reveals on entering the screen. Items of one kind that enter together stagger by `step`.
  const rv = (sel, kind = '', base = 0, step = .08) => $$(sel).forEach((el) => { mark(el, kind); el._rv = { key: sel, base, step }; });
  rv('.trust__title', 'lines');
  rv('.partners li', '', .1, .06);
  rv('.tag', 'clip');
  rv('h2:not(.hero h2)', 'lines', .05);
  rv('.head__sub', '', .25);
  rv('.head__row .btn', '', .3);
  rv('.method .media', 'media');
  rv('.method__body', '', .25);
  rv('.facts li', '', 0, .1);
  rv('.case .media', 'media', 0, .12);
  rv('.case__meta', '', .35, .12);
  rv('.plan', '', 0, .1);
  rv('.review__lbl');
  rv('.review figcaption', '', .2);
  rv('.post .media', 'media', 0, .1);
  rv('.post__data', '', .3, .1);
  rv('.faq details', '', .1, .07);
  // careers
  rv('.ix__lbl span', 'clip');
  rv('.ix__lead', '', .1);
  rv('.ix-work li, .ix-figs li, .ix-list li, .ix-track li, .ix-faq details', '', .15, .06);
  rv('.ix-quote figcaption', '', .2);
  rv('.cta__link', '', .1);
  rv('.cta__body p', '', .25);
  rv('.rsec', '', 0, .08);
  rv('.rcard', '', .2);
  rv('.apply__lbl, .apply__next', '', 0, .1);
  rv('.form > *', '', .1, .04);
  // about
  rv('.tenets__lbl span', 'clip');
  rv('.years li', '', .1, .07);
  rv('.tenets__list li', '', 0, .08);
  rv('.wall__lead', '', .1);
  rv('.wall__grid > li', '', .05, .05);
  rv('.studio .media', 'media');
  // case studies
  rv('.cshot .media', 'media');
  rv('.ccols p, .cshot__cap, .cstack > div', '', .15, .08);
  rv('.studio__info > *', '', .2, .07);
  // blog
  rv('.jsub__lead, .jsub__form', '', .1, .1);
  rv('.toc__in, .aside__in', 'fade', .1);
  rv('.prose > :not(h2):not(blockquote)', '', 0, .04);
  rv('.aauthor__body > *', '', .1, .1);
  rv('.contact__mail', 'lines');
  rv('.footer__brand, .footer__info .info, .footer__nav > div', '', 0, .07);

  const io = new IntersectionObserver((entries) => {
    const n = new Map();
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      io.unobserve(el);
      if (el.classList.contains('grid')) { el.classList.add('in'); continue; }
      const { key, base, step } = el._rv;
      const i = n.get(key) || 0;
      n.set(key, i + 1);
      play(el, base + i * step);
    }
  }, { rootMargin: '0px 0px -10% 0px' });

  const asciiIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      asciiIO.unobserve(e.target);
      decode(e.target);
    }
  }, { rootMargin: '0px 0px -20% 0px' });

  // ---------- scrubbed effects: run every frame while their element is near the screen ----------
  const scrubs = [];
  let dirty = true;
  const near = new IntersectionObserver((entries) => {
    for (const e of entries) e.target._scrub.on = e.isIntersecting;
    dirty = true;
  }, { rootMargin: '25% 0px' });
  const scrub = (el, fn) => {
    const s = { el, fn, on: false };
    el._scrub = s;
    scrubs.push(s);
    near.observe(el);
  };

  // Hero: the photo sinks slower than the page, the copy lifts and fades.
  const hero = $('.hero');
  const heroOut = [$('.hero__main'), $('.hero__stats'), $('.latest')].filter(Boolean);
  scrub(hero, (r) => {
    const s = Math.max(0, -r.top);
    const o = clamp(1 - s / r.height * 1.4);
    hero.style.setProperty('--hy', `${s * .4}px`);
    heroOut.forEach((el) => { el.style.transform = `translate3d(0, ${s * -.15}px, 0)`; el.style.opacity = o; });
  });

  // Images drift inside their boxes.
  $$('.media').forEach((box) => {
    const img = box.firstElementChild;
    scrub(box, (r, vh) => { img.style.translate = `0 ${(clamp((vh - r.top) / (vh + r.height)) - .5) * 7}%`; });
  });

  // ASCII art floats against the scroll; the Pricing one also turns a little.
  asciis.forEach((el) => {
    const turn = el.classList.contains('ascii--pricing');
    scrub(el, (r, vh) => {
      const p = clamp((vh - r.top) / (vh + r.height)) - .5;
      el.style.translate = `0 ${p * -80}px`;
      if (turn) el.style.rotate = `${p * 12}deg`;
    });
  });

  // Facts: the staircase (182 px per step) pulls up into one line, one step at a time. It starts as the list
  // enters the screen and ends when the pinned list reaches the bottom of .facts-pin.
  // p 0–.9 is split into one stage per item: stage 0 fills the first bar, stage k lifts items k…n by one step
  // (item k joins the line) and fills its bar. p .9–1: the fills fade out, leaving one grey line.
  const factsPin = $('.facts-pin');
  const facts = $('.facts');
  const factItems = facts ? $$('li', facts) : [];
  if (factsPin) scrub(factsPin, (r, vh) => {
    const a = Math.max(0, vh * .9 - r.top);
    const b = Math.max(0, r.bottom - facts.getBoundingClientRect().bottom);
    const p = a + b ? a / (a + b) : 1;
    const n = factItems.length;
    const stage = (k) => { const t = clamp(p / .9 * n - k); return t * t * (3 - 2 * t); };
    const fade = 1 - clamp((p - .9) / .1);
    let lift = 0;
    factItems.forEach((li, i) => {
      const s = stage(i);
      if (i) lift += 1 - s;
      li.style.transform = `translate3d(0, ${(182 * lift).toFixed(1)}px, 0)`;
      li.style.setProperty('--fill', s.toFixed(3));
      li.style.setProperty('--fill-o', fade.toFixed(3));
    });
  });

  // About text and the quote light up word by word as they pass the middle of the screen.
  $$('.about__text, blockquote, .story__text').forEach((el) => {
    const words = splitWords(el);
    const n = words.length;
    scrub(el, (r, vh) => {
      const k = clamp((vh * .9 - r.top) / (vh * .35 + r.height)) * (n + 6);
      words.forEach((w, i) => { w.style.opacity = .16 + .84 * clamp((k - i) / 6); });
    });
  });

  let lastY = -1;
  addEventListener('resize', () => { dirty = true; });
  const loop = (t) => {
    lenis?.raf(t);
    const y = scrollY;
    if (y !== lastY || dirty) {
      lastY = y;
      dirty = false;
      const vh = innerHeight;
      for (const s of scrubs) if (s.on) s.fn(s.el.getBoundingClientRect(), vh);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // In-page links glide with Lenis.
  if (lenis) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      const target = id === '#top' ? 0 : $(id);
      if (target === null) return;
      e.preventDefault();
      lenis.scrollTo(target, { duration: 1.6, force: true });
    });
  }

  // ---------- preloader → hero ----------
  const intro = () => {
    root.classList.remove('is-loading');
    lenis?.start();
    hero.classList.add('in');
    heroGrid.classList.add('in');
    heroSeq.forEach(([el, d]) => play(el, d));
    $$('.rv').filter((el) => el._rv).forEach((el) => io.observe(el));
    grids.forEach((g) => io.observe(g));
    asciis.forEach((el) => asciiIO.observe(el));
  };

  // Only the home page has the preloader; other pages start the intro as soon as the fonts are in.
  const pre = $('.pre');
  if (!pre) document.fonts.ready.then(intro);
  else {
    const num = $('.pre__num');
    const stage = $('.pre__stage');
    const svgNS = 'http://www.w3.org/2000/svg';

    // Mark geometry (logo.svg units: mark 27.713 × 32 on a 30° iso grid, the whole logo 181.5 × 32).
    // Four pieces: A (top-left chevron), B (bottom-left hook), D and C (the same two turned 180°). Each starts as
    // a plain band (P) that grows out of its corner (0), then point 3 is pulled out to the final shape (F).
    const flip = (pts) => pts.map(([x, y]) => [27.713 - x, 32 - y]);
    const A_F = [[13.856, 0], [0, 8], [0, 13.333], [4.619, 16], [4.619, 10.667], [13.856, 5.333]];
    const A_P = A_F.map((p, i) => (i === 3 ? [0, 13.333] : p));
    const B_F = [[13.856, 10.667], [0, 18.667], [0, 24], [9.238, 29.333], [13.856, 26.667], [13.856, 21.333], [9.238, 24], [4.619, 21.333], [13.856, 16]];
    const B_P = B_F.map((p, i) => (i >= 3 && i <= 6 ? [4.619, 21.333] : p));
    const pieces = [[A_P, A_F], [B_P, B_F], [flip(A_P), flip(A_F)], [flip(B_P), flip(B_F)]].map(([P, F]) => ({ P, F }));
    const mix = (a, b, e) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * e, p[1] + (b[i][1] - p[1]) * e]);

    // cubic-bezier(x1, y1, x2, y2) as a function of progress 0..1
    const bez = (x1, y1, x2, y2) => (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      const f = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 20; i++) { t = (lo + hi) / 2; if (f(t, x1, x2) < x) lo = t; else hi = t; }
      return f(t, y1, y2);
    };
    // Soft starts everywhere: in-out for anything that travels, a gentle out for what settles.
    const eIO = bez(.45, 0, .25, 1), eMove = bez(.65, 0, .35, 1), eSoft = bez(.22, 1, .36, 1);
    const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

    // Timeline, ms. Build: pieces 180 apart, 950 each on one eased progress (the band grows over its first 62 %,
    // the vertex pulls out over the last 62 %, blended). The fill starts 200 before the build ends, with no wait;
    // the mark then glides into the logo lockup (300–1300) while the wordmark rises (650–1600), curtain at 1850.
    const small = matchMedia('(max-width: 767px)').matches;
    const K = small ? .85 : 1;
    const BUILT = (3 * 180 + 950) * K;
    const SIZE = small ? 56 : 72, LOCK = small ? 32 : 44; // mark height while building / logo height at the end
    const ph = (t, s, d) => clamp((t - s * K) / (d * K));

    // Guides: every edge of the four final pieces, extended across the screen (deduped by direction + offset).
    const guides = [];
    pieces.forEach(({ F }) => F.forEach((p, i) => {
      const q = F[(i + 1) % F.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      let dx = (q[0] - p[0]) / len, dy = (q[1] - p[1]) / len;
      if (dx < -1e-3 || (Math.abs(dx) < 1e-3 && dy < 0)) { dx = -dx; dy = -dy; }
      const key = `${dx.toFixed(2)},${dy.toFixed(2)},${(p[0] * dy - p[1] * dx).toFixed(1)}`;
      if (small && dx > .5 && dy < 0) return; // phones: verticals and one diagonal only
      if (guides.some((g) => g.key === key)) return;
      guides.push({ key, p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d: [dx, dy], el: $('.pre__guides').appendChild(document.createElementNS(svgNS, 'line')) });
    }));
    const polys = pieces.map(() => $('.pre__mark').appendChild(document.createElementNS(svgNS, 'polygon')));
    const lock = $('.pre__lock'), wordmark = $('.pre__word');

    let tFill = 0;
    const draw = (t) => {
      const VW = stage.clientWidth, VH = stage.clientHeight;
      stage.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
      const fill = tFill ? t - tFill : -1; // ms since the fill started
      const fade = fill < 0 ? 1 : 1 - eIO(clamp(fill / (700 * K)));

      // Mark centred while it builds, then the whole logo centred at the end.
      const m = fill < 0 ? 0 : eMove(ph(fill, 300, 1000));
      const s0 = SIZE / 32, s1 = LOCK / 32;
      const s = s0 + (s1 - s0) * m;
      const ox = VW / 2 - (13.856 * s0 + (90.75 * s1 - 13.856 * s0) * m), oy = VH / 2 - 16 * s;
      lock.setAttribute('transform', `translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${s.toFixed(4)})`);
      const w = fill < 0 ? 0 : eSoft(ph(fill, 650, 950));
      wordmark.setAttribute('transform', `translate(-7.33 ${(36 * (1 - w)).toFixed(2)})`);

      // Guides stay with the build position (they fade out before the mark moves far).
      const px = ([x, y]) => [VW / 2 + (x - 13.856) * s0, VH / 2 + (y - 16) * s0];
      const L = (small ? 140 : Math.hypot(VW, VH)) * eSoft(ph(t, 0, 1400));
      guides.forEach(({ p, d, el }) => {
        const [x, y] = px(p);
        el.setAttribute('x1', x - d[0] * L); el.setAttribute('y1', y - d[1] * L);
        el.setAttribute('x2', x + d[0] * L); el.setAttribute('y2', y + d[1] * L);
        el.style.opacity = .1 * fade;
      });

      pieces.forEach(({ P, F }, j) => {
        const el = polys[j], t0 = j * 180, u = eIO(ph(t, t0, 950));
        const g = smooth(0, .62, u), v = smooth(.38, 1, u);
        const band = P.map(([x, y]) => [P[0][0] + (x - P[0][0]) * g, P[0][1] + (y - P[0][1]) * g]);
        const shape = mix(band, F, v);
        const on = smooth(0, .15, u) * (1 - smooth(.8, 1, u)); // brighter outline while it forms
        const f = fill < 0 ? 0 : eIO(ph(fill, j * 80, 700));
        el.setAttribute('points', shape.map((p) => p.map((n) => n.toFixed(3)).join(',')).join(' '));
        el.style.opacity = u > 0 ? 1 : 0;
        el.style.fill = `rgb(${fgRGB} / ${.1 + .9 * f})`;
        el.style.strokeOpacity = (.45 + .55 * on) * fade;
      });
    };

    const t0 = performance.now();
    const tasks = [
      document.fonts.ready,
      new Promise((res) => { const im = new Image(); im.onload = im.onerror = res; im.src = 'assets/img/hero.jpg'; }),
      new Promise((res) => (document.readyState === 'complete' ? res() : addEventListener('load', res, { once: true }))),
    ];
    let loaded = 0;
    tasks.forEach((t) => t.then(() => loaded++));
    let v = 0;
    const load = (now) => {
      const time = now - t0;
      const done = loaded === tasks.length || time > 6000;
      // Never stuck: the counter eases toward what has loaded, and never runs ahead of the build.
      // If loading is slower, the outlined mark simply waits; the white fill is the "ready" signal.
      const built = BUILT - 200 * K;
      const target = Math.min(clamp(time / built), done ? 1 : .15 + loaded / tasks.length * .7);
      v += (target - v) * .2;
      if (done && target === 1 && v > .98) v = 1;
      pre.style.setProperty('--p', v);
      num.textContent = String(Math.round(v * 100)).padStart(3, '0');
      if (done && time >= built && !tFill) {
        tFill = time;
        setTimeout(() => {
          pre.classList.add('out');
          setTimeout(intro, 200);
          setTimeout(() => pre.remove(), 1600);
        }, 1850 * K);
      }
      draw(time);
      // Stop drawing once the logo has settled (1600), before the curtain: the frame is final and nothing re-centres.
      if (!tFill || time - tFill < 1700 * K) requestAnimationFrame(load);
    };
    requestAnimationFrame(load);
  }

  window.PM_READY = true;
}
