(() => {
  if (window.velenkaSkinApply) return;
  const key = "velenka-card-skin";
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  };
  function apply(skin = read()) {
    const root = document.documentElement;
    if (skin.base && skin.base !== "original") root.dataset.skin = skin.base;
    else delete root.dataset.skin;
    if (skin.faction) root.dataset.faction = skin.faction;
    else delete root.dataset.faction;
  }
  window.velenkaSkinApply = apply;
  window.velenkaSkinSave = (skin) => {
    const next = { ...read(), ...skin };
    if (!next.base || next.base === "original") delete next.base;
    if (!next.faction) delete next.faction;
    localStorage.setItem(key, JSON.stringify(next));
    apply(next);
  };
  apply();
  window.addEventListener("storage", (event) => {
    if (event.key === key) apply();
  });
})();
