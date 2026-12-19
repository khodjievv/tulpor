// "Make it yours": a monthly payment calculator and a side by side of two cars. Everything is worked out on the visitor's device.
const $ = (s) => document.querySelector(s);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function monthly(price, downPct, months, rate) {
  const loan = price * (1 - downPct / 100), r = rate / 1200;
  const pay = r ? (loan * r) / (1 - (1 + r) ** -months) : loan / months;
  return { loan, pay, down: price - loan, interest: pay * months - loan };
}

const num = (c, label) => parseFloat(String(c.specs.find((s) => s.label === label)?.value ?? '').replace(',', '.'));
const ROWS = [ // label, value, how it is written, true = more is better
  ['Power', (c) => num(c, 'Power'), (v) => `${v} hp`, true],
  ['0–100 km/h', (c) => num(c, 'Acceleration'), (v) => `${v} s`, false],
  ['Top speed', (c) => num(c, 'Top Speed'), (v) => `${v} km/h`, true],
  ['Seats', (c) => num(c, 'Passenger'), (v) => String(v), true],
  ['Price from', (c) => c.price, money, false],
];

export function makePlan(cars, { picture, show }) {
  const name = (c) => `${c.make} ${c.model}`;
  const options = cars.map((c) => `<option value="${c.id}">${esc(name(c))} (${c.year})</option>`).join('');
  const byId = (id) => cars.find((c) => c.id === id);
  const car = $('#fCar'), rival = $('#fRival'), down = $('#pDown'), rate = $('#pRate');
  car.innerHTML = rival.innerHTML = options;
  let shown = 0, raf = 0;

  function count(to) { // the big number rolls to its new value
    cancelAnimationFrame(raf);
    const from = shown, t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 420)), e = 1 - (1 - p) ** 3;
      shown = from + (to - from) * e;
      $('#pPay').textContent = money(shown);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  const terms = () => ({ months: +document.querySelector('[name=months]:checked').value, downPct: +down.value, rate: +rate.value });
  function plan() {
    const c = byId(car.value), t = terms();
    const m = monthly(c.price, t.downPct, t.months, t.rate);
    for (const r of [down, rate]) r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
    $('#pDownV').textContent = `${t.downPct}% · ${money(m.down)}`;
    $('#pRateV').textContent = `${t.rate}% a year`;
    $('#pPrice').textContent = money(c.price);
    $('#pLoan').textContent = money(m.loan);
    $('#pInterest').textContent = money(m.interest);
    $('#pTotal').textContent = money(c.price + m.interest);
    count(m.pay);
  }
  function versus() {
    const pair = [byId(car.value), byId(rival.value)];
    $('#vsCars').innerHTML = pair.map((c) => `<button type="button" class="vs-car" data-id="${c.id}" aria-label="Show the ${esc(name(c))} in 3D"><span class="vs-pic"><img src="${picture(c)}" alt="" loading="lazy" width="1200" height="750" /></span><b>${esc(c.model)}</b><span>${esc(c.make)}</span></button>`).join('<i aria-hidden="true">vs</i>');
    $('#vsRows').innerHTML = ROWS.map(([label, get, write, more]) => {
      const v = pair.map(get), top = Math.max(...v);
      const best = v[0] === v[1] ? -1 : (v[0] > v[1]) === more ? 0 : 1;
      const side = (i) => `<div class="vs-side${best === i ? ' best' : ''}"><span class="vs-bar"><i style="transform:scaleX(${(v[i] / top).toFixed(3)})"></i></span><b>${write(v[i])}</b></div>`;
      return `<li>${side(0)}<span class="vs-label">${label}</span>${side(1)}</li>`;
    }).join('');
  }

  for (const el of [down, rate]) el.addEventListener('input', plan);
  $('#pMonths').addEventListener('change', plan);
  rival.addEventListener('change', () => { rival.dataset.set = 1; versus(); });
  car.addEventListener('change', () => { plan(); versus(); });
  $('#planForm').addEventListener('submit', (e) => e.preventDefault());
  $('#vsCars').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) show(b.dataset.id); });
  $('#pShare').addEventListener('click', async () => {
    const c = byId(car.value), t = terms(), m = monthly(c.price, t.downPct, t.months, t.rate), note = $('#formNote');
    const text = `${name(c)} (${c.year}), from ${money(c.price)}\nFirst payment: ${money(m.down)} (${t.downPct}%)\nThen about ${money(m.pay)} a month for ${t.months} months at ${t.rate}% a year\nEstimate from Tulpor`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'My car plan', text, url: location.origin }); note.textContent = 'Plan shared.'; }
      else { await navigator.clipboard.writeText(`${text}\n${location.origin}`); note.textContent = 'Plan copied. Paste it into any message.'; }
    } catch (err) { if (err.name !== 'AbortError') note.textContent = 'Could not share from this browser. A screenshot works too.'; }
  });

  return (c) => { // the car in the showroom changed
    car.value = c.id;
    if (rival.value === c.id || !rival.dataset.set) {
      const near = cars.filter((x) => x.id !== c.id).sort((a, b) => (a.body !== c.body) - (b.body !== c.body) || Math.abs(a.price - c.price) - Math.abs(b.price - c.price))[0];
      rival.value = near.id;
    }
    plan(); versus();
  };
}
