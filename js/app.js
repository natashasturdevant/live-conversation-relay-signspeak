/* ==========================================================================
   Relay Live Conversation
   Patient side: Samantha signs (or types, or taps a quick action) -> English -> Dr. Cain answers in ASL.
   Provider side: you are the doctor. Speak or type -> Sign-Speak turns it into ASL for Samantha,
                  shown under "What your patient sees". Samantha does not answer on this side.
   One conversation is shared by both sides, so you can switch back and forth.
   ========================================================================== */
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
const norm = SignSpeak.norm;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const S = {
  mode: 'patient', msgs: [], id: 0, sound: true, slow: false,
  queue: Promise.resolve(), lastBatch: [], typing: null,
  cam: null, camDenied: false, rec: null, live: '', mic: null, listening: false
};

/* ---------- conversation ---------- */
function addMsg(from, text, via, status) {
  const m = { id: ++S.id, from, text: norm(text), via, status };
  S.msgs.push(m); renderMsgs(); return m;
}
function addSys(note) { S.msgs.push({ id: ++S.id, from: 'sys', text: note }); renderMsgs(); }
const lastDoctorText = () => { const m = [...S.msgs].reverse().find(x => x.from === 'doctor'); return m ? m.text : ''; };
const ST = { queued: 'Up next', preparing: 'Turning into ASL…', signing: 'Signing now', signed: 'Shown in ASL', captions: 'Captions only' };
const VIA = { signed: 'Signed', typed: 'Typed', quick: 'Quick action', spoken: 'Spoken' };

function renderMsgs() {
  const list = $('#msgs');
  const mineFrom = S.mode === 'patient' ? 'patient' : 'doctor';
  list.innerHTML = '';
  if (!S.msgs.length && !S.typing) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'The conversation will appear here.'; list.append(li); }
  for (const m of S.msgs) {
    if (m.from === 'sys') { const li = document.createElement('li'); li.className = 'msg sys'; li.setAttribute('role', 'note'); const p = document.createElement('p'); p.textContent = m.text; li.append(p); list.append(li); continue; }
    const li = document.createElement('li'), mine = m.from === mineFrom;
    li.className = 'msg ' + m.from + (mine ? ' mine' : '');
    const meta = document.createElement('span'); meta.className = 'meta';
    const who = mine ? 'You' : (m.from === 'doctor' ? 'Dr. Cain' : 'Samantha');
    meta.append(who + ' · ');
    if (m.from === 'doctor') {
      const st = document.createElement('span'); st.className = 'st' + (m.status === 'signed' ? ' done' : '');
      if (m.status === 'signed') st.innerHTML = '<svg><use href="#i-check"/></svg>';
      st.append(ST[m.status] || ''); meta.append(st);
    } else meta.append(VIA[m.via] || '');
    const p = document.createElement('p'); p.textContent = m.text;
    li.append(meta, p); list.append(li);
  }
  if (S.typing) { const li = document.createElement('li'); li.className = 'msg typing'; li.innerHTML = '<span class="meta">Dr. Cain</span><p></p>'; li.querySelector('p').textContent = S.typing; list.append(li); }
  list.scrollTop = list.scrollHeight;
}

