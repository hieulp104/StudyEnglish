  /* =========================================================================
     4. SPEECH — Web Speech API
     ========================================================================= */
  var speech = { supported: "speechSynthesis" in window, voices: [], current: null };

  function loadVoices() {
    if (!speech.supported) return;
    var all = window.speechSynthesis.getVoices() || [];
    speech.voices = all.filter(function (v) { return /^en(-|_)?/i.test(v.lang); });
    var sel = $("#voice-pick");
    if (!speech.voices.length) { sel.innerHTML = '<option>Default voice</option>'; sel.disabled = true; return; }
    var order = { "en-US": 0, "en_US": 0, "en-GB": 1, "en_GB": 1 };
    speech.voices.sort(function (a, b) {
      var oa = order[a.lang] !== undefined ? order[a.lang] : 5;
      var ob = order[b.lang] !== undefined ? order[b.lang] : 5;
      return oa - ob || a.name.localeCompare(b.name);
    });
    // No flag emoji here: Windows renders regional-indicator pairs as bare
    // letters ("us"), which reads as a rendering fault. The lang tag says it.
    sel.innerHTML = speech.voices.map(function (v) {
      return '<option value="' + esc(v.name) + '">' + esc(v.lang) + " · " + esc(shortVoice(v.name)) + "</option>";
    }).join("");
    var want = state.settings.voice;
    if (want && speech.voices.some(function (v) { return v.name === want; })) sel.value = want;
    speech.current = speech.voices.filter(function (v) { return v.name === sel.value; })[0] || speech.voices[0];
  }
  function shortVoice(n) { return n.replace(/^(Microsoft|Google|Apple)\s+/i, "").replace(/\s*-\s*English.*$/i, "").slice(0, 22); }

  var speakingBtn = null;
  function speak(text, btn) {
    if (!speech.supported || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      if (speech.current) { u.voice = speech.current; u.lang = speech.current.lang; }
      else u.lang = "en-US";
      u.rate = 0.92; u.pitch = 1;
      if (speakingBtn) speakingBtn.classList.remove("is-speaking");
      speakingBtn = btn || null;
      if (speakingBtn) speakingBtn.classList.add("is-speaking");
      u.onend = u.onerror = function () { if (speakingBtn) { speakingBtn.classList.remove("is-speaking"); speakingBtn = null; } };
      window.speechSynthesis.speak(u);
    } catch (e) { /* voice unavailable — silent */ }
  }

