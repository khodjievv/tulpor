// The big model name behind the car: an endless ribbon that glides past, solid then outlined, with a light
// running across the letters. It rushes by when the car changes and settles back to a slow drift.
let run = null, raf = 0;
export function letters(el, text) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pair = `<span class="mk-w mk-solid">${esc}</span><span class="mk-w mk-line">${esc}</span>`;
  el.innerHTML = `<div class="mk-track">${pair}</div>`;
  const track = el.firstChild;
  const start = () => {
    if (!track.isConnected) return;
    track.innerHTML = pair;
    const unit = track.scrollWidth; // one solid + one outlined name
    if (!unit) return;
    track.innerHTML = pair.repeat(Math.ceil((el.clientWidth || innerWidth) / unit) + 1);
    const at = run?.effect?.target === track ? run.effect.getComputedTiming().progress : 0;
    const rate = run?.playbackRate || 1;
    run?.cancel();
    const ms = (unit / el.clientWidth) * 26000; // one screen width in 26 seconds
    run = track.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-unit}px,0,0)` }], { duration: ms, iterations: Infinity });
    run.currentTime = ms * (at || 0);
    run.playbackRate = rate;
  };
  start();
  document.fonts?.ready.then(start);
  el.__start = start;
}
export function rush(peak = 16) { // a burst of speed that melts away
  cancelAnimationFrame(raf);
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 2200);
    if (run) run.playbackRate = 1 + (peak - 1) * (1 - k) ** 3;
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
let late;
addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => document.getElementById('mark')?.__start?.(), 200); });
