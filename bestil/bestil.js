'use strict';
// Formular til bestilling af live/gennemstilling. Ligger på GitHub Pages og taler direkte med Supabase,
// så den virker, uanset om teknikkens Mac er tændt. Nøglen står efter # i linket (sendes aldrig til GitHub).
const token = (/(?:^#|[#&])k=([a-f0-9]{32})/.exec(location.hash) || [])[1] || '';
const $ = (id) => document.getElementById(id);
const f = $('f');
const C = window.BESTIL || {};
let type = 'live';
async function rpc(fn, args) {
  const r = await fetch(`${C.url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store',
    headers: { apikey: C.anonKey, Authorization: `Bearer ${C.anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || 'Fejl ' + r.status);
  return j;
}
for (const b of document.querySelectorAll('#type button')) b.onclick = () => {
  type = b.dataset.v;
  for (const x of document.querySelectorAll('#type button')) x.classList.toggle('on', x === b);
};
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
  if (!f.elements.date.value) f.elements.date.value = j.idag;
  f.elements.date.min = j.idag;
  if (j.domaener.length) f.elements.obMail.placeholder = f.elements.plMail.placeholder = 'navn@' + j.domaener[0];
}
f.onsubmit = async (e) => {
  e.preventDefault();
  $('err').textContent = '';
  for (const el of f.querySelectorAll('.bad')) el.classList.remove('bad');
  const v = (n) => f.elements[n].value.trim();
  const need = ['who', 'where', 'flade', 'date', 'showStart', 'from', 'obName', 'obMail'].filter((n) => !v(n));
  if (v('plName') && !v('plMail')) need.push('plMail');
  if (v('plMail') && !v('plName')) need.push('plName');
  if (need.length) { for (const n of need) f.elements[n].classList.add('bad'); f.elements[need[0]].focus(); $('err').textContent = 'Udfyld de røde felter'; return; }
  const p = { type, hvem: v('who'), hvor: v('where'), flade: v('flade'), dato: v('date'), udsendelse: v('showStart'), fra: v('from'), til: v('to'),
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
  $('done').hidden = true; f.hidden = false;
};
boot();
