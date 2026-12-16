(() => {
  if (new URLSearchParams(location.search).has("embed")) return;
  if (!document.querySelector(".char-page")) return;

  const id = new URLSearchParams(location.search).get("id") || "";
  const pages = [
    ["角色", ""],
    ["能力", "/abilities/"],
    ["裝備", "/items/"],
    ["術式", "/spells/"],
    ["特性", "/traits/"],
    ["關係", "/relationships/"],
    ["其他", "/other/"],
  ];
  const sideNames = new Set(["能力", "裝備", "術式", "特性", "關係", "其他"]);
  function isPad() {
    return false;
  }
  const frames = new Map();
  const desk = document.querySelector(".desk-shell");
  const board = document.createElement("div");
  board.className = "ipad-board";
  const side = document.createElement("div");
  side.className = "sheet-side";
  const sideBar = document.createElement("nav");
  sideBar.className = "sheet-side-bar";
  sideBar.setAttribute("aria-label", "其餘分頁");
  const bar = document.createElement("nav");
  bar.className = "sheet-bar";
  bar.setAttribute("aria-label", "角色頁");
  document.body.classList.add("sheet-shell");
  document.querySelector(".academy-navigation")?.setAttribute("hidden", "");

  let current = "角色";
  let sidePage = "能力";

  function srcFor(path) {
    const url = new URL(path, location.origin);
    url.searchParams.set("embed", "1");
    if (isPad()) url.searchParams.set("pane", "ipad");
    if (id) url.searchParams.set("id", id);
    return url.pathname + url.search;
  }

  function loadFrame(label) {
    const path = pages.find(([name]) => name === label)?.[1];
    if (!path) return;
    const frame = frames.get(label);
    if (!frame) return;
    const next = srcFor(path);
    if (frame.getAttribute("src") !== next) frame.src = next;
  }

  function show(name) {
    if (!pages.some(([label]) => label === name)) name = "角色";
    current = name;
    if (sideNames.has(name)) sidePage = name;
    const wide = isPad();
    const activeSide = sideNames.has(name) ? name : sidePage;
    for (const [label, frame] of frames) {
      const on = wide ? label === activeSide : label === name;
      frame.classList.toggle("is-on", on);
      if (on) loadFrame(label);
    }
    document.body.classList.toggle("sheet-away", !wide && name !== "角色");
    for (const button of bar.querySelectorAll("button")) {
      button.setAttribute("aria-current", button.dataset.page === (wide ? activeSide : name) ? "page" : "false");
    }
    for (const button of sideBar.querySelectorAll("button")) {
      button.setAttribute("aria-current", button.dataset.page === activeSide ? "page" : "false");
    }
    const hashName = wide ? activeSide : name;
    const next = location.pathname + location.search + "#" + encodeURIComponent(hashName);
    if (location.hash !== "#" + encodeURIComponent(hashName)) history.replaceState(null, "", next);
  }

  function place() {
    const wide = isPad();
    document.body.classList.toggle("sheet-ipad", wide);
    const dossier = desk.querySelector(".academy-dossier");
    if (dossier) {
      dossier.style.width = "";
      dossier.style.height = "";
      dossier.style.transform = "";
      dossier.style.transformOrigin = "";
    }
    if (wide) {
      side.replaceChildren(sideBar);
      for (const [label, frame] of frames) {
        if (sideNames.has(label)) side.append(frame);
      }
      board.append(desk, side);
      if (board.parentElement !== document.body) document.body.append(board);
    } else if (desk.parentElement !== document.body) {
      document.body.insertBefore(desk, board);
      for (const frame of frames.values()) document.body.insertBefore(frame, board);
      document.body.insertBefore(bar, board);
    }
    show(current);
    requestAnimationFrame(() => window.velenkaFitDoll?.());
  }

  for (const [name, path] of pages) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = name;
    button.textContent = name;
    button.onclick = () => show(name);
    bar.append(button);
    if (sideNames.has(name)) {
      const sideButton = document.createElement("button");
      sideButton.type = "button";
      sideButton.dataset.page = name;
      sideButton.textContent = name;
      sideButton.onclick = () => show(name);
      sideBar.append(sideButton);
    }
    if (!path) continue;
    const frame = document.createElement("iframe");
    frame.className = "sheet-frame" + (name === "能力" ? " sheet-mid" : " sheet-rest");
    frame.title = name;
    frames.set(name, frame);
    document.body.append(frame);
  }
  document.body.append(bar, board);
  window.addEventListener("resize", () => {
    const wide = isPad();
    if (wide !== document.body.classList.contains("sheet-ipad")) place();
  });
  const start = decodeURIComponent((location.hash || "#角色").slice(1));
  current = pages.some(([name]) => name === start) ? start : "角色";
  if (sideNames.has(current)) sidePage = current;
  place();
  const warm = () => { for (const label of frames.keys()) loadFrame(label); };
  setTimeout(warm, 2500);
})();
