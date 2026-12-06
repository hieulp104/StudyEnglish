  /* =========================================================================
     5d. SOUNDS — bảng 44 âm IPA và bộ tách phiên âm thành từng âm.
     Hai chỗ dùng:
       · trang Sounds: cả bảng, bấm ô nào nghe từ ví dụ của ô đó
       · bấm vào phiên âm của một từ bất kỳ → hộp thoại liệt kê từng âm
     Mảng giữ đúng thứ tự bảng giấy quen thuộc, nhưng trang Sounds chia theo
     nhóm (nguyên âm đơn / đôi / phụ âm) nên số thứ tự được đánh LẠI theo đúng
     thứ tự hiện trên màn hình: 1–12, 13–20, 21–44. Giữ số của bảng giấy thì
     nhóm nguyên âm đọc thành 1, 2, 3, 4, 7, 8… — trông như thiếu ô.
     Câu ví dụ đánh dấu phần chữ mang âm bằng [ ].
     TTS không đọc được một âm đơn lẻ, nên nút nghe luôn đọc TỪ VÍ DỤ.
     ========================================================================= */
  // [ký hiệu, nhóm, từ ví dụ, gợi ý tiếng Việt]
  var IPA_CHART = [
    ["iː", "mono", "sh[ee]p",     "“i” kéo dài, miệng hơi cười"],
    ["ɪ",  "mono", "sh[i]p",      "“i” ngắn và lỏng, hơi ngả về “ê”"],
    ["ʊ",  "mono", "g[oo]d",      "“u” ngắn, môi hơi tròn"],
    ["uː", "mono", "sh[oo]t",     "“u” kéo dài, môi tròn"],
    ["ɪə", "di",   "h[ere]",      "“i-ơ”, trượt từ i sang ơ"],
    ["eɪ", "di",   "w[ai]t",      "“ây”"],
    ["e",  "mono", "b[e]d",       "giữa “e” và “ê”, ngắn"],
    ["ə",  "mono", "teach[er]",   "“ơ” rất nhẹ, không nhấn — âm hay gặp nhất"],
    ["ɜː", "mono", "b[ir]d",      "“ơ” kéo dài"],
    ["ɔː", "mono", "d[oor]",      "“o” kéo dài"],
    ["ʊə", "di",   "t[ou]rist",   "“u-ơ”"],
    ["ɔɪ", "di",   "b[oy]",       "“oi”"],
    ["əʊ", "di",   "sh[ow]",      "“âu” (giọng Anh)"],
    ["æ",  "mono", "c[a]t",       "giữa “a” và “e”, mở miệng rộng"],
    ["ʌ",  "mono", "[u]p",        "“ă” ngắn"],
    ["ɑː", "mono", "f[ar]",       "“a” kéo dài, há rộng miệng"],
    ["ɒ",  "mono", "[o]n",        "“o” ngắn (giọng Anh)"],
    ["eə", "di",   "h[air]",      "“e-ơ”"],
    ["aɪ", "di",   "m[y]",        "“ai”"],
    ["aʊ", "di",   "c[ow]",       "“ao”"],

    ["p",  "cons", "[p]ea",       "“p” bật hơi mạnh"],
    ["b",  "cons", "[b]oat",      "“b”"],
    ["t",  "cons", "[t]ea",       "gần “th”, bật hơi"],
    ["d",  "cons", "[d]og",       "“đ”, đầu lưỡi chạm lợi trên"],
    ["tʃ", "cons", "[ch]eese",    "“ch” bật hơi, môi chu ra"],
    ["dʒ", "cons", "[J]une",      "như “ch” nhưng rung cổ (“giơ”)"],
    ["k",  "cons", "[c]ar",       "“c/k” bật hơi"],
    ["g",  "cons", "[g]o",        "“g”"],
    ["f",  "cons", "[f]ly",       "“ph”"],
    ["v",  "cons", "[v]ideo",     "“v”, răng trên chạm môi dưới"],
    ["θ",  "cons", "[th]ink",     "lưỡi giữa hai răng, thổi hơi — không rung"],
    ["ð",  "cons", "[th]is",      "lưỡi giữa hai răng, có rung — gần “đ”"],
    ["s",  "cons", "[s]ee",       "“x”, nhớ đọc cả ở cuối từ"],
    ["z",  "cons", "[z]oo",       "“z” rung, như tiếng ong"],
    ["ʃ",  "cons", "[sh]all",     "“s” uốn lưỡi, môi chu ra"],
    ["ʒ",  "cons", "televi[s]ion","như ʃ nhưng rung cổ"],
    ["m",  "cons", "[m]an",       "“m”"],
    ["n",  "cons", "[n]ow",       "“n”"],
    ["ŋ",  "cons", "si[ng]",      "“ng”"],
    ["h",  "cons", "[h]at",       "“h”"],
    ["l",  "cons", "[l]ove",      "“l”; ở cuối từ cong lưỡi lên"],
    ["r",  "cons", "[r]ed",       "uốn lưỡi về sau, KHÔNG rung như “r” tiếng Việt"],
    ["w",  "cons", "[w]et",       "“qu”/“u” lướt nhanh, môi tròn"],
    ["j",  "cons", "[y]es",       "“d” miền Nam, như “i” lướt"]
  ];

  // Ký hiệu giọng Mỹ và dấu — kho từ của bạn dùng phiên âm Anh–Mỹ nên gặp rất nhiều.
  var IPA_EXTRA = [
    ["oʊ", "us",   "sh[ow]",      "“ôu” — giọng Mỹ của /əʊ/"],
    ["ɝ",  "us",   "b[ir]d",      "“ơ” kéo dài + uốn lưỡi r — giọng Mỹ của /ɜː/"],
    ["ɚ",  "us",   "teach[er]",   "“ơ” nhẹ + uốn lưỡi r — giọng Mỹ của /ə/ có r"],
    ["ɑ",  "us",   "h[o]t",       "“a” há rộng — giọng Mỹ đọc /ɒ/ thành âm này"],
    ["ɾ",  "us",   "wa[t]er",     "t kẹp giữa hai nguyên âm, đọc lướt gần “đ”"],
    ["i",  "us",   "happ[y]",     "“i” ngắn ở cuối từ"],
    ["u",  "us",   "sit[u]ation", "“u” ngắn, không nhấn"],
    ["ˈ",  "mark", "",            "nhấn mạnh âm tiết NGAY SAU dấu này"],
    ["ˌ",  "mark", "",            "nhấn phụ — nhẹ hơn ˈ"],
    ["ː",  "mark", "",            "kéo dài nguyên âm đứng trước"],
    ["(r)","mark", "",            "giọng Anh bỏ, giọng Mỹ đọc r"]
  ];

  // Cách viết khác nhau của cùng một âm, quy về ký hiệu trong bảng.
  var IPA_ALIAS = {
    "i:": "iː", "u:": "uː", "ɜ:": "ɜː", "ɔ:": "ɔː", "ɑ:": "ɑː",
    "ɡ": "g", "ɹ": "r", "ɛ": "e", "ɜ": "ɜː", "ɔ": "ɔː", "ɝː": "ɝ", "ɝ:": "ɝ",
    "ei": "eɪ", "ai": "aɪ", "oi": "ɔɪ", "au": "aʊ", "ou": "oʊ",
    "ɛə": "eə", "ɛɹ": "eə", "ʧ": "tʃ", "ʤ": "dʒ", "ɫ": "l", "ᵻ": "ɪ"
  };

  // Bí danh chỉ khác cách gõ (ɡ/g, dấu : thay cho ː) — không đáng ghi "= …" ra.
  var IPA_SILENT_ALIAS = { "ɡ": 1, "ɝː": 1, "ɝ:": 1, "i:": 1, "u:": 1, "ɜ:": 1, "ɔ:": 1, "ɑ:": 1, "ʧ": 1, "ʤ": 1, "ɫ": 1 };

  var IPA_BY = {};
  IPA_CHART.forEach(function (r) { IPA_BY[r[0]] = { sym: r[0], group: r[1], ex: r[2], vi: r[3] }; });
  IPA_EXTRA.forEach(function (r) { IPA_BY[r[0]] = { sym: r[0], group: r[1], ex: r[2], vi: r[3] }; });

  // "sh[ee]p" → "sh<mark>ee</mark>p" (HTML) hoặc "sheep" (để đọc)
  function exHtml(ex) { return esc(ex).replace(/\[(.+?)\]/, "<mark>$1</mark>"); }
  function exPlain(ex) { return ex.replace(/[\[\]]/g, ""); }

  /* Tách "/ˈfɑːloʊ ʌp ɑːn/" thành từng âm. Khớp dài nhất trước (tối đa 3 ký
     tự) để "tʃ" không bị tách thành t + ʃ, "eɪ" không thành e + ɪ. */
  function ipaTokens(raw) {
    var s = String(raw || "").replace(/^[\s\/\[]+|[\s\/\]]+$/g, "").replace(/[̀-ͯ]/g, "");
    var out = [], i = 0;
    while (i < s.length) {
      var ch = s[i];
      if (/\s|\./.test(ch)) { if (out.length && out[out.length - 1].sym !== " ") out.push({ sym: " " }); i++; continue; }
      if (s.substr(i, 3) === "(r)") { out.push(IPA_BY["(r)"]); i += 3; continue; }
      var hit = null, len = 0;
      for (var L = 3; L >= 1 && !hit; L--) {
        var piece = s.substr(i, L);
        if (piece.length < L) continue;
        var key = IPA_BY[piece] ? piece : IPA_ALIAS[piece];
        if (key && IPA_BY[key]) { hit = IPA_BY[key]; len = L; if (key !== piece && !IPA_SILENT_ALIAS[piece]) hit = Object.assign({}, hit, { written: piece }); }
      }
      if (!hit) { hit = { sym: ch, group: "unknown" }; len = 1; }
      // ː đứng sau một nguyên âm chưa có trong bảng ở dạng dài → gộp vào cho gọn
      if (hit.sym === "ː" && out.length && out[out.length - 1].group !== "mark" && out[out.length - 1].sym !== " ") {
        var prev = out[out.length - 1], longer = IPA_BY[prev.sym + "ː"];
        if (longer) { out[out.length - 1] = longer; i++; continue; }
      }
      out.push(hit); i += len;
    }
    while (out.length && out[out.length - 1].sym === " ") out.pop();
    return out;
  }

  // Phiên âm bấm được — dùng chung cho thẻ ôn, quiz và danh sách từ.
  function ipaLink(ipa, word) {
    if (!ipa) return "";
    return '<button type="button" class="ipa-link" data-ipa="' + esc(ipa) + '" data-word="' + esc(word || "") +
      '" title="Tap to see each sound">' + esc(ipa) + "</button>";
  }

  var GROUP_LABEL = { mono: "vowel", di: "diphthong", cons: "consonant", us: "American", mark: "mark" };

  function soundTile(e, i, num) {
    return '<button type="button" class="snd snd-' + e.group + '" data-say="' + esc(exPlain(e.ex)) + '" style="--i:' + (i || 0) + '">' +
      (num ? '<span class="snd-n">' + num + "</span>" : "") +
      '<span class="snd-sym">' + esc(e.sym) + "</span>" +
      '<span class="snd-ex">' + exHtml(e.ex) + "</span>" +
      '<span class="snd-vi">' + esc(e.vi) + "</span></button>";
  }

  var soundsDrawn = false;
  function renderSounds() {
    if (soundsDrawn) return;
    soundsDrawn = true;
    function pick(g) { return IPA_CHART.map(function (r) { return IPA_BY[r[0]]; }).filter(function (e) { return e.group === g; }); }
    var no = 0;   // đánh số liền mạch qua cả ba nhóm, theo thứ tự hiện ra
    function tiles(list) { return list.map(function (e, i) { no++; return soundTile(e, i, no); }).join(""); }
    $("#snd-mono").innerHTML = tiles(pick("mono"));
    $("#snd-di").innerHTML = tiles(pick("di"));
    $("#snd-cons").innerHTML = tiles(pick("cons"));
    $("#snd-us").innerHTML = IPA_EXTRA.filter(function (r) { return r[1] === "us"; })
      .map(function (r, i) { return soundTile(IPA_BY[r[0]], i); }).join("");
    $("#snd-marks").innerHTML = IPA_EXTRA.filter(function (r) { return r[1] === "mark"; })
      .map(function (r) { return '<div class="snd-mark"><b>' + esc(r[0]) + "</b><span>" + esc(r[3]) + "</span></div>"; }).join("");
  }

  // Hộp thoại: một từ, tách ra từng âm.
  function openIpa(ipa, word) {
    $("#ipa-title").textContent = ipa;
    $("#ipa-word").textContent = word || "";
    $("#ipa-say").hidden = !word || !speech.supported;
    $("#ipa-say").dataset.say = word || "";
    var stressNext = 0;   // 1 = chính, 2 = phụ
    var rows = [];
    ipaTokens(ipa).forEach(function (t) {
      if (t.sym === " ") { rows.push('<div class="ipa-gap" aria-hidden="true"></div>'); return; }
      if (t.sym === "ˈ") { stressNext = 1; return; }
      if (t.sym === "ˌ") { stressNext = 2; return; }
      if (t.group === "unknown") {
        rows.push('<div class="ipa-row is-unknown"><span class="ipa-sym">' + esc(t.sym) + '</span><span class="ipa-ex"></span><span class="ipa-vi">không có trong bảng</span><span></span></div>');
        return;
      }
      var tag = stressNext === 1 ? '<span class="ipa-stress">stress</span>' : stressNext === 2 ? '<span class="ipa-stress is-2">light stress</span>' : "";
      stressNext = 0;
      rows.push('<div class="ipa-row snd-' + t.group + '">' +
        '<span class="ipa-sym">' + (t.written ? esc(t.written) + '<small>= ' + esc(t.sym) + "</small>" : esc(t.sym)) + "</span>" +
        '<span class="ipa-ex"><span>' + (t.ex ? exHtml(t.ex) : "") + "</span>" + tag + "</span>" +
        '<span class="ipa-vi">' + esc(t.vi) + "</span>" +
        (t.ex ? '<button type="button" class="icon-btn speak" data-say="' + esc(exPlain(t.ex)) + '" aria-label="Hear ' + esc(exPlain(t.ex)) + '">' + ICON.speak + "</button>" : "<span></span>") +
        "</div>");
    });
    $("#ipa-list").innerHTML = rows.join("") || '<p style="color:var(--ink-3)">Không đọc được phiên âm này.</p>';
    $("#dlg-ipa").showModal();
  }
