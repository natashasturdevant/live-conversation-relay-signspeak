# Relay · Live Conversation, powered by Sign-Speak

**Live demo:** https://natashasturdevant.github.io/live-conversation-relay-signspeak/
Use Chrome on a laptop or desktop, and allow the camera (patient side) and microphone (provider side).

Relay is a two-sided tablet that hospitals provide for unplanned visits. This demo is just its **Live Conversation**: a Deaf patient, Samantha, and her doctor, Dr. Cain, talking through Sign-Speak.

## Try it

**Patient side (default).** Dr. Cain introduces himself in ASL. Sign to the camera (or type, or tap a quick action), check the English, then send. Dr. Cain answers in ASL with captions. The sidebar lists ASL phrases to try, such as BLOOD WHY ("Why do you need my blood?").

**Provider side.** You are Dr. Cain. Tap the mic and talk, or type. Each sentence becomes a Sign-Speak ASL avatar video, shown under "What your patient sees". Samantha doesn't answer on this side.

The 3D model of the stand turns to show the side you picked. Both sides share one conversation, so you can switch back and forth.

## How Sign-Speak is used

There is no backend. The browser calls the Sign-Speak API directly with a publishable key (`js/config.js`).

- **ASL → English (patient signs).** Relay gets a client secret from `/realtime/client_secrets` and opens a WebRTC call to `/realtime/calls` (IRIS 5, `iris.5.glance`, with `iris.5.glimpse` for interim text) with sign-activity detection. Live transcript events on the data channel fill the message box while she signs. The same signing is recorded and sent to `/sign/translations` with `iris.5.view` and a hint about the visit; that English replaces the live text if it's better. If WebRTC can't run, Relay records a clip and uses `/sign/translations` alone.
- **English → ASL (doctor speaks).** Speech (Chrome's speech recognition) or typing goes to `/sign/generations` (`slg.3.md`, avatar `v2-subject-1`, solid background #137077). A hash of the text is the idempotency key, so repeated lines aren't paid for twice.
- **Pre-rendered answers.** Dr. Cain's intro, quick-action replies and 25 conversational answers were rendered ahead with the same endpoint and ship in `ss/` with `ss/manifest.json`, so his answers play instantly.

Code: `js/signspeak.js` (API client), `js/doctor.js` (Dr. Cain's answers), `js/guard.js` (guardrails), `js/app.js` (the page), `model/model.html` (three.js model of the stand).

## Guardrails

This is a public demo, not medical care.

- Messages with curse words, slurs, sexual content or threats are not sent, from either side.
- Attempts to take consent, give or ask for a diagnosis, or give or ask for real medical advice (doses, which medicine to take) are not sent. A note explains why, and points to a certified interpreter and a real care team.
- Blocked messages never go to Sign-Speak and never reach Dr. Cain.
- If someone mentions hurting themselves, the note points to the 988 Suicide & Crisis Lifeline (call, text or videophone).

## Privacy

Signing and voice are sent to Sign-Speak to be translated, and may be kept under their [Terms](https://sign-speak.com/legal/customer) and [Privacy Policy](https://sign-speak.com/legal/privacy). The page says this before anyone signs, and typing always works instead. Nothing is saved by this site.

## Run it locally

Any static server works, for example `python3 -m http.server`, then open http://localhost:8000. To use your own Sign-Speak key, add `?key=s8k_pk_...` to the URL.

Part of [Relay](https://natashasturdevant.github.io/relay-sign-speak/), by The People People (UNT, Human-Computer Interaction Design), built for the Sign-Speak IRIS 5 Hackathon, December 2026.
