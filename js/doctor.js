/* ==========================================================================
   Dr. Cain, the conversational doctor (patient side)
   Whatever the patient signs or types, Relay matches the English that IRIS 5 returns to an ER topic,
   and Dr. Cain answers. Every answer below is pre-rendered as a Sign-Speak avatar video in ss/.
   ========================================================================== */
const DOCTOR_INTRO=["Hi Samantha, I'm Dr. Cain. I'll be your doctor today.",
 "Your ECG looks normal so far. Next, a nurse will draw some blood so we can run a troponin test.",
 "Do you have any questions?"];
const QUICK={
 confused:{label:"I don't understand",said:"I don't understand.",reply:"That's okay. Tell me which part is confusing, and I'll explain."},
 happening:{label:"What's happening?",said:"What's happening right now?",reply:"Right now, we're checking your heart. Your ECG is done. Next, a nurse will draw blood for a test."},
 slow:{label:"Slow down",said:"Please slow down.",reply:"Of course. I'll slow down. Take your time."},
 pain:{label:"My pain is worse",said:"My pain is getting worse.",reply:"Thank you for telling me. On a scale of one to ten, how bad is it? I'll get you something for the pain right now."},
 repeat:{label:"Repeat that",said:"Can you repeat that?"}
};
const CONV=[
 {k:/\b(why|what for|reason)\b.*\b(blood|needle|draw|test|shot)\b|\b(blood|needle|draw|shot)\b.*\b(why|what for)\b|\btake .*blood\b|\bgrab .*blood\b/i,
  a:"We take a little blood to look for troponin. It shows us if your heart muscle is hurt. It only takes a minute."},
 {k:/\btroponin\b|\bwhat (is|are) (the|that|this) test\b|\bwhich test\b/i,
  a:"Troponin is a protein. When the heart is under strain, it shows up in the blood. This test tells us if your heart is okay."},
 {k:/\b(heart attack|serious|die|dying|dangerous|scared|afraid|worried|nervous|fear)\b/i,
  a:"I know this is scary. Your ECG looks normal, and that is good news. We are checking everything to keep you safe."},
 {k:/\b(pain|hurt|hurts|hurting|ache|aching|sore)\b/i,
  a:"I'm sorry you are hurting. On a scale of one to ten, how bad is it? I can give you medicine for the pain."},
 {k:/\b(how long|when|results?|wait|waiting|time|hour)\b/i,
  a:"The blood test takes about one hour. I will come back and tell you the results."},
 {k:/\b(eat|drink|water|hungry|thirsty|food|snack)\b/i,
  a:"Please don't eat or drink until the test results come back. I can bring you some ice chips."},
 {k:/\b(bathroom|toilet|restroom|pee)\b/i,
  a:"Yes. The bathroom is down the hall. A nurse will walk with you."},
 {k:/\b(family|call|phone|husband|wife|mom|mother|dad|father|friend|partner|text)\b/i,
  a:"Yes, you can contact your family. I will ask a nurse to bring a tablet for a video call."},
 {k:/\b(home|leave|go|discharge)\b/i,
  a:"If your tests are normal, you may go home today. We will know more in about an hour."},
 {k:/\b(medicine|medication|pill|pills|aspirin|drug)\b/i,
  a:"We may give you aspirin. It is good for your heart. Do you take any medicine right now?"},
 {k:/\b(allergy|allergic|allergies)\b/i,
  a:"Thank you for telling me. I will add that to your chart so everyone on your team knows."},
 {k:/\binterpreter\b/i,
  a:"Your ASL interpreter is on the way. They will be here in about twelve minutes."},
 {k:/\b(ecg|ekg|electrocardiogram)\b/i,
  a:"The ECG shows your heart's rhythm. Yours looks normal so far."},
 {k:/\b(breathe|breath|breathing|air)\b/i,
  a:"Trouble breathing is important. I will check your oxygen right now. Tell me if it gets worse."},
 {k:/\b(dizzy|nausea|nauseous|sick|vomit|throw up)\b/i,
  a:"Thank you for telling me. I can give you medicine to help with that. Please tell me if it gets worse."},
 {k:/\b(cold|blanket|freezing)\b/i,
  a:"I will ask the nurse to bring you a warm blanket."},
 {k:/\b(what('s| is)? (happening|next)|what now|next)\b/i,
  a:"Next, a nurse will draw your blood. Then we wait about one hour for the results."},
 {k:/\b(who are you|your name|doctor)\b/i,
  a:"I'm Dr. Cain. I'm the emergency doctor taking care of you today."},
 {k:/\b(thank|thanks)\b/i,
  a:"You're welcome. I'm here to help."},
 {k:/^\s*(hi|hello|hey)\b/i,
  a:"Hello! How are you feeling right now?"},
 {k:/^\s*(no|nope|not really)\b/i,
  a:"Okay. Sign to me or tap a button any time you need something."},
 {k:/^\s*(yes|yeah|ok|okay|i understand|understand|got it|fine|good|sure)\b/i,
  a:"Good. Do you have any other questions?"}
];
const CONV_WHY="Good question. We are checking your heart to be safe. A small blood test tells us if your heart is okay.";
const CONV_Q="That's a good question. I will find out and come back with an answer in a few minutes.";
const CONV_S="Thank you for telling me. I will write that down for your care team.";
const CONV_TEXTS=[...CONV.map(x=>x.a),CONV_WHY,CONV_Q,CONV_S];
function doctorReply(said,lastDoctorText){
  const t=String(said||'').trim();
  for(const c of CONV) if(c.k.test(t)) return c.a;
  if(/^\s*why\b/i.test(t)) return /blood|troponin|test/i.test(lastDoctorText||'')?CONV[0].a:CONV_WHY;
  return /\?\s*$/.test(t)||/^\s*(what|how|where|when|who|can|do|is|are|will)\b/i.test(t)?CONV_Q:CONV_S;
}
