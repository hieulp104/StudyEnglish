  /* =========================================================================
     5c. WORD FORMS
     A blank in an example sentence only works if it can find the word as the
     sentence actually inflects it — "took on" for "take on", "ran out of" for
     "run out of". Regular endings are generated; the irregulars that show up
     in everyday example sentences are listed.
     ========================================================================= */
  var IRREGULAR = {
    be: "is are was were been being am", have: "has had having", do: "does did done doing",
    take: "took taken takes taking", run: "ran runs running", get: "got gotten gets getting",
    go: "went gone goes going", make: "made makes making", see: "saw seen sees seeing",
    come: "came comes coming", give: "gave given gives giving", keep: "kept keeps keeping",
    hold: "held holds holding", find: "found finds finding", think: "thought thinks thinking",
    bring: "brought brings bringing", buy: "bought buys buying", catch: "caught catches catching",
    teach: "taught teaches teaching", leave: "left leaves leaving", lose: "lost loses losing",
    meet: "met meets meeting", pay: "paid pays paying", put: "puts putting", read: "reads reading",
    say: "said says saying", sell: "sold sells selling", send: "sent sends sending",
    set: "sets setting", sit: "sat sits sitting", speak: "spoke spoken speaks speaking",
    spend: "spent spends spending", stand: "stood stands standing", tell: "told tells telling",
    understand: "understood understands understanding", write: "wrote written writes writing",
    break: "broke broken breaks breaking", choose: "chose chosen chooses choosing",
    drive: "drove driven drives driving", eat: "ate eaten eats eating", fall: "fell fallen falls falling",
    feel: "felt feels feeling", grow: "grew grown grows growing", know: "knew known knows knowing",
    learn: "learnt learned learns learning", mean: "meant means meaning",
    rise: "rose risen rises rising", show: "showed shown shows showing",
    wear: "wore worn wears wearing", win: "won wins winning", begin: "began begun begins beginning"
  };
  function formsOf(w) {
    w = w.toLowerCase();
    var out = [w];
    if (IRREGULAR[w]) out = out.concat(IRREGULAR[w].split(" "));
    out.push(w + "s", w + "ed", w + "ing", w + "ly", w + "er", w + "est");
    if (/e$/.test(w)) out.push(w + "d", w.slice(0, -1) + "ing");
    if (/[^aeiou]y$/.test(w)) out.push(w.slice(0, -1) + "ies", w.slice(0, -1) + "ied", w.slice(0, -1) + "ily");
    if (/(s|x|z|ch|sh)$/.test(w)) out.push(w + "es");
    if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) out.push(w + w.slice(-1) + "ing", w + w.slice(-1) + "ed");
    return out.sort(function (a, b) { return b.length - a.length; });   // longest first so "resilient" beats "resil"
  }
  // Matches the head word in any of its forms, followed by the rest of a
  // phrasal verb if there is one ("run out of" → /\b(ran|runs|run)\s+out\s+of\b/i).
  function formsRegex(phrase, flags) {
    var parts = phrase.trim().split(/\s+/);
    var head = "(?:" + formsOf(parts[0]).map(escapeRe).join("|") + ")";
    var tail = parts.slice(1).map(function (p) { return "\\s+" + escapeRe(p.toLowerCase()); }).join("");
    return new RegExp("\\b" + head + tail + "\\b", flags || "i");
  }

