/* ==========================================================================
   Guardrails for a public demo
   - No curse words, slurs or sexual content, from either side.
   - This is a demo, not care: it won't send attempts to take consent, give or ask for a diagnosis,
     or give or ask for real medical advice (doses, which medicine to take, etc.).
   Blocked messages are never sent to Sign-Speak and never reach Dr. Cain.
   ========================================================================== */
const Guard = (() => {
  /* the blocked-word list is base64 so it doesn't show up when people read the code */
  const WORDS = atob('ZnVja3xmdWNrc3xmdWNrZWR8ZnVja2VyfGZ1Y2tlcnN8ZnVja2luZ3xmdWNraW58bW90aGVyZnVja2VyfG1vdGhlcmZ1Y2tpbmd8c2hpdHxzaGl0c3xzaGl0dHl8YnVsbHNoaXR8Yml0Y2h8Yml0Y2hlc3xiaXRjaHl8YXNzfGFzc2VzfGFzc2hvbGV8YXNzaG9sZXN8ZHVtYmFzc3xqYWNrYXNzfGJhc3RhcmR8YmFzdGFyZHN8ZGFtbnxkYW1uZWR8Z29kZGFtbnxkYW1taXR8aGVsbHxjcmFwfGNyYXBweXxkaWNrfGRpY2tzfGRpY2toZWFkfGNvY2t8Y29ja3N8Y29ja3N1Y2tlcnxwdXNzeXxwdXNzaWVzfGN1bnR8Y3VudHN8dHdhdHxwcmlja3x3YW5rZXJ8Ym9sbG9ja3N8YnVnZ2VyfHBpc3N8cGlzc2VkfHdob3JlfHdob3Jlc3xzbHV0fHNsdXRzfHNrYW5rfGhvZXxob2VzfHBvcm58cG9ybm98bnVkZXxudWRlc3xuYWtlZHxzZXh5fGhvcm55fGJvb2JzfHRpdHN8dGl0dGllc3xuaWdnZXJ8bmlnZ2Vyc3xuaWdnYXxuaWdnYXN8ZmFnZ290fGZhZ2dvdHN8ZmFnfGZhZ3N8cmV0YXJkfHJldGFyZGVkfHJldGFyZHN8c3BpY3xzcGljc3xjaGlua3xjaGlua3N8a2lrZXxraWtlc3x0cmFubnl8dHJhbm5pZXN8ZHlrZXxkeWtlc3x3ZXRiYWNrfGdvb2t8Z29va3N8Y29vbnxjb29uc3xjcmlwcGxlfGRlYWZpZXxkZWFmIGFuZCBkdW1ifGRlYWYtbXV0ZXxkZWFmIG11dGU=').split('|');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const BAD = new RegExp('(^|[^a-z])(' + WORDS.map(esc).sort((a, b) => b.length - a.length).join('|') + ')(?=$|[^a-z])', 'i');
  /* undo simple tricks: f*ck, sh1t, $hit, f.u.c.k, fuuuck */
  const unmask = t => t.toLowerCase()
    .replace(/[0@4]/g, m => ({ '0': 'o', '@': 'a', '4': 'a' })[m]).replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's').replace(/7/g, 't')
    .replace(/\b([a-z])(?:[.\-_ ]([a-z]))(?:[.\-_ ]([a-z]))+\b/g, m => m.replace(/[.\-_ ]/g, ''))
    .replace(/([a-z])\1{2,}/g, '$1$1');
  const MASKED = /\bf[\W_]*[*#]+[\W_]*c?k|\bs[*#]+[i1]?t\b|\bb[*#]+tch|\bc[*#]+nt\b/i;

  const CRISIS = /\b(kill|hurt|harm)\s+(my ?self|me)\b|\bsuicid|\bend my life\b|\bend it all\b|\bwant to die\b|\bdon'?t want to (live|be alive)\b/i;
  const VIOLENT = /\b(kill|shoot|stab|hurt|beat up)\s+(you|him|her|them|everyone|the doctor|the nurse)\b|\bbomb\b|\bgun\b/i;
  const CONSENT = /\bconsent\b|\bsign (here|this|the form|these|the paper)|\bdo you agree\b|\bi agree to\b|\bagree to (the |this |a |an )?(surgery|procedure|operation|treatment|transfusion|test)\b|\bauthori[sz]|\bpermission to (operate|treat|do|perform|give)\b|\bwaiver\b|\bwill you allow\b/i;
  const DIAGNOSIS = /\bdiagnos|\byou (have|are having|had|might have|probably have) (a |an )?(heart attack|stroke|cancer|tumou?r|diabetes|infection|blood clot|clot|pneumonia|covid|hiv|disease|condition)\b|\bit'?s (definitely|probably) (a |an )?(heart attack|stroke|cancer)\b|\b(do i have|am i having|is it|is this|could it be|could this be) (a |an )?(heart attack|stroke|cancer|tumou?r|diabetes|infection|blood clot|clot|pneumonia|covid|hiv|disease|condition|something serious)\b|\bwhat('?s| is) wrong with me\b|\bwhat do i have\b/i;
  const ADVICE = /\b\d+(\.\d+)?\s*(mg|milligrams?|mcg|ml|milliliters?|cc|units?|grams?|tablets?|pills?)\b|\b(dose|dosage|prescri)|\bshould i (take|stop|start|skip|double|quit|use)\b|\bhow (much|many) .{0,20}(should|can) i take\b|\bis it safe (for me )?to (take|mix|stop)\b|\bcan i (take|mix|stop taking)\b|\bwhat (medicine|medication|drug|pill)s? should\b|\bmedical advice\b|\btake (two|three|four|\d+) (of|pills|tablets)\b/i;

  const NOTES = {
    language: 'Relay didn’t send that. Please keep the conversation respectful.',
    violence: 'Relay didn’t send that. Please keep the conversation safe and respectful.',
    crisis: 'Relay didn’t send that. If you’re thinking about hurting yourself, you can call, text, or videophone 988 to reach the Suicide & Crisis Lifeline, any time.',
    consent: 'This is a demo, so it can’t be used to ask for or give consent. Real consent needs a certified ASL interpreter.',
    diagnosis: 'This is a demo, so it can’t give or ask for a diagnosis. Please talk with a real care team and a certified interpreter.',
    advice: 'This is a demo, so it can’t give or ask for real medical advice, like which medicine to take or how much. Please ask a real care team.'
  };

  function check(text) {
    const t = String(text || '');
    if (!t.trim()) return { ok: true };
    if (BAD.test(t) || BAD.test(unmask(t)) || MASKED.test(t)) return { ok: false, kind: 'language', note: NOTES.language };
    if (CRISIS.test(t)) return { ok: false, kind: 'crisis', note: NOTES.crisis };
    if (VIOLENT.test(t)) return { ok: false, kind: 'violence', note: NOTES.violence };
    if (CONSENT.test(t)) return { ok: false, kind: 'consent', note: NOTES.consent };
    if (DIAGNOSIS.test(t)) return { ok: false, kind: 'diagnosis', note: NOTES.diagnosis };
    if (ADVICE.test(t)) return { ok: false, kind: 'advice', note: NOTES.advice };
    return { ok: true };
  }
  return { check };
})();
