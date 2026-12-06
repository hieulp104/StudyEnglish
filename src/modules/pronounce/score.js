  /* =========================================================================
     5e. PRONOUNCE · CHẤM — so từng âm bạn nói với phiên âm chuẩn.

     Mô hình (wav2vec2 nhận âm, xem engine.js) trả về, cho mỗi 20 ms âm
     thanh, xác suất của 392 ký hiệu âm kiểu espeak. Ở đây:

       1. Tách phiên âm của từ thành từng ĐƠN VỊ cần chấm (/ʃiːp/ → ʃ iː p).
          Mỗi đơn vị có một nhóm ký hiệu được coi là ĐÚNG — nhóm này rộng đủ
          để giọng Anh lẫn giọng Mỹ đều đúng (ɒ ≈ ɑː, əʊ ≈ oʊ, r cuối âm tiết
          có hay không cũng được) — và một nhóm "dễ nhầm" (iː ↔ ɪ, θ ↔ t…).
       2. Dóng các đơn vị vào trục thời gian bằng Viterbi trên lưới CTC, để
          biết mỗi âm nằm ở đoạn nào trong bản ghi.
       3. Trong đoạn của từng âm: xác suất cao nhất của nhóm ĐÚNG là điểm của
          âm đó. Có một ký hiệu khác lấn át thì đó là âm bạn đã đọc nhầm sang.

     Không có DOM ở file này — Node chạy thử được nguyên văn.
     ========================================================================= */

  // Nhóm ký hiệu của mô hình coi là ĐÚNG cho mỗi âm trong bảng 44 âm.
  var PRON_OK = {
    "iː": "iː i",          "ɪ": "ɪ ᵻ",             "i": "i iː ɪ ᵻ",
    "ʊ": "ʊ",              "uː": "uː u",           "u": "u uː ʊ",
    "e": "ɛ e eː",         "æ": "æ a aː",          "ʌ": "ʌ ɐ",
    "ə": "ə ɐ ᵻ",          "ɜː": "ɜː ɜ ɚ",         "ɝ": "ɜː ɜ ɚ",
    "ɚ": "ɚ ə ɐ ɜː",       "ɑː": "ɑː ɑ aː ɑːɹ",    "ɑ": "ɑː ɑ aː ɒ",
    "ɒ": "ɑː ɑ ɒ ɔ ɔː",    "ɔː": "ɔː ɔ oː ɔːɹ oːɹ",
    "eɪ": "eɪ",            "aɪ": "aɪ aɪɚ aɪə",     "ɔɪ": "ɔɪ oɪ",
    "aʊ": "aʊ",            "əʊ": "oʊ əʊ o oː",     "oʊ": "oʊ əʊ o oː",
    "ɪə": "ɪɹ iə ɪ i iː",  "eə": "ɛɹ eə ɛ e",      "ʊə": "ʊɹ ʊə ɔːɹ ʊ uː",
    "p": "p",  "b": "b",  "t": "t ɾ ʔ",  "d": "d ɾ",  "k": "k",  "g": "ɡ",
    "f": "f",  "v": "v",  "θ": "θ",  "ð": "ð",  "s": "s",  "z": "z",
    "ʃ": "ʃ",  "ʒ": "ʒ",  "tʃ": "tʃ",  "dʒ": "dʒ",  "m": "m",  "n": "n",
    "ŋ": "ŋ",  "h": "h",  "l": "l ɫ əl",  "r": "ɹ r",  "w": "w",  "j": "j",
    "ɾ": "ɾ t d"
  };

  // Những âm người Việt hay đọc lẫn sang. Dùng để dóng cho đúng chỗ, và để
  // nói ra được "bạn đang đọc giống âm nào".
  var PRON_NEAR = {
    "iː": "ɪ ᵻ eː e",   "ɪ": "i iː e ɛ ə",  "i": "e ɛ",
    "ʊ": "u uː o",      "uː": "ʊ o",        "u": "o",
    "e": "æ eɪ ɪ a",    "æ": "ɛ e a ɑ ʌ",   "ʌ": "ɑ ɑː a ə æ ɔ",
    "ə": "ɪ ʌ ɛ e ɚ ʊ a o",  "ɜː": "ə ʌ ɛ ɔ",  "ɝ": "ə ʌ ɛ ɔ",  "ɚ": "ɪ ʌ ɛ e",
    "ɑː": "ʌ ɐ ɔ ɔː æ a",  "ɑ": "ʌ ɐ ɔ ɔː æ",  "ɒ": "ʌ ɐ o oʊ a",  "ɔː": "ɑː ɑ o oʊ",
    "eɪ": "e ɛ eː",     "aɪ": "a æ ɑ aː ɐ", "ɔɪ": "ɔ o",  "aʊ": "a ɑ oʊ ɔ",
    "əʊ": "ɔ ɔː ʌ ə",   "oʊ": "ɔ ɔː ʌ ə",   "ɪə": "e ɛ",  "eə": "æ eɪ ɪɹ",  "ʊə": "ɔː oʊ",
    "p": "b f",  "b": "p v",  "t": "d θ tʃ",  "d": "t ð",  "k": "ɡ x",  "g": "k",
    "f": "p v θ",  "v": "f b w",  "θ": "t f s ð",  "ð": "d θ z v",  "s": "z ʃ θ",
    "z": "s ʒ dʒ ð",  "ʃ": "s tʃ ʒ ç",  "ʒ": "ʃ dʒ z",  "tʃ": "ʃ t dʒ ts",
    "dʒ": "tʃ ʒ j z",  "m": "n",  "n": "ŋ m l",  "ŋ": "n",  "h": "x",
    "l": "n ɹ w",  "r": "l w ʁ",  "w": "v u ʊ",  "j": "i dʒ",  "ɾ": "ɹ"
  };

  // Nguyên âm + r cuối âm tiết: giọng Mỹ đọc liền thành một ký hiệu (ɑːɹ, ɚ…)
  var PRON_RHOTIC = {
    "ɑː": "ɑːɹ", "ɑ": "ɑːɹ", "ɒ": "ɑːɹ", "ɔː": "ɔːɹ oːɹ",
    "e": "ɛɹ", "eə": "ɛɹ", "æ": "ɛɹ",
    "ɪ": "ɪɹ", "iː": "ɪɹ", "ɪə": "ɪɹ", "i": "ɪɹ",
    "ʊ": "ʊɹ", "uː": "ʊɹ", "ʊə": "ʊɹ", "u": "ʊɹ",
    "aɪ": "aɪɚ"
  };

  var PRON_VOWELS = " iː ɪ i ʊ uː u e æ ʌ ə ɜː ɝ ɚ ɑː ɑ ɒ ɔː eɪ aɪ ɔɪ aʊ əʊ oʊ ɪə eə ʊə ";
  function pronIsVowel(sym) { return PRON_VOWELS.indexOf(" " + sym + " ") > -1; }

  // Ký hiệu của mô hình → cách viết trong bảng 44 âm, để hiện "bạn đọc thành /…/"
  var PRON_SHOW = {
    "ɹ": "r", "ɛ": "e", "ɡ": "g", "ᵻ": "ɪ", "ɐ": "ʌ", "ɫ": "l", "eː": "e", "oː": "ɔː",
    "aː": "ɑː", "ɜ": "ɜː", "ɔ": "ɒ", "o": "ɔː", "a": "æ",
    "ɑːɹ": "ɑːr", "ɔːɹ": "ɔːr", "oːɹ": "ɔːr", "ɛɹ": "eər", "ɪɹ": "ɪər", "ʊɹ": "ʊər",
    "aɪɚ": "aɪər", "aɪə": "aɪə", "iə": "ɪə"
  };
  function pronShow(tok) { return PRON_SHOW[tok] || tok; }

  /* Bộ từ vựng của mô hình: mảng id → ký hiệu. Các bảng ở trên được dịch
     sang tập id một lần, khi engine nạp xong vocab. */
  var pronVocab = null;   // { tokens: [...], id: {tok: id}, blank: 0 }

  function pronSetVocab(map) {
    var tokens = [];
    Object.keys(map).forEach(function (k) { tokens[map[k]] = k; });
    var id = {};
    tokens.forEach(function (t, i) { id[t] = i; });
    pronVocab = { tokens: tokens, id: id, blank: id["<pad>"] !== undefined ? id["<pad>"] : 0, special: {} };
    ["<pad>", "<s>", "</s>", "<unk>"].forEach(function (t) { if (id[t] !== undefined) pronVocab.special[id[t]] = 1; });
  }

  function pronIds(list) {
    var out = {};
    String(list || "").split(/\s+/).forEach(function (t) {
      if (t && pronVocab.id[t] !== undefined) out[pronVocab.id[t]] = 1;
    });
    return out;
  }
  function pronMerge(a, b) { var o = {}, k; for (k in a) o[k] = 1; for (k in b) o[k] = 1; return o; }

  /* Phiên âm → danh sách đơn vị chấm. Gộp những cặp mà mô hình hay phát ra
     thành MỘT ký hiệu (ɑː+r → ɑːɹ, aɪ+ə → aɪɚ, ə+l → əl), nếu không âm sau
     sẽ bị chấm là thiếu dù bạn đọc đúng. */
  function pronUnits(ipa, word) {
    // "/ˈdeɪtə, ˈdɑːtə/" → chỉ chấm theo cách đọc đầu tiên
    ipa = String(ipa || "").split(/[,;]|\s+or\s+/)[0];
    // Chữ viết có r ("information") thì giọng Mỹ đọc ə thành ɚ — vẫn đúng.
    var rInSpelling = /r/i.test(word || "");
    var toks = ipaTokens(ipa).filter(function (t) {
      return t.sym !== " " && t.group !== "mark" || t.sym === "(r)";
    });
    var syms = toks.map(function (t) { return t.group === "unknown" ? null : t.sym; }).filter(Boolean);
    var units = [];
    for (var i = 0; i < syms.length; i++) {
      var s = syms[i], next = syms[i + 1], after = syms[i + 2];
      if (s === "(r)") {
        // giọng Anh bỏ, giọng Mỹ đọc: gắn vào nguyên âm đứng trước, không chấm riêng
        if (units.length) units[units.length - 1].rhotic = true;
        continue;
      }
      var u = { sym: s, parts: [s], rhotic: false };
      if (pronIsVowel(s)) {
        // nguyên âm + ə/ɚ ("fire" /faɪə/) → một đơn vị
        if ((next === "ə" || next === "ɚ") && s !== "ə" && s !== "ɚ" && !pronIsVowel(after || "")) {
          u.parts.push(next); u.sym += next; i++; next = syms[i + 1]; after = syms[i + 2];
        }
        // r cuối âm tiết (theo sau là phụ âm hoặc hết từ)
        if (next === "r" && (!after || !pronIsVowel(after))) {
          u.rhotic = true; u.sym += "r"; i++;
        } else if (s === "ə" && next === "l" && (!after || !pronIsVowel(after))) {
          u.parts.push("l"); u.sym = "əl"; i++;
        }
      }
      units.push(u);
    }
    units.forEach(function (u) {
      var ok = {}, near = {};
      u.parts.forEach(function (p) {
        ok = pronMerge(ok, pronIds(PRON_OK[p] || p));
        near = pronMerge(near, pronIds(PRON_NEAR[p] || ""));
        if (u.rhotic) ok = pronMerge(ok, pronIds((PRON_RHOTIC[p] || "") + " ɚ ɹ r"));
        if (p === "ə" && rInSpelling) ok = pronMerge(ok, pronIds("ɚ"));
      });
      // Đơn vị gộp mà mô hình có hẳn một ký hiệu riêng (iə, aɪə…) thì nhận luôn ký hiệu đó
      if (u.parts.length > 1) ok = pronMerge(ok, pronIds(u.parts.join("")));
      for (var k in ok) delete near[k];
      u.ok = ok; u.near = near;
      u.base = u.parts[0];
    });
    return units;
  }

  /* logits [T × V] → xác suất từng khung (softmax). */
  function pronSoftmax(logits, T, V) {
    var P = new Float32Array(T * V);
    for (var t = 0; t < T; t++) {
      var o = t * V, mx = -Infinity, v;
      for (v = 0; v < V; v++) if (logits[o + v] > mx) mx = logits[o + v];
      var sum = 0;
      for (v = 0; v < V; v++) { var e = Math.exp(logits[o + v] - mx); P[o + v] = e; sum += e; }
      for (v = 0; v < V; v++) P[o + v] /= sum;
    }
    return P;
  }
  function pronSum(P, o, set) { var s = 0; for (var k in set) s += P[o + (+k)]; return s; }

  /* Đọc tham lam: chuỗi ký hiệu mô hình nghe được, để hiện "máy nghe: /…/". */
  function pronGreedy(P, T, V) {
    var out = [], prev = -1;
    for (var t = 0; t < T; t++) {
      var o = t * V, bi = 0, bv = -1;
      for (var v = 0; v < V; v++) if (P[o + v] > bv) { bv = P[o + v]; bi = v; }
      if (bi !== prev && bi !== pronVocab.blank && !pronVocab.special[bi]) out.push(pronVocab.tokens[bi]);
      prev = bi;
    }
    return out;
  }

  /* Dóng N đơn vị vào T khung. Trạng thái: B0 U1 B1 U2 … UN BN (B = khoảng
     lặng/blank). Khoảng lặng được "nuốt" thêm cả những âm lạ chen vào, với
     một chút phạt, để một âm thừa không kéo lệch cả từ. */
  function pronAlign(P, T, V, units) {
    var N = units.length, S = 2 * N + 1, blank = pronVocab.blank;
    var KAPPA = 0.3, NEAR_W = 0.6, FLOOR = 1e-6;
    var em = new Float32Array(T * S);
    for (var t = 0; t < T; t++) {
      var o = t * V, pb = P[o + blank];
      var pu = new Array(N);
      for (var k = 0; k < N; k++) pu[k] = pronSum(P, o, units[k].ok) + NEAR_W * pronSum(P, o, units[k].near);
      for (var s = 0; s < S; s++) {
        var e;
        if (s % 2 === 1) e = pu[(s - 1) / 2];
        else {
          var j = s / 2, other = 1 - pb - (j > 0 ? pu[j - 1] : 0) - (j < N ? pu[j] : 0);
          e = pb + KAPPA * Math.max(0, other);
        }
        em[t * S + s] = Math.log(Math.max(e, FLOOR));
      }
    }
    var NEG = -1e30, score = new Float64Array(S), back = new Int16Array(T * S);
    for (s = 0; s < S; s++) score[s] = NEG;
    score[0] = em[0];
    if (S > 1) score[1] = em[1];
    for (t = 1; t < T; t++) {
      var nxt = new Float64Array(S);
      for (s = 0; s < S; s++) {
        var best = score[s], from = s;
        if (s >= 1 && score[s - 1] > best) { best = score[s - 1]; from = s - 1; }
        // từ âm này nhảy thẳng sang âm kế, không cần khoảng lặng ở giữa
        if (s >= 2 && s % 2 === 1 && score[s - 2] > best) { best = score[s - 2]; from = s - 2; }
        nxt[s] = best + em[t * S + s];
        back[t * S + s] = from;
      }
      score = nxt;
    }
    var end = S - 1;
    if (S > 1 && score[S - 2] > score[S - 1]) end = S - 2;
    var path = new Int16Array(T);
    path[T - 1] = end;
    for (t = T - 1; t > 0; t--) path[t - 1] = back[t * S + path[t]];
    var spans = units.map(function () { return { a: -1, b: -1 }; });
    for (t = 0; t < T; t++) {
      if (path[t] % 2 === 1) {
        var sp = spans[(path[t] - 1) / 2];
        if (sp.a < 0) sp.a = t;
        sp.b = t;
      }
    }
    return spans;
  }

  /**
   * Chấm một lần nói.
   *   logits: Float32Array [T × V] của mô hình
   *   ipa:    phiên âm chuẩn trong kho, ví dụ "/ʃiːp/"
   *   word:   chữ viết của từ — chỉ để biết có chữ r hay không
   * Trả về { score 0–100, units: [{sym, verdict ok|close|bad, heard, p}],
   *          heard: "/…/", noSpeech, noIpa }
   */
  function pronScore(logits, T, V, ipa, word) {
    var P = pronSoftmax(logits, T, V), blank = pronVocab.blank;
    var heardToks = pronGreedy(P, T, V);
    var heard = "/" + heardToks.map(pronShow).join("") + "/";

    var activity = 0;
    for (var t = 0; t < T; t++) activity = Math.max(activity, 1 - P[t * V + blank]);
    if (activity < 0.3 || !heardToks.length) return { noSpeech: true, heard: heard, units: [], score: 0 };

    var units = ipa ? pronUnits(ipa, word) : [];
    if (!units.length) return { noIpa: true, heard: heard, units: [], score: 0 };
    if (T < units.length) return { noSpeech: true, heard: heard, units: [], score: 0 };

    var spans = pronAlign(P, T, V, units);
    var total = 0;
    var out = units.map(function (u, k) {
      // Cửa sổ của âm k: từ sau âm trước đến trước âm sau.
      var a = k > 0 ? spans[k - 1].b + 1 : 0;
      var b = k < units.length - 1 ? spans[k + 1].a - 1 : T - 1;
      if (b < a) { a = spans[k].a; b = spans[k].b; }
      var tgt = 0, act = 0, otherP = 0, otherTok = -1;
      for (var t = a; t <= b; t++) {
        var o = t * V;
        tgt = Math.max(tgt, pronSum(P, o, u.ok));
        act = Math.max(act, 1 - P[o + blank]);
        for (var v = 0; v < V; v++) {
          if (v === blank || pronVocab.special[v] || u.ok[v]) continue;
          if (P[o + v] > otherP) { otherP = P[o + v]; otherTok = v; }
        }
      }
      var s = Math.min(1, tgt / 0.5);
      // Âm đúng không nổi rõ mà có âm khác lấn át → đọc nhầm sang âm đó.
      // Âm đúng đã nổi rõ thì âm khác chỉ là chen thêm (ʃn → ʃən), không phạt.
      if (tgt < 0.5 && otherP > tgt && otherP >= 0.3) s = Math.min(s, 0.4);
      // ə rất hay bị nuốt khi nói nhanh — người bản ngữ cũng vậy. Không phạt nặng.
      if (u.base === "ə" && otherP < 0.3) s = Math.max(s, 0.6);
      var verdict = s >= 0.75 ? "ok" : s >= 0.4 ? "close" : "bad";
      var heardTok = null;
      if (verdict !== "ok") {
        if (otherP >= 0.25 && otherTok >= 0) heardTok = pronShow(pronVocab.tokens[otherTok]);
        else if (act < 0.3) heardTok = "";   // gần như không có tiếng → nuốt mất âm
      }
      total += s;
      return { sym: u.sym, base: u.base, verdict: verdict, heard: heardTok, p: Math.round(s * 100) };
    });
    var score = Math.round(total / out.length * 100);
    if (out.some(function (x) { return x.verdict === "bad"; })) score = Math.min(score, 89);
    return { score: score, units: out, heard: heard };
  }
