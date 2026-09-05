  /* =========================================================================
     6. THEME
     ========================================================================= */
  var SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/></svg>';
  var MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
  function systemDark() { return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches; }
  function effectiveDark() {
    if (state.settings.theme === "dark") return true;
    if (state.settings.theme === "light") return false;
    return systemDark();
  }
  function applyTheme() {
    var t = state.settings.theme;
    if (t === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    var dark = effectiveDark();
    var icon = $("#theme-icon");
    icon.innerHTML = dark ? SUN : MOON;
    icon.classList.remove("swap");
    void icon.offsetWidth;
    icon.classList.add("swap");
    $("#theme-label").textContent = dark ? "Light" : "Dark";
  }