/* ---------- ASL avatar ---------- */
const AV = { el: $('#avatar'), vid: $('#avVid'), tok: 0, playing: null };
function avCaption(text, note) {
  const c = $('#avCap'); c.textContent = text ? '“' + text + '”' : '';
  if (note) { const s = document.createElement('small'); s.textContent = note; c.append(s); }
}
function avProgress(p) { $('#avProg i').style.width = Math.round(Math.max(0, Math.min(1, p)) * 1000) / 10 + '%'; }
function avWait(on) { $('#avWait').hidden = !on; }
function playVideo(url, m, off, total) {
  return new Promise(res => {
    const v = AV.vid, tok = ++AV.tok;
    AV.el.classList.add('playing'); avCaption(m.text);
    const end = () => { if (tok !== AV.tok) return res(); v.onended = v.onerror = v.ontimeupdate = null; res(); };
    v.onended = end; v.onerror = () => { m.videoFailed = true; end(); };
    v.ontimeupdate = () => { if (tok === AV.tok && v.duration) avProgress((off + v.currentTime / v.duration) / total); };
    if (v.getAttribute('src') !== url) v.src = url; else try { v.currentTime = 0; } catch (e) {}
    v.playbackRate = S.slow ? 0.75 : 1;
    v.play().catch(() => { /* muted video should always play; if not, keep the captions */ m.videoFailed = true; end(); });
  });
}
async function captionsOnly(m, off, total) {
  avCaption(m.text, 'The ASL video isn’t available right now, so here are captions.');
  const ms = Math.max(2200, m.text.split(' ').length * 380) * (S.slow ? 1.3 : 1), t0 = performance.now();
  while (performance.now() - t0 < ms) { avProgress((off + (performance.now() - t0) / ms) / total); await wait(120); }
}
/* plays doctor messages one after another, getting each ASL video from Sign-Speak */
async function playBatch(ms) {
  S.lastBatch = ms; $('#replayBtn').disabled = false;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    let url = SignSpeak.ready(m.text);
    if (!url) {
      m.status = 'preparing'; renderMsgs(); avWait(true); avCaption(m.text);
      try { url = await Promise.race([SignSpeak.generate(m.text), wait(60000).then(() => null)]); } catch (e) { url = null; }
      avWait(false);
    }
    m.status = url ? 'signing' : 'captions'; renderMsgs();
    if (url) await playVideo(url, m, i, ms.length);
    if (!url || m.videoFailed) { m.status = 'captions'; renderMsgs(); await captionsOnly(m, i, ms.length); }
    else { m.status = 'signed'; renderMsgs(); }
  }
  avProgress(1); AV.el.classList.remove('playing'); AV.el.classList.add('shown');
}
function doctorSay(texts, via) {
  const ms = texts.map(t => addMsg('doctor', t, via, SignSpeak.ready(t) ? 'queued' : 'preparing'));
  ms.forEach(m => { if (!SignSpeak.ready(m.text)) SignSpeak.generate(m.text).catch(() => {}); });   // start rendering right away
  S.queue = S.queue.then(() => playBatch(ms)).catch(() => {});
  return S.queue;
}
function replay() { if (!S.lastBatch.length) return; const ms = S.lastBatch; S.queue = S.queue.then(() => playBatch(ms)).catch(() => {}); }

/* ---------- speech out loud ---------- */
function speak(text) {
  if (!S.sound || !window.speechSynthesis) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1; speechSynthesis.speak(u); } catch (e) {}
}

/* ---------- patient side ---------- */
async function patientSend(text, via, quickKey) {
  text = norm(text); if (!text) return;
  if (!quickKey) { const g = Guard.check(text); if (!g.ok) { addSys(g.note); return; } }
  addMsg('patient', text, via); speak(text);
  if (via !== 'quick') { $('#draft').value = ''; S.live = ''; S.signed = false; draftChanged(); }
  if (S.rec && S.rec.state === 'ready') recState('ready', S.rec.auto ? 'Watching for signing…' : 'Tap Start, then sign');
  if (quickKey === 'repeat') { replay(); return; }
  if (quickKey === 'slow') setSlow(true);
  const reply = quickKey ? QUICK[quickKey].reply : doctorReply(text, lastDoctorText());
  /* Dr. Cain answers after he finishes what he's signing, in order */
  S.queue = S.queue.then(async () => {
    S.typing = 'Dr. Cain is answering…'; renderMsgs();
    await wait(reduceMotion ? 200 : 900);
    S.typing = null; const m = addMsg('doctor', reply, 'conv', SignSpeak.ready(reply) ? 'queued' : 'preparing');
    await playBatch([m]);
  }).catch(() => {});
}
function draftChanged() { $('#sendBtn').disabled = !norm($('#draft').value); }

