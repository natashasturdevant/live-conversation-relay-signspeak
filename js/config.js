/* Relay Live Conversation configuration.
   signSpeakKey: a Sign-Speak PUBLISHABLE key (s8k_pk_...). Publishable keys are meant for browsers;
   anyone can read it from this page, so give it a credit quota in the Sign-Speak dashboard.
   You can also pass ?key=s8k_pk_... in the URL. */
window.RELAY_CONFIG = {
  signSpeakKey: 's8k_pk_ccf7e12092de1b611ce33502b0415f17f5e4f81d7e41426d98c49e899b6e4030',
  recognitionModel: 'iris.5.glance',   // IRIS 5, live transcript
  interimModel: 'iris.5.glimpse',      // fast interim text while signing
  refineModel: 'iris.5.view',          // second pass on the recorded clip
  avatarModel: 'slg.3.md',             // Sign-Speak avatar model
  avatar: 'v2-subject-1',
  background: '#137077',               // matches Relay's avatar stage
  hint: 'Emergency room visit. A Deaf patient talks with her doctor about chest pain, drawing blood for a blood test (troponin), an ECG, pain, medicine, allergies, eating and drinking, and waiting for results.'
};
