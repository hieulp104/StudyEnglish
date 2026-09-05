  /* =========================================================================
     9. WORD FORM
     ========================================================================= */
  var editingId = null;
  function openWord(id) {
    editingId = id || null;
    var w = id ? wordById(id) : null;
    $("#dlg-word-title").textContent = w ? "Edit word" : "Add a word";
    $("#f-word").value = w ? w.word : "";
    $("#f-ipa").value = w ? w.ipa : "";
    $("#f-pos-in").value = w ? w.pos : "noun";
    $("#f-tags-in").value = w ? w.tags.join(", ") : "";
    $("#f-vi").value = w ? w.vi : "";
    $("#f-en").value = w ? w.en : "";
    $("#f-ex").value = w ? w.ex : "";
    $("#f-ex-vi").value = w ? w.exVi : "";
    $("#f-note").value = w ? w.note : "";
    $("#err-word").textContent = ""; $("#err-vi").textContent = "";
    $("#del-word").hidden = !w;
    $("#save-word").textContent = w ? "Save changes" : "Add to vault";
    $("#dlg-word").showModal();
    setTimeout(function () { $("#f-word").focus(); }, 40);
  }

  function submitWord(e) {
    e.preventDefault();
    var word = $("#f-word").value.trim();
    var vi = $("#f-vi").value.trim();
    var ok = true;
    $("#err-word").textContent = ""; $("#err-vi").textContent = "";
    if (!word) { $("#err-word").textContent = "Type the word you want to learn."; ok = false; }
    if (!vi) { $("#err-vi").textContent = "Add the Vietnamese meaning — it is what the quiz tests against."; ok = false; }
    var clash = state.words.filter(function (w) { return w.word.toLowerCase() === word.toLowerCase() && w.id !== editingId; })[0];
    if (clash && ok) { $("#err-word").textContent = "“" + word + "” is already in your vault."; ok = false; }
    if (!ok) return;

    var tags = $("#f-tags-in").value.split(",").map(function (t) { return t.trim(); }).filter(Boolean);
    if (editingId) {
      var w = wordById(editingId);
      w.word = word; w.ipa = $("#f-ipa").value.trim(); w.pos = $("#f-pos-in").value;
      w.vi = vi; w.en = $("#f-en").value.trim(); w.ex = $("#f-ex").value.trim();
      w.exVi = $("#f-ex-vi").value.trim();
      w.note = $("#f-note").value.trim(); w.tags = tags;
      toast("Updated");
    } else {
      state.words.unshift(normalise({
        word: word, ipa: $("#f-ipa").value.trim(), pos: $("#f-pos-in").value,
        vi: vi, en: $("#f-en").value.trim(), ex: $("#f-ex").value.trim(),
        exVi: $("#f-ex-vi").value.trim(),
        note: $("#f-note").value.trim(), tags: tags,
        level: 1, due: todayKey(), addedAt: todayKey()
      }));
      toast("“" + word + "” added — it is due today");
    }
    save();
    $("#dlg-word").close();
    if (currentView === "vault") renderVault(); else renderToday();
    renderChrome();
  }

