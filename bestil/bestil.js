'use strict';
// Formular til bestilling af live. Ligger på GitHub Pages og taler direkte med Supabase,
// så den virker, uanset om teknikkens Mac er tændt. Nøglen står efter # i linket (sendes aldrig til GitHub).
// Tider: redaktøren vælger, om tiderne er dansk tid eller lokal tid (den tidszone, teknik arbejder i).
// Under hvert felt vises samme tid i den anden zone, så der aldrig er tvivl.
const token = (/(?:^#|[#&])k=([a-f0-9]{32})/.exec(location.hash) || [])[1] || '';
const $ = (id) => document.getElementById(id);
const f = $('f');
const C = window.BESTIL || {};
const DK = 'Europe/Copenhagen';
let zones = [{ id: DK, navn: 'Dansk tid' }], tz = '';
async function rpc(fn, args) {
  const r = await fetch(`${C.url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store',
    headers: { apikey: C.anonKey, Authorization: `Bearer ${C.anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || 'Fejl ' + r.status);
  return j;
}

// ---- tidszoner (kun browserens egen Intl – ingen fremmed kode) ----
function parts(t, z) {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t)) o[p.type] = p.value;
  return o;
}
const offMin = (z, t) => { const p = parts(t, z); return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(t / 60000) * 60000) / 60000; };
// vægur-tid (dato + TT:MM) i zonen z → tidspunkt
function instant(date, hm, z) {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
  const g = Date.UTC(y, m - 1, d, h, mi);
  let t = g - offMin(z, g) * 60000;
  t = g - offMin(z, t) * 60000;
  return t;
}
const clk = (t, z) => { const p = parts(t, z); return `${p.hour}:${p.minute}`; };
const ymd = (t, z) => { const p = parts(t, z); return `${p.year}-${p.month}-${p.day}`; };
const offset = (z, t = Date.now()) => (new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(t).find((p) => p.type === 'timeZoneName') || {}).value || '';
const city = (z) => z.split('/').pop().replace(/_/g, ' ');
const zname = (z) => (z === DK ? 'dansk tid' : `lokal tid (${city(z)})`);
const dayTxt = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString('da-DK', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); };

function paintZones() {
  const box = $('tz');
  box.textContent = '';
  for (const z of zones) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.v = z.id; b.className = z.id === tz ? 'on' : '';
    b.append(z.id === DK ? 'Dansk tid' : `Lokal tid · ${city(z.id)}`);
    const s = document.createElement('small'); s.textContent = `${offset(z.id)} · nu ${clk(Date.now(), z.id)}`; b.append(s);
    b.onclick = () => { tz = z.id; $('tzbox').classList.remove('bad'); paintZones(); paintConv(); };
    box.append(b);
  }
}
// "= 20:00 lokal tid (Istanbul)" under hvert tidsfelt
function paintConv() {
  const v = (n) => f.elements[n].value.trim();
  for (const el of document.querySelectorAll('[data-conv]')) {
    const n = el.dataset.conv, hm = v(n).replace('.', ':');
    el.textContent = '';
    if (zones.length < 2 || !tz || !v('date') || !/^\d{1,2}:\d{2}$/.test(hm)) continue;
    const t = instant(v('date'), hm, tz);
    el.textContent = zones.filter((z) => z.id !== tz).map((z) => `= ${clk(t, z.id)} ${zname(z.id)}${ymd(t, z.id) !== v('date') ? ` (${dayTxt(ymd(t, z.id))})` : ''}`).join(' · ');
  }
}
for (const n of ['date', 'from', 'to', 'showStart']) f.elements[n].addEventListener('input', paintConv);
const mem = (() => { try { return JSON.parse(localStorage.getItem('wm-bestil') || '{}'); } catch { return {}; } })();
for (const k of ['obName', 'obMail', 'plName', 'plMail']) if (mem[k]) f.elements[k].value = mem[k];

async function boot() {
  if (!token) { f.hidden = true; $('dead').hidden = false; return; }
  let j;
  try { j = await rpc('bestil_info', { p_token: token }); }
  catch (e) { f.hidden = true; $('dead').hidden = false; if (!/virker ikke/.test(e.message)) $('dead').querySelector('p').textContent = 'Kan ikke nå bestillingssystemet lige nu. Ring til teknik.'; return; }
  $('title').textContent = j.titel; document.title = j.titel;
  const sel = $('flade');
  sel.append(new Option('Vælg …', ''));
  for (const x of j.flader) sel.append(new Option(x, x));
  if (Array.isArray(j.zoner) && j.zoner.length) zones = j.zoner;
  if (zones.length > 1) { $('tzbox').hidden = false; paintZones(); setInterval(paintZones, 30000); }   // redaktøren skal selv vælge
  else tz = zones[0].id;
  if (!f.elements.date.value) f.elements.date.value = ymd(Date.now(), tz || DK);
  if (j.domaener.length) f.elements.obMail.placeholder = f.elements.plMail.placeholder = 'navn@' + j.domaener[0];
}
f.onsubmit = async (e) => {
  e.preventDefault();
  $('err').textContent = '';
  for (const el of f.querySelectorAll('.bad')) el.classList.remove('bad');
  $('tzbox').classList.remove('bad');
  const v = (n) => f.elements[n].value.trim();
  const need = ['who', 'where', 'flade', 'date', 'showStart', 'from', 'obName', 'obMail'].filter((n) => !v(n));
  if (v('plName') && !v('plMail')) need.push('plMail');
  if (v('plMail') && !v('plName')) need.push('plName');
  if (!tz) { $('tzbox').classList.add('bad'); $('tzbox').scrollIntoView({ block: 'center' }); $('err').textContent = 'Vælg om tiderne er dansk tid eller lokal tid'; return; }
  if (need.length) { for (const n of need) f.elements[n].classList.add('bad'); f.elements[need[0]].focus(); $('err').textContent = 'Udfyld de røde felter'; return; }
  const p = { type: 'live', tz, hvem: v('who'), hvor: v('where'), flade: v('flade'), dato: v('date'), udsendelse: v('showStart'), fra: v('from'), til: v('to'),
    red_navn: v('obName'), red_mail: v('obMail'), pl_navn: v('plName'), pl_mail: v('plMail'), note: v('note'), website: v('website') };
  $('go').disabled = true; $('go').textContent = 'Sender …';
  try {
    await rpc('bestil_opret', { p_token: token, p });
    try { localStorage.setItem('wm-bestil', JSON.stringify({ obName: v('obName'), obMail: v('obMail'), plName: v('plName'), plMail: v('plMail') })); } catch {}
    f.hidden = true; $('done').hidden = false; scrollTo(0, 0);
  } catch (err) { $('err').textContent = err.message; }
  $('go').disabled = false; $('go').textContent = 'Send bestilling';
};
$('again').onclick = () => {
  for (const n of ['who', 'where', 'note', 'from', 'to', 'showStart']) f.elements[n].value = '';
  paintConv();
  $('done').hidden = true; f.hidden = false;
};
boot();