/* camera + Sign-Speak recognition, on while the patient side is open */
const SIGN_STATES = ['ready', 'signing', 'stopping'];
function recState(st, label) {
  $('#camLabel').textContent = label || '';
  const b = $('#signBtn');
  b.hidden = !SIGN_STATES.includes(st);
  b.querySelector('span').textContent = st === 'signing' ? 'Done signing' : st === 'stopping' ? 'Translating…' : 'Start signing';
  b.classList.toggle('on', st === 'signing'); b.disabled = st === 'stopping';
  $('#cam').classList.toggle('signing', st === 'signing');
}
async function startCamera() {
  if (S.cam || S.mode !== 'patient') return;
  $('#camBtn').hidden = true; $('#camLabel').textContent = 'Starting your camera…';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
    if (S.mode !== 'patient') { stream.getTracks().forEach(t => t.stop()); return; }
    S.cam = stream; S.camDenied = false; $('#self').srcObject = stream;
    S.rec = SignSpeak.Recognizer(stream, {
      state: recState,
      text: (t, final) => { const d = $('#draft'); d.value = t; S.live = t; S.signed = !!t; draftChanged(); if (final && t) d.focus(); },
      refined: (better, live) => { const d = $('#draft'); if (d.value === live) { d.value = better; S.live = better; draftChanged(); } }
    });
  } catch (e) {
    S.camDenied = true; $('#camLabel').textContent = 'Camera is off · you can type instead';
    $('#camBtn').hidden = false; $('#signBtn').hidden = true;
  }
}
function stopCamera() {
  if (S.rec) { S.rec.stop(); S.rec = null; }
  if (S.cam) { S.cam.getTracks().forEach(t => t.stop()); S.cam = null; }
  $('#self').srcObject = null; recState('off', '');
}

/* ---------- provider side ---------- */
function providerSend(text, via) {
  text = norm(text); if (!text) return;
  const g = Guard.check(text); if (!g.ok) { addSys(g.note); $('#pdraft').classList.remove('interim'); return; }
  $('#pdraft').value = ''; $('#pdraft').classList.remove('interim'); pdraftChanged();
  doctorSay([text], via);              // Samantha sees it in ASL; she doesn't answer on this side
}
function pdraftChanged() { $('#psendBtn').disabled = !norm($('#pdraft').value); }

function speechRecognizer() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
  let rec = null, want = false;
  return {
    start(h) {
      want = true; rec = new SR(); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
      rec.onstart = () => h.state(true);
      rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) h.final(r[0].transcript); else interim += r[0].transcript; } h.interim(interim); };
      rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { want = false; h.denied(); } };
      rec.onend = () => { if (want) { try { rec.start(); return; } catch (e) {} } h.state(false); };
      try { rec.start(); } catch (e) { h.state(false); }
    },
    stop() { want = false; try { rec && rec.stop(); } catch (e) {} }
  };
}
function setListening(on) {
  S.listening = on; const b = $('#micBtn');
  b.setAttribute('aria-pressed', String(on)); $('#micT').textContent = on ? 'Listening… tap to stop' : 'Tap to talk';
  $('#micNote').textContent = on ? 'Listening. Each sentence you say is sent to Samantha in ASL.' : (S.mic ? '' : $('#micNote').textContent);
}
function toggleMic() {
  if (!S.mic) return;
  if (S.listening) { S.mic.stop(); setListening(false); return; }
  S.mic.start({
    state: on => setListening(on),
    interim: t => { const d = $('#pdraft'); if (t) { d.value = t; d.classList.add('interim'); } pdraftChanged(); },
    final: t => providerSend(t, 'spoken'),
    denied: () => { setListening(false); $('#micNote').textContent = 'The microphone is blocked. Allow it in Chrome, or type instead.'; }
  });
}

