/* ==========================================================================
   Relay Live Conversation demo page
   The Live Conversation itself is the full Relay prototype in embed mode (../relay-sign-speak/?embed),
   so it looks and works exactly like it does there. This page adds the Figma sidebar:
   - Patient / Provider toggle -> switches the tablet's side and turns the 3D model to that side
   - Provider side: "What your patient sees" plays each line as the Sign-Speak ASL avatar
   ========================================================================== */
const $ = s => document.querySelector(s);
const relay = $('#relay'), model = $('#model');
const S = { mode: 'patient', queue: [], playing: false };

const ROLE = {
  patient: ['You are the Patient', 'Respond to your doctor, ask questions about your care'],
  provider: ['You are the Provider', 'Talk to your patient, everything you say becomes ASL to them!']
};
const post = (frame, msg) => { try { frame.contentWindow.postMessage(msg, '*'); } catch (e) {} };

function setMode(mode) {
  S.mode = mode; document.body.dataset.mode = mode;
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
  $('#roleTitle').textContent = ROLE[mode][0]; $('#roleText').textContent = ROLE[mode][1];
  $('#sees').hidden = mode !== 'provider';
  post(relay, { type: 'relay-view', view: mode });
  post(model, { type: 'relay-side', side: mode });
}
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { if (b.dataset.mode !== S.mode) setMode(b.dataset.mode); }));
$('.seg').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault(); const m = S.mode === 'patient' ? 'provider' : 'patient'; setMode(m); document.querySelector(`.seg [data-mode=${m}]`).focus();
});

/* ---------- "What your patient sees": plays the provider's lines in order ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
function caption(text, note) {
  const c = $('#seesCap'); c.textContent = text ? '“' + text + '”' : '';
  if (note) { const s = document.createElement('small'); s.textContent = note; c.append(s); }
}
function playUrl(url) {
  return new Promise(res => {
    const v = $('#seesVid'); let done = false; const end = ok => { if (done) return; done = true; v.onended = v.onerror = null; res(ok); };
    v.onended = () => end(true); v.onerror = () => end(false);
    v.src = url; v.play().then(() => $('#sees').classList.add('on')).catch(() => end(false));
  });
}
async function drain() {
  if (S.playing) return; S.playing = true;
  while (S.queue.length) {
    const it = S.queue.shift(); caption(it.text);
    const ok = it.url ? await playUrl(it.url) : false;
    if (!ok) { caption(it.text, 'The ASL video isn’t available right now, so here are captions.'); await wait(Math.max(2200, it.text.split(' ').length * 380)); }
  }
  S.playing = false;
}

addEventListener('message', e => {
  const d = e.data; if (!d || !d.type) return;
  if (d.type === 'relay-model-ready') { const l = $('#modelLoad'); if (l) l.remove(); post(model, { type: 'relay-side', side: S.mode }); }
  if (d.type === 'relay-embed-ready') post(relay, { type: 'relay-view', view: S.mode });
  if (d.type === 'relay-avatar') { S.queue.push({ text: d.text, url: d.url }); drain(); }
  if (d.type === 'relay-credits') $('#credits').hidden = false;
});

setMode(/[?&]provider\b/.test(location.search) ? 'provider' : 'patient');
