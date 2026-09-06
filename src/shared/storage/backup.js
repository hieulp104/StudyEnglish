  /* =========================================================================
     10. BACKUP
     ========================================================================= */
  function openData() {
    $("#export-box").value = JSON.stringify({ version: 1, exported: new Date().toISOString(), words: state.words, log: state.log, best: state.best }, null, 2);
    $("#import-box").value = "";
    $("#err-import").textContent = "";
    $("#copy-note").textContent = state.words.length + " words · " + Object.keys(state.log).length + " study days · " +
      (storageOK ? "saved in this browser" : "NOT saved — this copy is all you have");
    var ret = retiredWords().length;
    $("#purge-retired").hidden = !ret;
    $("#purge-retired").textContent = "Delete " + ret + " retired";
    $("#dlg-data").showModal();
  }
  function doImport(replace) {
    var raw = $("#import-box").value.trim();
    $("#err-import").textContent = "";
    if (!raw) { $("#err-import").textContent = "Paste a backup first, or choose a file."; return; }
    var data;
    try { data = JSON.parse(raw); }
    catch (e) { $("#err-import").textContent = "That is not valid JSON — check for a missing bracket."; return; }
    var incoming = Array.isArray(data) ? data : data.words;
    if (!Array.isArray(incoming)) { $("#err-import").textContent = 'No "words" list found in that file.'; return; }

    var clean = incoming.filter(function (w) { return w && w.word; }).map(normalise);
    if (!clean.length) { $("#err-import").textContent = "That backup has no usable words."; return; }

    if (replace) {
      state.words = clean;
      state.log = data.log || {};
      state.best = data.best || 0;
      toast("Replaced with " + clean.length + " words");
    } else {
      var have = {};
      state.words.forEach(function (w) { have[w.word.toLowerCase()] = true; });
      var added = 0;
      clean.forEach(function (w) { if (!have[w.word.toLowerCase()]) { w.id = uid(); state.words.push(w); added++; } });
      if (data.log) Object.keys(data.log).forEach(function (k) {
        if (!state.log[k]) state.log[k] = data.log[k];
        else { state.log[k].reviews += data.log[k].reviews || 0; state.log[k].correct += data.log[k].correct || 0; }
      });
      toast(added ? "Merged " + added + " new words" : "No new words to merge");
    }
    save();
    $("#dlg-data").close();
    go(currentView);
  }

  function confirmThen(title, text, okLabel, fn) {
    $("#confirm-title").textContent = title;
    $("#confirm-text").textContent = text;
    $("#confirm-ok").textContent = okLabel;
    var dlg = $("#dlg-confirm");
    function handler() { $("#confirm-ok").removeEventListener("click", handler); dlg.close(); fn(); }
    $("#confirm-ok").addEventListener("click", handler);
    dlg.addEventListener("close", function once() { $("#confirm-ok").removeEventListener("click", handler); dlg.removeEventListener("close", once); });
    dlg.showModal();
  }