/* ---------- switching sides ---------- */
const ROLE = {
  patient: ['You are the Patient', 'Respond to your doctor, ask questions about your care', '<b>Dr. Cain</b> · Emergency physician'],
  provider: ['You are the Provider', 'Talk to your patient, everything you say becomes ASL to them!', '<b>Samantha Wilson</b> · Deaf patient, uses ASL']
};
function setMode(mode) {
  S.mode = mode; document.body.dataset.mode = mode;
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
  const [t, d, w] = ROLE[mode]; $('#roleTitle').textContent = t; $('#roleText').textContent = d; $('#who').innerHTML = w;
  $('#sees').hidden = mode !== 'provider';
  (mode === 'patient' ? $('#slotMain') : $('#slotSide')).append(AV.el);
  if (AV.el.classList.contains('playing')) AV.vid.play().catch(() => {});
  try { $('#model').contentWindow.postMessage({ type: 'relay-side', side: mode }, '*'); } catch (e) {}
  if (mode === 'patient') { if (S.listening) { S.mic.stop(); setListening(false); } startCamera(); }
  else { stopCamera(); setTimeout(() => $('#pdraft').focus({ preventScroll: true }), 50); }
  renderMsgs();
}
function setSlow(on) { S.slow = on; $('#slowBtn').setAttribute('aria-pressed', String(on)); if (AV.el.classList.contains('playing')) AV.vid.playbackRate = on ? 0.75 : 1; }

/* ---------- wiring ---------- */
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { if (b.dataset.mode !== S.mode) setMode(b.dataset.mode); }));
$('.seg').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault(); const m = S.mode === 'patient' ? 'provider' : 'patient'; setMode(m); document.querySelector(`.seg [data-mode=${m}]`).focus();
});
/* a draft counts as signed if it came from the camera, even after small edits */
$('#draft').addEventListener('input', () => { if (!norm($('#draft').value)) S.signed = false; draftChanged(); });
$('#draft').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); patientSend($('#draft').value, S.signed ? 'signed' : 'typed'); } });
$('#sendBtn').addEventListener('click', () => patientSend($('#draft').value, S.signed ? 'signed' : 'typed'));
$('#signBtn').addEventListener('click', () => S.rec && S.rec.toggle());
$('#camBtn').addEventListener('click', startCamera);
document.querySelectorAll('.quick button').forEach(b => b.addEventListener('click', () => { const q = QUICK[b.dataset.q]; patientSend(q.said, 'quick', b.dataset.q); }));
$('#pdraft').addEventListener('input', () => { $('#pdraft').classList.remove('interim'); pdraftChanged(); });
$('#pdraft').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); providerSend($('#pdraft').value, 'typed'); } });
$('#psendBtn').addEventListener('click', () => providerSend($('#pdraft').value, 'typed'));
$('#micBtn').addEventListener('click', toggleMic);
$('#replayBtn').addEventListener('click', replay);
$('#slowBtn').addEventListener('click', () => setSlow(!S.slow));
$('#soundBtn').addEventListener('click', () => {
  S.sound = !S.sound; const b = $('#soundBtn'); b.setAttribute('aria-pressed', String(S.sound));
  b.querySelector('use').setAttribute('href', S.sound ? '#i-sound' : '#i-mute');
  if (!S.sound && window.speechSynthesis) speechSynthesis.cancel();
});
SignSpeak.onCredits(() => { $('#credits').hidden = false; });
addEventListener('message', e => { if (e.data && e.data.type === 'relay-model-ready') { const l = $('#modelLoad'); if (l) l.remove(); e.source && e.source.postMessage({ type: 'relay-side', side: S.mode }, '*'); } });


/* ---------- start ---------- */
S.mic = speechRecognizer();
if (!S.mic) { $('#micBtn').disabled = true; $('#micNote').textContent = 'Talking needs Chrome. You can type instead.'; }
window.__relay = { S, setMode, patientSend, providerSend, doctorSay };
setMode(/[?&]provider\b/.test(location.search) ? 'provider' : 'patient');
SignSpeak.pregenReady.then(() => wait(700)).then(() => doctorSay(DOCTOR_INTRO, 'intro'));
