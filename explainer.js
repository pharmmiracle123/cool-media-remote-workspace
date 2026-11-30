// Animated explainer "video" built in code: scenes + captions + optional browser voice-over.
(() => {
  const root = document.getElementById("vp");
  if (!root) return;
  const SCENES = [
    { icon: "🎬", title: "Welcome", text: "Welcome to Cool Media Remote Workspace. We are an advertising company that helps people get ready for remote, online work." },
    { icon: "🌐", title: "What is Cool Media Remote Workspace?", text: "It is a workspace where advertising meets freelance collaboration. Members get guidance, tools and training so they can work with trusted freelance platforms with confidence." },
    { icon: "🤖", title: "What is Micro1?", text: "Micro1 is an A I powered talent platform. It vets skilled people and connects them with companies and A I labs that need expert contributors, often on remote projects. Its A I recruiter, Zara, helps with interviews and screening." },
    { icon: "🤝", title: "Our collaboration", text: "Cool Media Remote Workspace works together with Micro1 to help you prepare for opportunities. You register on Micro1, where hiring and payouts happen, and we support you with a membership card, one on one guidance and workflow training." },
    { icon: "💳", title: "Your membership card", text: "Your card covers a verified profile, a personal tutor, premium tools, weekly Zoom meetings and training across collaborative platforms. Please note, we do not guarantee jobs. Hiring decisions are made by the platforms." },
    { icon: "🚀", title: "Ready to start?", text: "Sign in with Google, request your membership approval, and open your personal dashboard. Welcome to the team." }
  ];
  const synth = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : null;
  let i = 0, playing = false, voice = true, timer = null, female = null;

  // Pick a female AI voice (English). Voices load late on mobile, so we re-check when they change.
  const FEMALE = /(female|woman|samantha|zira|aria|jenny|libby|sonia|susan|hazel|karen|moira|tessa|fiona|victoria|allison|ava|serena|kate|catherine|emma|joanna|salli|kendra|kimberly|ivy|amy|nicole|natasha|clara|michelle|nova|siri)/i;
  const MALE = /(\bmale\b|david|mark|daniel|alex|fred|george|guy|ryan|james|thomas|tom|oliver|brian|eric|davis|jason|christopher|roger|steffan|liam)/i;
  function pickVoice() {
    if (!synth) return;
    const all = synth.getVoices() || [];
    const en = all.filter((v) => /^en[-_]/i.test(v.lang) || /english/i.test(v.name));
    const pool = en.length ? en : all;
    const score = (v) => (FEMALE.test(v.name) ? 10 : 0) - (MALE.test(v.name) ? 20 : 0)
      + (/natural|neural|online|enhanced|premium|google/i.test(v.name) ? 3 : 0)
      + (/^en[-_](US|GB)/i.test(v.lang) ? 1 : 0);
    female = pool.slice().sort((a, b) => score(b) - score(a))[0] || null;
  }
  if (synth) { pickVoice(); synth.addEventListener?.("voiceschanged", pickVoice); }
  root.innerHTML = `<div class="vp-stage" id="vp-stage"><button type="button" class="vp-snd" id="vp-snd" aria-label="Sound on or off">🔊</button><div class="vp-icon" id="vp-icon"></div><h3 id="vp-title"></h3><p id="vp-text"></p></div>
    <div class="vp-bars">${SCENES.map(() => "<i><b></b></i>").join("")}</div>
    <div class="vp-ctrl"><button type="button" class="btn btn-primary btn-sm" id="vp-play">▶ Play video</button>
    <button type="button" class="btn btn-ghost btn-sm vp-voice" id="vp-voice">🔊 Sound on</button>
    <button type="button" class="btn btn-ghost btn-sm" id="vp-restart">↺ Restart</button>
    <button type="button" class="btn btn-ghost btn-sm" id="vp-test">🎧 Test voice</button></div>
    <p class="vp-status" id="vp-status" role="status" aria-live="polite"></p>`;
  const $ = (id) => root.querySelector("#" + id);
  const dur = (s) => Math.max(5000, s.text.split(/\s+/).length * 420 + 1500);
  const list = document.getElementById("vp-script");
  if (list) list.innerHTML = SCENES.map((s) => `<li><strong>${s.title}.</strong> ${s.text}</li>`).join("");

  function show(n) {
    i = n;
    const s = SCENES[n], st = $("vp-stage");
    st.classList.remove("in"); void st.offsetWidth; st.classList.add("in");
    $("vp-icon").textContent = s.icon; $("vp-title").textContent = s.title; $("vp-text").textContent = s.text;
    root.querySelectorAll(".vp-bars i").forEach((b, k) => {
      b.className = k < n ? "done" : k === n && playing ? "now" : "";
      b.firstChild.style.animationDuration = dur(SCENES[k]) + "ms";
    });
  }
  const status = (t) => { const e = $("vp-status"); if (e) e.textContent = t || ""; };
  let audio = null;
  const stopAudio = () => { if (audio) { try { audio.pause(); } catch (e) {} audio = null; } };
  function stop(finished) {
    playing = false; clearTimeout(timer); stopAudio(); synth && synth.cancel(); status("");
    $("vp-play").textContent = finished ? "↺ Watch again" : "▶ Resume";
    if (finished) i = 0;
  }
  // Speak text with the female voice. Returns nothing; calls done() when finished.
  function say(text, done, onFail) {
    if (!synth) return onFail && onFail("nosynth");
    try { synth.resume(); } catch (e) {}
    const parts = text.match(/[^.!?]+[.!?]*/g) || [text];
    let k = 0, heard = false, retried = false, finished = false;
    const watchdog = setTimeout(() => { if (!heard && !finished) onFail && onFail("silent"); }, 3500);
    const speakNext = () => {
      if (finished) return;
      if (k >= parts.length) { finished = true; clearTimeout(watchdog); return done && done(); }
      const u = new SpeechSynthesisUtterance(parts[k++].trim());
      if (female) u.voice = female;
      u.lang = ((female && female.lang) || "en-US").replace("_", "-");
      u.volume = 1; u.rate = 0.95;
      u.pitch = female && FEMALE.test(female.name) ? 1.05 : 1.2;
      u.onstart = () => { heard = true; status("🔊 Voice: " + (female ? female.name : "device default")); };
      u.onend = speakNext;
      u.onerror = () => { if (!retried && female) { retried = true; female = null; k--; } speakNext(); };
      synth.speak(u);
    };
    setTimeout(speakNext, 150); // small gap after cancel() avoids a Chrome bug that drops speech
  }
  function run() {
    clearTimeout(timer); stopAudio(); synth && synth.cancel();
    show(i);
    const s = SCENES[i];
    let moved = false, fell = false;
    const next = () => {
      if (moved || !playing) return;
      moved = true; clearTimeout(timer); stopAudio();
      if (i < SCENES.length - 1) { i++; run(); } else { stop(true); show(SCENES.length - 1); root.querySelectorAll(".vp-bars i").forEach((b) => (b.className = "done")); }
    };
    if (!voice) { status(""); timer = setTimeout(next, dur(s)); return; }
    timer = setTimeout(next, dur(s) + 20000);
    const useSpeech = () => {
      if (fell || moved) return; fell = true;
      say(s.text, () => setTimeout(next, 500), (why) => {
        status(why === "nosynth"
          ? "⚠ This browser can’t play a voice here. Open the site in Chrome or Safari."
          : "⚠ No sound from this phone’s speech engine. In Settings → Text-to-speech, install/enable “Speech Services by Google”, then tap Test voice.");
        clearTimeout(timer); timer = setTimeout(next, dur(s));
      });
    };
    // 1) a recorded voice-over file (assets/voice/1.mp3 … 6.mp3) is used first if you add one
    const a = new Audio("assets/voice/" + (i + 1) + ".mp3");
    a.volume = 1; audio = a;
    a.addEventListener("playing", () => { fell = true; status("🔊 Playing voice-over"); });
    a.addEventListener("ended", () => setTimeout(next, 400));
    a.addEventListener("error", useSpeech);
    const pr = a.play(); if (pr && pr.catch) pr.catch(() => { if (!fell) useSpeech(); });
  }
  $("vp-play").addEventListener("click", () => {
    if (playing) return stop(false);
    playing = true; $("vp-play").textContent = "⏸ Pause"; run();
  });
  $("vp-restart").addEventListener("click", () => { stop(false); i = 0; playing = true; $("vp-play").textContent = "⏸ Pause"; run(); });
  const setSound = () => {
    const unsupported = !synth;
    const label = unsupported ? "🔇 Voice not supported here" : voice ? "🔊 Sound on" : "🔇 Sound off";
    $("vp-voice").textContent = label;
    $("vp-snd").textContent = voice && !unsupported ? "🔊" : "🔇";
    $("vp-snd").classList.toggle("off", !voice || unsupported);
    $("vp-voice").classList.toggle("on", voice && !unsupported);
  };
  const toggleSound = () => {
    if (!synth) { alert("This browser or preview cannot play the voice-over. Open the site in Chrome or Safari for sound."); return; }
    voice = !voice; setSound();
    if (!voice) synth.cancel();
    if (playing) run();
  };
  $("vp-voice").addEventListener("click", toggleSound);
  $("vp-snd").addEventListener("click", toggleSound);
  setSound();
  $("vp-test").addEventListener("click", () => {
    if (!synth) return status("⚠ This browser can’t play a voice here. Open the site in Chrome or Safari.");
    synth.cancel(); pickVoice(); status("Playing test…");
    say("Hello. This is Cool Media Remote Workspace. Can you hear me?", () => status("Test finished. If you heard nothing, check your phone’s Text-to-speech settings."),
      () => status("⚠ No sound from this phone’s speech engine. In Settings → Text-to-speech, install/enable “Speech Services by Google”."));
  });
  show(0);
})();
