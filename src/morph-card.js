// Morph card: one card with two faces, ported from the React "Reading Morph Card" to plain JavaScript.
// At rest it is a dark, full-bleed picture with the car's name, four facts and a frosted button.
// Hover it (or tab to it, or tap it) and the picture shrinks into a rounded frame that becomes a
// carousel of close-ups, the name slides under it and grows, and the text and controls settle in.
//
// Both faces are laid out for real as hidden "ghosts" and measured; one spring value then moves every
// live layer between its two boxes. Text is drawn twice, light and dark, and cut at the picture's edge,
// so it is always readable while it crosses it.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lead = (p, k) => 1 - (1 - clamp01(p)) ** k;
const ringOffset = (j, s, n) => j + n * Math.round((s - j) / n) - s;
const inkCut = (y, h, fb) => { const cut = Math.min(Math.max(fb - y, 0), h); return [h - cut, cut]; };
// one exact step of a critically damped spring: no overshoot, can turn round half-way
function springStep(x, v, target, omega, dt) {
  const d = x - target, c = v + omega * d, e = Math.exp(-omega * dt);
  return [target + (d + c * dt) * e, (c - omega * (d + c * dt)) * e];
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const R_OUT = 26, INSET = 8, R_IN = R_OUT - INSET;
// on phones nothing changes size while it moves (that made every frame slow): the picture is cut and scaled instead
const lite = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
const OMEGA = lite ? 9 : 6;
const arrow = (d) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

// { title, author, synopsis, stats: [{ value, label, restOnly }], scenes: [{ src, alt }], resumeLabel, onResume, onWarm }
export function morphCard({ title, author, synopsis, stats, scenes, resumeLabel, onResume, onWarm }) {
  const n = scenes.length;
  const card = document.createElement('div');
  card.className = lite ? 'rmc-card lite' : 'rmc-card';
  card.tabIndex = 0;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', `${author} ${title}`);
  const stat = (s) => `<span class="rmc-sv">${esc(s.value)}</span><span class="rmc-sl">${esc(s.label)}</span>`;
  const inks = (html) => `<span class="rmc-inkl">${html}</span><span class="rmc-inkd" aria-hidden="true">${html}</span>`;
  card.innerHTML = `
    <div class="rmc-ghost rmc-ghost-a" aria-hidden="true">
      <div class="rmc-head"><div class="rmc-headtxt"><span class="rmc-t">${esc(title)}</span><span class="rmc-a">${esc(author)}</span></div><span class="rmc-gbtn">${esc(resumeLabel)}</span></div>
      <div class="rmc-gstats">${stats.map((s, i) => `<div style="position:relative">${i ? '<span class="rmc-gdiv"></span>' : ''}<div class="rmc-gstat"><span class="rmc-gs">${stat(s)}</span></div></div>`).join('')}</div>
    </div>
    <div class="rmc-ghost rmc-ghost-b" aria-hidden="true">
      <div class="rmc-gframe"></div>
      <div class="rmc-body"><span class="rmc-t">${esc(title)}</span><span class="rmc-a">${esc(author)}</span><p class="rmc-syn">${esc(synopsis)}</p>
        <div class="rmc-foot"><div class="rmc-gstats">${stats.filter((s) => !s.restOnly).map((s) => `<div class="rmc-gstat"><span class="rmc-gs">${stat(s)}</span></div>`).join('')}</div><span class="rmc-gbtn">${esc(resumeLabel)}</span></div></div>
    </div>
    <div class="rmc-frame">
      ${scenes.map((s, j) => `<img class="rmc-slide" ${j ? 'data-' : ''}src="${s.src}" alt="${j ? '' : esc(s.alt)}" loading="lazy" decoding="async" draggable="false">`).join('')}
      <div class="rmc-scrim"></div>
      <div class="rmc-ctl">
        <button type="button" class="rmc-arrow" data-go="-1" style="left:10px" aria-label="Previous picture">${arrow('M10 3.5 5.5 8l4.5 4.5')}</button>
        <button type="button" class="rmc-arrow" data-go="1" style="right:10px" aria-label="Next picture">${arrow('M6 3.5 10.5 8 6 12.5')}</button>
        <div class="rmc-dots">${scenes.map((_, j) => `<button type="button" class="rmc-dot" data-to="${j}" aria-label="Picture ${j + 1} of ${n}"></button>`).join('')}</div>
      </div>
    </div>
    <div class="rmc-live rmc-ink rmc-title">${inks(`<span class="rmc-t">${esc(title)}</span>`)}</div>
    <div class="rmc-live rmc-ink rmc-author">${inks(`<span class="rmc-a">${esc(author)}</span>`)}</div>
    <p class="rmc-live rmc-syn rmc-synopsis">${esc(synopsis)}</p>
    ${stats.map((s) => `<div class="rmc-live rmc-ink rmc-stat">${inks(stat(s))}</div>`).join('')}
    ${stats.slice(1).map(() => '<div class="rmc-live rmc-div" aria-hidden="true"></div>').join('')}
    <div class="rmc-btnshadow" aria-hidden="true"></div>
    <button type="button" class="rmc-btn" aria-label="${esc(resumeLabel)}: ${esc(author)} ${esc(title)}"><span class="rmc-glass"></span><span class="rmc-solid"></span><span class="rmc-bl rmc-bl-l">${esc(resumeLabel)}</span><span class="rmc-bl rmc-bl-d" aria-hidden="true">${esc(resumeLabel)}</span></button>`;

  const q = (s) => card.querySelector(s), qa = (s) => [...card.querySelectorAll(s)];
  const A = q('.rmc-ghost-a'), B = q('.rmc-ghost-b');
  const L = {
    frame: q('.rmc-frame'), scrim: q('.rmc-scrim'), ctl: q('.rmc-ctl'), title: q('.rmc-title'), author: q('.rmc-author'),
    btn: q('.rmc-btn'), shadow: q('.rmc-btnshadow'), glass: q('.rmc-glass'), solid: q('.rmc-solid'), labelL: q('.rmc-bl-l'), labelD: q('.rmc-bl-d'),
    syn: q('.rmc-synopsis'), slides: qa('.rmc-slide'), stats: qa('.rmc-stat'), dividers: qa('.rmc-div'), dots: qa('.rmc-dot'),
  };
  let geo = null, index = 0, raf = 0, last = 0;
  let m0 = 0, mv = 0, s0 = 0, sv = 0, goal = 0;
  const on = { hover: false, focus: false, tap: false };

  const place = (el, b) => { el.style.transform = `translate3d(${b.x}px,${b.y}px,0)`; };
  const size = (el, b) => { el.style.width = `${b.w}px`; el.style.height = `${b.h}px`; };
  const ink = (el, b, fb) => {
    const c = inkCut(b.y, b.h, fb);
    el.children[0].style.clipPath = `inset(0 -40px ${c[0]}px -40px)`;
    el.children[1].style.clipPath = `inset(${c[1]}px -40px 0 -40px)`;
  };
  function draw() {
    if (!geo) return;
    const g = geo, m = seg(m0, 0, 1);
    // the frame leads a little, text more and the button most, so all is clear of the edge before the rest arrives
    const mf = lead(m, 1.5), mt = lead(m, 2.4), mb = lead(m, 3);
    const at = ([a, b], k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) });
    const f = at(g.frame, mf), fb = f.y + f.h;
    if (lite) {
      const a = g.frame[0];
      L.frame.style.clipPath = `inset(${f.y - a.y}px ${a.x + a.w - f.x - f.w}px ${a.y + a.h - f.y - f.h}px ${f.x - a.x}px round ${lerp(R_OUT + 1, R_IN, mf)}px)`;
    } else {
      place(L.frame, f); size(L.frame, f);
      L.frame.style.borderRadius = `${lerp(R_OUT + 1, R_IN, mf)}px`;
    }
    L.scrim.style.opacity = 1 - seg(m, 0, 0.5);
    const ctl = seg(m, 0.9, 1);
    L.ctl.style.opacity = ctl;
    L.ctl.style.visibility = ctl > 0.6 ? 'visible' : 'hidden';
    L.slides.forEach((img, j) => {
      const o = ringOffset(j, s0, n), near = Math.abs(o) < 0.999;
      if (lite) { // a square picture as tall as the cut-out, its middle on the middle of the cut-out
        const a = g.frame[0], side = Math.max(f.w, f.h), k = side / Math.max(a.w, a.h);
        img.style.transform = `translate3d(${f.x - a.x + f.w / 2 - Math.max(a.w, a.h) / 2 + (near ? o * f.w : 2 * f.w)}px,${f.y - a.y + f.h * 0.5 - Math.max(a.w, a.h) / 2 - (side - f.h) * 0.05}px,0) scale(${k})`;
      } else img.style.transform = `translate3d(${near ? o * f.w : 2 * f.w}px,0,0)`;
      img.style.visibility = near ? 'visible' : 'hidden';
    });
    const t = at(g.title, mt);
    if (lite) { const k = lerp(27, 31, mt) / 31; L.title.style.transform = `translate3d(${t.x}px,${t.y}px,0) scale(${k})`; ink(L.title, { ...t, y: t.y / k, h: t.h / k }, fb / k); }
    else { place(L.title, t); L.title.style.width = `${t.w + 1}px`; L.title.style.fontSize = `${lerp(27, 31, mt)}px`; ink(L.title, t, fb); }
    const a = at(g.author, mt);
    place(L.author, a); if (!lite) L.author.style.width = `${a.w + 1}px`; ink(L.author, a, fb);
    const b = at(g.btn, mb), cut = inkCut(b.y, b.h, fb);
    place(L.btn, b); size(L.btn, b); place(L.shadow, b); size(L.shadow, b);
    L.shadow.style.opacity = cut[1] / Math.max(b.h, 1);
    L.glass.style.clipPath = L.labelL.style.clipPath = `inset(0 0 ${cut[0]}px 0)`;
    L.solid.style.clipPath = L.labelD.style.clipPath = `inset(${cut[1]}px 0 0 0)`;
    g.stats.forEach((p, i) => {
      const r = at(p, m);
      place(L.stats[i], r); ink(L.stats[i], r, fb);
      L.stats[i].style.opacity = stats[i].restOnly ? 1 - seg(m, 0, 0.25) : 1;
    });
    g.dividers.forEach((d, i) => { place(L.dividers[i], d); L.dividers[i].style.height = `${d.h}px`; L.dividers[i].style.opacity = 1 - seg(m, 0, 0.2); });
    const syn = seg(m, 0.84, 1);
    L.syn.style.transform = `translate3d(${g.synopsis.x}px,${g.synopsis.y + (1 - syn) * 8}px,0)`;
    L.syn.style.width = `${g.synopsis.w}px`;
    L.syn.style.opacity = syn;
  }
  function measure() {
    const cr = card.getBoundingClientRect();
    if (!cr.width) return;
    const z = cr.width / card.offsetWidth; // the page is zoomed to fit laptops: measure in the card's own pixels
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: (b.left - cr.left) / z, y: (b.top - cr.top) / z, w: b.width / z, h: b.height / z }; };
    const sa = [...A.querySelectorAll('.rmc-gs')].map(r), sb = [...B.querySelectorAll('.rmc-gs')].map(r);
    let bi = 0;
    const both = (s) => [r(A.querySelector(s)), r(B.querySelector(s))];
    geo = {
      frame: [{ x: -1, y: -1, w: cr.width / z + 2, h: cr.height / z + 2 }, r(B.querySelector('.rmc-gframe'))],
      title: both('.rmc-t'), author: both('.rmc-a'), btn: both('.rmc-gbtn'),
      stats: sa.map((a, i) => {
        if (!stats[i].restOnly) return [a, sb[bi++] || a];
        const prev = sb[Math.max(bi - 1, 0)] || a, prevA = sa[Math.max(i - 1, 0)];
        return [a, { x: prev.x + (a.x - prevA.x), y: prev.y, w: a.w, h: a.h }];
      }),
      dividers: [...A.querySelectorAll('.rmc-gdiv')].map(r),
      synopsis: r(B.querySelector('.rmc-syn')),
    };
    if (lite) {
      const [a, b] = geo.frame, side = Math.max(a.w, a.h);
      place(L.frame, a); size(L.frame, a);
      for (const img of L.slides) img.style.width = img.style.height = `${side}px`;
      place(L.ctl, { x: b.x - a.x, y: b.y - a.y }); size(L.ctl, b);
      L.title.style.width = `${geo.title[1].w + 1}px`; L.title.style.fontSize = '31px';
      L.author.style.width = `${Math.max(geo.author[0].w, geo.author[1].w) + 1}px`;
    }
    draw();
  }
  function step(now) {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    [m0, mv] = springStep(m0, mv, goal, OMEGA, dt);
    [s0, sv] = springStep(s0, sv, index, 7.5, dt);
    const done = Math.abs(m0 - goal) < 5e-4 && Math.abs(mv) < 5e-3 && Math.abs(s0 - index) < 5e-4 && Math.abs(sv) < 5e-3;
    if (done) { m0 = goal; s0 = index; mv = sv = 0; }
    draw();
    raf = done ? 0 : requestAnimationFrame(step);
  }
  const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };
  function sync() {
    const open = on.hover || on.focus || on.tap;
    card.dataset.open = open;
    goal = open ? 1 : 0;
    if (open) { // the close-ups are only fetched once somebody looks at the card
      const fetchAll = () => { for (const img of L.slides) if (img.dataset.src) { img.loading = 'eager'; img.src = img.dataset.src; delete img.dataset.src; } };
      if (lite) setTimeout(fetchAll, 650); else fetchAll(); // not while the card is turning
      onWarm?.();
    }
    kick();
  }
  function setIndex(i) {
    index = i;
    const c = ((i % n) + n) % n;
    L.dots.forEach((d, j) => d.setAttribute('aria-current', String(j === c)));
    L.slides.forEach((img, j) => { img.alt = j === c ? scenes[j].alt : ''; img.toggleAttribute('aria-hidden', j !== c); });
    kick();
  }
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { on.hover = true; sync(); } });
  card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { on.hover = false; sync(); } });
  card.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { on.focus = true; sync(); } });
  card.addEventListener('focusout', (e) => { if (!card.contains(e.relatedTarget)) { on.focus = false; sync(); } });
  let touch = false;
  card.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.go) return setIndex(index + +b.dataset.go);
    if (b?.dataset.to) { let d = +b.dataset.to - (((index % n) + n) % n); if (d > n / 2) d -= n; if (d < -n / 2) d += n; return setIndex(index + d); }
    if (b || !touch) return onResume(); // the button, or a mouse click anywhere on the card
    on.tap = !on.tap; sync(); // a tap turns the card over
  });
  document.addEventListener('pointerdown', (e) => { if (on.tap && !card.contains(e.target)) { on.tap = false; sync(); } });
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { on.focus = on.tap = false; sync(); return; }
    if (e.key === 'Enter' && e.target === card) { onResume(); return; }
    if (!goal || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    setIndex(index + (e.key === 'ArrowRight' ? 1 : -1));
  });
  new ResizeObserver(measure).observe(card);
  document.fonts?.ready.then(measure);
  setIndex(0);
  return card;
}
