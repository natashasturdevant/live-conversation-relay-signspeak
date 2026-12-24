# Relay · Live Conversation, powered by Sign-Speak

**Live demo:** https://natashasturdevant.github.io/live-conversation-relay-signspeak/
Use Chrome on a laptop or desktop, and allow the camera (patient side) and microphone (provider side).

Relay is a two-sided tablet that hospitals provide for unplanned visits. This demo is just its **Live Conversation**: a Deaf patient, Samantha, and her doctor, Dr. Cain, talking through Sign-Speak.

## Try it

**Patient side (default).** Dr. Cain introduces himself in ASL. Sign to the camera (or type, or tap a quick action), check the English, then send. Dr. Cain answers in ASL with captions.

**Provider side.** You are Dr. Cain. Tap the mic and talk, or type. Each sentence becomes a Sign-Speak ASL avatar video, shown under "What your patient sees". Samantha doesn't answer on this side.

The 3D model of the stand turns to show the side you picked. Both sides share one conversation, so you can switch back and forth.

## How it's built

The Live Conversation is the real Relay prototype, loaded in embed mode (`../relay-sign-speak/index.html?embed`) inside a tablet casing that matches the 3D model. It's the same code as the [full prototype](https://github.com/natashasturdevant/relay-sign-speak), so it looks and works exactly the same there and here. This repo adds the sidebar from the Figma design: the 3D model (`model/model.html`, three.js), the Patient/Provider toggle, and "What your patient sees".

How Sign-Speak is used (code in the relay-sign-speak repo, `src/signspeak.js`):

- **ASL → English (patient signs).** IRIS 5 real-time recognition over WebRTC (`/realtime/client_secrets`, `/realtime/calls`, `iris.5.glance` with `iris.5.glimpse` interim) with sign-activity detection, then a second pass on the recorded clip with `/sign/translations` (`iris.5.view` and a hint about the visit). If WebRTC can't run, clips go to `/sign/translations` alone.
- **English → ASL (doctor speaks).** Chrome speech recognition or typing, then `/sign/generations` (`slg.3.md`, avatar `v2-subject-1`, background #137077). A hash of the text is the idempotency key.
- **Pre-rendered answers.** Dr. Cain's lines were rendered ahead with the same endpoint, so his answers play instantly.

## Guardrails

This is a public demo, not medical care.

Guardrails live in the prototype (`src/guard.js`), so they apply here and in the full prototype.

- Messages with curse words, slurs, sexual content or threats are not sent, from either side.
- Attempts to take consent, give or ask for a diagnosis, or give or ask for real medical advice (doses, which medicine to take) are not sent. A note explains why, and points to a certified interpreter and a real care team.
- Blocked messages never go to Sign-Speak and never reach Dr. Cain.
- If someone mentions hurting themselves, the note points to the 988 Suicide & Crisis Lifeline (call, text or videophone).

## Privacy

Signing and voice are sent to Sign-Speak to be translated, and may be kept under their [Terms](https://sign-speak.com/legal/customer) and [Privacy Policy](https://sign-speak.com/legal/privacy). The page says this before anyone signs, and typing always works instead. Nothing is saved by this site.

## Run it locally

Put this repo and `relay-sign-speak` side by side in one folder, serve that folder (for example `python3 -m http.server`), then open http://localhost:8000/live-conversation-relay-signspeak/.

Part of [Relay](https://natashasturdevant.github.io/relay-sign-speak/), by The People People (UNT, Human-Computer Interaction Design), built for the Sign-Speak IRIS 5 Hackathon, December 2026.
