/* ==========================================================================
   Sign-Speak API client for Relay Live Conversation
   - English -> ASL:  POST /sign/generations (slg.3.md avatar), or a pre-rendered video from ss/
   - ASL -> English:  IRIS 5 real-time recognition over WebRTC (/realtime/client_secrets + /realtime/calls),
                      then a second pass on the recorded clip with /sign/translations (iris.5.view + hint).
                      If WebRTC can't run, clips go straight to /sign/translations.
   Docs: https://docs.sign-speak.com
   ========================================================================== */
const SignSpeak = (() => {
  const API = 'https://api.sign-speak.com/v1';
  const CFG = Object.assign({
    recognitionModel: 'iris.5.glance', interimModel: 'iris.5.glimpse', refineModel: 'iris.5.view',
    avatarModel: 'slg.3.md', avatar: 'v2-subject-1', background: '#137077', hint: ''
  }, window.RELAY_CONFIG || {});
  const KEY = (() => {
    let k = '';
    try { const q = new URLSearchParams(location.search).get('key'); if (q) localStorage.setItem('relay.ssKey', q); k = localStorage.getItem('relay.ssKey') || ''; } catch (e) {}
    return k || CFG.signSpeakKey || '';
  })();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
  const listeners = new Set();
  const state = { on: !!KEY, credits: true, pregen: {}, done: {}, gen: {} };

  function outOfCredits() { if (!state.credits) return; state.credits = false; listeners.forEach(f => f('credits')); }

  async function api(path, opts = {}) {
    const r = await fetch(API + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + KEY }, opts.headers || {}) }));
    let body = null; try { body = await r.json(); } catch (e) {}
    if (!r.ok) {
      const e = new Error((body && body.error && body.error.message) || ('HTTP ' + r.status));
      e.status = r.status; if (r.status === 402) outOfCredits(); throw e;
    }
    return body;
  }
  async function hash(t) {
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (e) { return String(Date.now()); }
  }
  const toB64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });

  /* ---------- pre-rendered avatar videos (ss/manifest.json: {"English text": "file.mp4"}) ---------- */
  const pregenReady = fetch('ss/manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {})
    .then(m => { for (const k in m) state.pregen[norm(k)] = 'ss/' + m[k]; }).catch(() => {});

  /* ---------- English -> ASL ---------- */
  function ready(text) {
    text = norm(text);
    if (state.pregen[text]) return state.pregen[text];
    const d = state.done[text];
    if (d && d.exp && Date.now() / 1000 > d.exp - 90) { delete state.done[text]; return null; }
    return d ? d.url : null;
  }
  function generate(text) {
    text = norm(text);
    if (!text) return Promise.reject(new Error('empty'));
    if (ready(text)) return Promise.resolve(ready(text));
    if (!state.on) return Promise.reject(new Error('off'));
    if (state.gen[text]) return state.gen[text];
    const p = (async () => {
      let job = await api('/sign/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'relay-' + await hash(CFG.avatar + '|' + text) },
        body: JSON.stringify({ model: CFG.avatarModel, input: { text }, avatar: CFG.avatar, background: 'solid', background_color: CFG.background, metadata: { app: 'relay-live-conversation' } })
      });
      const t0 = Date.now();
      while (!['completed', 'failed', 'canceled'].includes(job.status)) {
        if (Date.now() - t0 > 150000) throw new Error('timeout');
        await wait(job.status === 'queued' ? 1500 : 1000);
        job = await api('/sign/generations/' + job.id);
      }
      if (job.status !== 'completed' || !job.output || !job.output.url) throw new Error((job.error && job.error.message) || 'generation failed');
      /* the video link is presigned and has no CORS, so keep the link until it expires */
      state.done[text] = { url: job.output.url, exp: job.output.expires_at || 0 };
      return job.output.url;
    })();
    state.gen[text] = p; p.catch(() => { delete state.gen[text]; });
    return p;
  }

  /* ---------- ASL -> English ---------- */
  function iceDone(pc, ms) {
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const t = setTimeout(res, ms);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }
  const mimeType = () => ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  function recorder(stream) {
    const mt = mimeType(), chunks = [];
    const rec = new MediaRecorder(new MediaStream(stream.getVideoTracks()), mt ? { mimeType: mt, videoBitsPerSecond: 700000 } : { videoBitsPerSecond: 700000 });
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.finish = () => new Promise(res => {
      rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || mt || 'video/webm' }));
      try { rec.stop(); } catch (e) { res(null); }
      setTimeout(() => res(chunks.length ? new Blob(chunks, { type: rec.mimeType || mt || 'video/webm' }) : null), 1500);
    });
    rec.start(250);
    return rec;
  }
  async function translateClip(blob, model, timeout) {
    let job = await api('/sign/translations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: { data: await toB64(blob), mime_type: blob.type.split(';')[0] || 'video/webm' }, hint: CFG.hint })
    });
    const t0 = Date.now();
    while (!['completed', 'failed', 'canceled'].includes(job.status)) {
      if (Date.now() - t0 > timeout) throw new Error('timeout');
      await wait(900); job = await api('/sign/translations/' + job.id);
    }
    if (job.status !== 'completed') throw new Error((job.error && job.error.message) || 'translation failed');
    return norm(job.text);
  }

  /* One recognizer per camera session.
     h.state(name, label): 'connecting' | 'waiting' | 'ready' | 'signing' | 'stopping' | 'off'
     h.text(text, final): live transcript; h.refined(text): the second pass's better English */
  function Recognizer(stream, h) {
    const R = { mode: 'rt', st: 'off', pc: null, dc: null, cs: null, callUrl: null, rec: null, auto: false, dead: false, ev: 0 };
    const set = (st, label) => { R.st = st; h.state(st, label); };
    const send = (type) => { if (!R.dc || R.dc.readyState !== 'open') return false; R.dc.send(JSON.stringify({ type, event_id: 'ev_' + Date.now() + '_' + (++R.ev) })); return true; };
    async function mint(beta) {
      const session = { modalities: ['slr'], slr: { model: CFG.recognitionModel, interim: { model: CFG.interimModel, rate_hz: 4 } } };
      if (beta) session.slr.sign_activity_detection = { enabled: true, autotrigger: true };
      return api('/realtime/client_secrets', {
        method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, beta ? { 'Sign-Speak-Beta': 'sign-activity-detection' } : {}),
        body: JSON.stringify({ expires_after_seconds: 60, session })
      });
    }
    function startRec() { if (!R.rec && window.MediaRecorder) try { R.rec = recorder(stream); } catch (e) { R.rec = null; } }
    async function refine(live) {
      const rec = R.rec; R.rec = null;
      const blob = rec ? await rec.finish() : null;
      if (!blob || blob.size < 2000 || !live) return;
      try { const better = await translateClip(blob, CFG.refineModel, 30000); if (better && !R.dead) h.refined(better, live); } catch (e) { /* keep the live text */ }
    }
    function event(ev) {
      switch (ev.type) {
        case 'session.waiting': set('waiting', 'Waiting for Sign-Speak…'); break;
        case 'session.admitted': set('ready', R.auto ? 'Watching for signing…' : 'Tap Start, then sign'); break;
        case 'slr.started': startRec(); if (R.st !== 'signing') { h.text('', false); set('signing', 'Reading your signs…'); } break;
        case 'slr.transcript.delta': if (R.st === 'ready') set('signing', 'Reading your signs…'); h.text(ev.text || '', false); break;
        case 'slr.transcript.done': { const t = norm(ev.text); h.text(t, true); set('ready', t ? 'Checking with IRIS 5…' : 'No signs caught · try again'); refine(t).then(() => { if (!R.dead && R.st === 'ready') h.state('ready', t ? 'Check the English, then send' : (R.auto ? 'Watching for signing…' : 'Tap Start, then sign')); }); break; }
        case 'slr.stopped': if (R.st === 'stopping') set('ready', R.auto ? 'Watching for signing…' : 'Tap Start, then sign'); break;
        case 'session.ended': if (ev.reason === 'quota_exceeded') outOfCredits(); teardown(); fallback(ev.reason === 'quota_exceeded' ? { status: 402 } : null); break;
        case 'error': if (ev.fatal) { teardown(); fallback(); } break;
      }
    }
    function teardown() {
      const pc = R.pc; R.pc = null; R.dc = null;
      if (R.callUrl && R.cs) fetch(R.callUrl.startsWith('http') ? R.callUrl : 'https://api.sign-speak.com' + R.callUrl, { method: 'DELETE', headers: { Authorization: 'Bearer ' + R.cs } }).catch(() => {});
      R.callUrl = null; R.cs = null; try { pc && pc.close(); } catch (e) {}
    }
    function fallback(err) {
      if (R.dead) return;
      if (err && [401, 402, 403].includes(err.status)) { set('off', err.status === 402 ? 'Out of Sign-Speak credits · type instead' : 'Signing is unavailable · type instead'); return; }
      if (window.MediaRecorder) { R.mode = 'clip'; set('ready', 'Tap Start, then sign'); return; }
      set('off', 'Signing is unavailable · type instead');
    }
    async function start() {
      if (!state.on) { set('off', 'Signing is unavailable · type instead'); return; }
      set('connecting', 'Connecting to Sign-Speak…');
      try {
        let sec; try { sec = await mint(true); R.auto = true; } catch (e) { if (e.status !== 400) throw e; sec = await mint(false); R.auto = false; }
        if (R.dead) return;
        const pc = new RTCPeerConnection({ iceServers: sec.ice_servers || [] }); R.pc = pc; R.cs = sec.client_secret.value;
        const dc = pc.createDataChannel('sign-speak-events'); R.dc = dc;
        dc.onmessage = e => { try { event(JSON.parse(e.data)); } catch (err) {} };
        pc.addTransceiver('audio', { direction: 'sendonly' });            // first media section is read as audio
        stream.getVideoTracks().forEach(t => pc.addTrack(t, stream));    // second is the camera
        pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState) && R.pc === pc) { teardown(); fallback(); } };
        await pc.setLocalDescription(await pc.createOffer()); await iceDone(pc, 2500);
        const r = await fetch(API + '/realtime/calls', { method: 'POST', headers: { Authorization: 'Bearer ' + R.cs, 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp });
        if (r.status !== 201) { const e = new Error('HTTP ' + r.status); e.status = r.status; if (r.status === 402) outOfCredits(); throw e; }
        R.callUrl = r.headers.get('Location');
        await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
        if (!R.dead) set('waiting', 'Waiting for Sign-Speak…');
      } catch (e) { teardown(); fallback(e); }
    }
    /* the Start / Done signing button */
    async function toggle() {
      if (R.mode === 'clip') {
        if (R.st === 'ready') { try { R.rec = recorder(stream); } catch (e) { fallback(); return; } h.text('', false); set('signing', 'Recording · sign now'); }
        else if (R.st === 'signing') {
          set('stopping', 'Translating to English…');
          const rec = R.rec; R.rec = null; const blob = rec ? await rec.finish() : null;
          try { const t = blob ? await translateClip(blob, CFG.recognitionModel, 90000) : ''; if (R.dead) return; h.text(t, true); set('ready', t ? 'Check the English, then send' : 'No signs caught · try again'); }
          catch (e) { fallback(e); }
        }
        return;
      }
      if (R.st === 'ready') { h.text('', false); send('slr.start'); startRec(); set('signing', 'Reading your signs…'); }
      else if (R.st === 'signing') { send('slr.stop'); set('stopping', 'Translating to English…'); }
    }
    function stop() { R.dead = true; if (R.rec) { try { R.rec.stop(); } catch (e) {} R.rec = null; } teardown(); }
    start();
    return { toggle, stop, get state() { return R.st; }, get auto() { return R.auto; } };
  }

  return {
    config: CFG, get on() { return state.on; }, get credits() { return state.credits; },
    onCredits(f) { listeners.add(f); }, pregenReady, ready, generate, Recognizer, norm
  };
})();
