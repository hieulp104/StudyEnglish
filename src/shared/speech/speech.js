  /* =========================================================================
     4. SPEECH — Web Speech API
     ========================================================================= */
  var speech = { supported: "speechSynthesis" in window, voices: [], current: null };

  /* GIỌNG NÀO NGHE GIỐNG NGƯỜI
     Giọng cài sẵn của Windows (David, Zira, Mark) đọc như máy. Edge có giọng
     "Online (Natural)", Chrome có giọng Google qua mạng, Mac/iPhone có bản
     "Enhanced/Premium" — tự nhiên hơn hẳn, nên xếp lên đầu và được chọn
     mặc định. Hạng: 0 natural · 1 qua mạng · 2 cài sẵn. */
  function voiceTier(v) {
    if (/natural|neural|premium|enhanced|siri/i.test(v.name)) return 0;
    if (/online|google/i.test(v.name) || v.localService === false) return 1;
    return 2;
  }
  // Trong cùng hạng: những giọng người lớn, rõ, trung tính đứng trước (Edge
  // xếp theo ABC thì "Ana" — giọng trẻ con — lại thành mặc định).
  var VOICE_LIKED = /\b(Aria|Jenny|Ava|Emma|Andrew|Guy|Sonia|Ryan|Libby|Samantha|Daniel|Karen)\b|Google US English|Google UK English Female/i;
  var VOICE_LANG = { "en-US": 0, "en_US": 0, "en-GB": 1, "en_GB": 1 };
  function voiceRank(a, b) {
    var la = VOICE_LANG[a.lang] !== undefined ? VOICE_LANG[a.lang] : 5;
    var lb = VOICE_LANG[b.lang] !== undefined ? VOICE_LANG[b.lang] : 5;
    return voiceTier(a) - voiceTier(b) || la - lb ||
      (VOICE_LIKED.test(a.name) ? 0 : 1) - (VOICE_LIKED.test(b.name) ? 0 : 1) ||
      a.name.localeCompare(b.name);
  }

  function loadVoices() {
    if (!speech.supported) return;
    var all = window.speechSynthesis.getVoices() || [];
    speech.voices = all.filter(function (v) { return /^en(-|_)?/i.test(v.lang); });
    var sel = $("#voice-pick");
    if (!speech.voices.length) { sel.innerHTML = '<option>Default voice</option>'; sel.disabled = true; return; }
    sel.disabled = false;
    speech.voices.sort(voiceRank);
    // No flag emoji here: Windows renders regional-indicator pairs as bare
    // letters ("us"), which reads as a rendering fault. The lang tag says it.
    var opt = function (v) { return '<option value="' + esc(v.name) + '">' + esc(v.lang) + " · " + esc(shortVoice(v.name)) + "</option>"; };
    var good = speech.voices.filter(function (v) { return voiceTier(v) < 2; });
    var plain = speech.voices.filter(function (v) { return voiceTier(v) === 2; });
    sel.innerHTML = good.length && plain.length
      ? '<optgroup label="Natural">' + good.map(opt).join("") + "</optgroup>" +
        '<optgroup label="Standard">' + plain.map(opt).join("") + "</optgroup>"
      : speech.voices.map(opt).join("");
    // Chưa tự tay chọn giọng thì luôn lấy giọng tốt nhất — kể cả giọng cũ đã
    // lưu từ bản trước (lúc đó danh sách xếp theo ABC nên hay rơi vào David).
    // Edge tải giọng Online sau vài trăm ms, nên hàm này chạy lại và nâng lên.
    var want = state.settings.voicePicked ? state.settings.voice : "";
    if (!want || !speech.voices.some(function (v) { return v.name === want; })) want = speech.voices[0].name;
    sel.value = want;
    speech.current = speech.voices.filter(function (v) { return v.name === want; })[0] || speech.voices[0];
  }
  function shortVoice(n) {
    if (/^Google/i.test(n)) return "Google" + (/female/i.test(n) ? " female" : /\bmale/i.test(n) ? " male" : "");
    return n.replace(/^(Microsoft|Apple)\s+/i, "").replace(/\s*-\s*English.*$/i, "")
      .replace(/\s*\((Natural|Enhanced|Premium)\)/ig, "").replace(/\s+Online\b/i, "")
      .replace(/Multilingual\b/i, "").slice(0, 22);
  }

  var speakingBtn = null;
  // opts.rate: tốc độ (mặc định 0.92) · opts.onend: gọi khi đọc xong hoặc bị ngắt
  // opts.voice: ép dùng giọng này (dùng nội bộ khi đọc lại bằng giọng cài sẵn)
  function speak(text, btn, opts) {
    if (!speech.supported || !text) return;
    opts = opts || {};
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var voice = opts.voice || speech.current;
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      else u.lang = "en-US";
      u.rate = opts.rate || 0.92; u.pitch = 1;
      if (speakingBtn) speakingBtn.classList.remove("is-speaking");
      speakingBtn = btn || null;
      if (speakingBtn) speakingBtn.classList.add("is-speaking");
      var mine = speakingBtn, ended = false;
      u.onend = u.onerror = function (ev) {
        if (ended) return;
        ended = true;
        // Giọng qua mạng (Google, Online) không đọc được khi mất mạng — đọc lại
        // một lần bằng giọng cài sẵn tốt nhất thay vì im lặng. Lỗi do bị ngắt
        // (bấm loa khác) thì thôi.
        var err = ev && ev.type === "error" && ev.error;
        if (err && /network|synthesis-failed|synthesis-unavailable/.test(err) && voice && voice.localService === false && !opts.voice) {
          var local = speech.voices.filter(function (v) { return v.localService !== false; })[0];
          if (local) { speak(text, btn, { rate: opts.rate, onend: opts.onend, voice: local }); return; }
        }
        if (mine && speakingBtn === mine) { mine.classList.remove("is-speaking"); speakingBtn = null; }
        if (opts.onend) opts.onend();
      };
      window.speechSynthesis.speak(u);
    } catch (e) { if (opts.onend) opts.onend(); }
  }

