(() => {
  if (window.velenkaSkinApply) return;
  const key = "velenka-card-skin";
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  };
  function apply(skin = read(), explicit = false) {
    const root = document.documentElement;
    delete root.dataset.skin;
    if (skin.faction) root.dataset.faction = skin.faction;
    else delete root.dataset.faction;
    if (explicit) {
      try {
        localStorage.setItem("velenka-frame-v2", !skin.base || skin.base === "original" ? "off" : "auto");
      } catch {}
    }
    document.dispatchEvent(new Event("velenka-frame"));
  }
  window.velenkaSkinApply = apply;
  window.velenkaSkinSave = (skin) => {
    const next = { ...read(), ...skin };
    apply(next, Object.hasOwn(skin, "base"));
    if (!next.base || next.base === "original") delete next.base;
    if (!next.faction) delete next.faction;
    localStorage.setItem(key, JSON.stringify(next));
  };
  apply();
  window.addEventListener("storage", (event) => {
    if (event.key === key) apply();
  });
})();
