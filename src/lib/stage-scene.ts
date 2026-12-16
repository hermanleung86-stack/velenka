export type FigurePlace = { x: number; y: number; h: number };

export const STAGE_LOOPS = [
  ["rain", "下雨"],
  ["snow", "下雪"],
  ["hurt", "受傷"],
  ["breath", "深呼吸"],
  ["fog", "濃霧"],
  ["spot", "聚光"],
  ["alarm", "警報"],
  ["blood", "流血"],
] as const;

export const STAGE_HITS = [
  ["bolt", "雷電"],
  ["flash", "閃光彈"],
  ["crack", "屏幕破裂"],
  ["quake", "地震"],
] as const;

export const NAME_STYLES = [
  { id: "serif", label: "端正", family: '"Noto Serif TC", serif', note: "術士學生" },
  { id: "sans", label: "清晰", family: '"Noto Sans TC", sans-serif', note: "執法隊" },
  { id: "cute", label: "可愛", family: '"ZCOOL KuaiLe", cursive', note: "輕一點的場面" },
  { id: "cool", label: "酷", family: '"ZCOOL QingKe HuangYou", sans-serif', note: "靈探" },
  { id: "brush", label: "毛筆", family: '"Ma Shan Zheng", cursive', note: "邊防軍" },
  { id: "hand", label: "手寫", family: '"Liu Jian Mao Cao", cursive', note: "私下、隨便" },
] as const;

export type NameStyleId = (typeof NAME_STYLES)[number]["id"];

export function nameStyleOf(id: string | null | undefined) {
  return NAME_STYLES.find((item) => item.id === id) ?? NAME_STYLES[0];
}
export type StageLoopKey = (typeof STAGE_LOOPS)[number][0];
export type StageHitKey = (typeof STAGE_HITS)[number][0];
export type StageFx = Record<StageLoopKey, boolean>;
export type StageBurst = { key: StageHitKey; token: number; slot: number } | null;

export type StageScene = {
  background: string | null;
  bg: { zoom: number; x: number; y: number };
  figures: [string | null, string | null, string | null, string | null];
  names: [string | null, string | null, string | null, string | null];
  showNames: boolean;
  nameFont: NameStyleId;
  figureKind: "zoom" | "body";
  giant: boolean;
  characterBox: boolean;
  cast: 1 | 2 | 3 | 4;
  places: [FigurePlace, FigurePlace, FigurePlace, FigurePlace];
  fx: StageFx;
  burst: StageBurst;
};

const KEY = "velenka-stage-v1";
const CHANNEL = "velenka-stage";

export const DEFAULT_PLACES: StageScene["places"] = [
  { x: 2, y: 14, h: 86 },
  { x: 22, y: 22, h: 78 },
  { x: 50, y: 22, h: 78 },
  { x: 70, y: 14, h: 86 },
];

export function isStageFigure(src: string | null | undefined) {
  if (!src) return false;
  return src.includes("/api/character-cutout/") || src.includes("/api/npc-portrait/");
}

export const EMPTY_FX: StageFx = {
  rain: false,
  snow: false,
  hurt: false,
  breath: false,
  fog: false,
  spot: false,
  alarm: false,
  blood: false,
};

export const EMPTY_STAGE: StageScene = {
  background: null,
  bg: { zoom: 1, x: 0, y: 0 },
  figures: [null, null, null, null],
  names: [null, null, null, null],
  showNames: true,
  nameFont: "serif",
  figureKind: "zoom",
  giant: false,
  characterBox: false,
  cast: 4,
  places: DEFAULT_PLACES,
  fx: EMPTY_FX,
  burst: null,
};

function placeOf(raw: unknown, fallback: FigurePlace): FigurePlace {
  if (!raw || typeof raw !== "object") return fallback;
  const row = raw as Partial<FigurePlace>;
  const x = Number(row.x);
  const y = Number(row.y);
  const h = Number(row.h);
  return {
    x: Number.isFinite(x) ? x : fallback.x,
    y: Number.isFinite(y) ? y : fallback.y,
    h: Number.isFinite(h) ? Math.min(160, Math.max(12, h)) : fallback.h,
  };
}

function namesOf(raw: unknown): StageScene["names"] {
  const list = Array.isArray(raw) ? raw : [];
  return [0, 1, 2, 3].map((index) => {
    const name = list[index];
    return typeof name === "string" && name.trim() ? name.trim() : null;
  }) as StageScene["names"];
}

export function readStage(): StageScene {
  if (typeof window === "undefined") return EMPTY_STAGE;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY_STAGE;
    const parsed = JSON.parse(raw) as Partial<StageScene>;
    const figures = Array.isArray(parsed.figures) ? parsed.figures.slice(0, 4) : [];
    while (figures.length < 4) figures.push(null);
    const places = DEFAULT_PLACES.map((fallback, index) =>
      placeOf(Array.isArray(parsed.places) ? parsed.places[index] : null, fallback),
    ) as StageScene["places"];
    const bg = parsed.bg;
    const zoom = Number(bg?.zoom);
    const bx = Number(bg?.x);
    const by = Number(bg?.y);
    const fx = { ...EMPTY_FX };
    for (const [key] of STAGE_LOOPS) fx[key] = Boolean(parsed.fx?.[key]);
    const burstRaw = parsed.burst;
    const hitKey = burstRaw && typeof burstRaw === "object" ? String(burstRaw.key) : "";
    const hit = STAGE_HITS.some(([key]) => key === hitKey) ? (hitKey as StageHitKey) : null;
    const token = Number(burstRaw && typeof burstRaw === "object" ? burstRaw.token : 0);
    return {
      background: typeof parsed.background === "string" ? parsed.background : null,
      bg: {
        zoom: Number.isFinite(zoom) ? Math.min(6, Math.max(0.4, zoom)) : 1,
        x: Number.isFinite(bx) ? bx : 0,
        y: Number.isFinite(by) ? by : 0,
      },
      figures: figures.map((item) => (typeof item === "string" && item ? item : null)) as StageScene["figures"],
      names: namesOf(parsed.names),
      showNames: parsed.showNames !== false,
      nameFont: nameStyleOf(typeof parsed.nameFont === "string" ? parsed.nameFont : "").id,
      figureKind: parsed.figureKind === "body" ? "body" : "zoom",
      giant: parsed.giant === true || (parsed as { toBottom?: boolean }).toBottom === true,
      characterBox: parsed.characterBox === true,
      cast: parsed.cast === 1 || parsed.cast === 2 || parsed.cast === 3 ? parsed.cast : 4,
      places,
      fx,
      burst: hit && Number.isFinite(token) ? { key: hit, token, slot: Math.min(3, Math.max(0, Number(burstRaw?.slot) || 0)) } : null,
    };
  } catch {
    return EMPTY_STAGE;
  }
}

export function writeStage(scene: StageScene) {
  window.localStorage.setItem(KEY, JSON.stringify(scene));
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(scene);
  channel.close();
}

export function subscribeStage(onScene: (scene: StageScene) => void) {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event) => {
    const data = event.data as StageScene | undefined;
    if (data && Array.isArray(data.figures)) onScene(readStage());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) onScene(readStage());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    channel.close();
    window.removeEventListener("storage", onStorage);
  };
}

type ScreenBox = { availLeft: number; availTop: number; availWidth: number; availHeight: number; isPrimary?: boolean };

function hideStageChrome(win: Window | null) {
  if (!win) return;
  const kick = () => {
    try {
      if (!win.document.fullscreenElement) void win.document.documentElement.requestFullscreen();
    } catch {
      /* 瀏覽器不允許時保持彈出視窗 */
    }
  };
  kick();
  win.addEventListener("load", kick, { once: true });
}

export async function openStageOnSecondScreen() {
  const place = (win: Window | null, box: ScreenBox) => {
    if (!win) return;
    win.moveTo(box.availLeft, box.availTop);
    win.resizeTo(box.availWidth, box.availHeight);
    win.focus();
  };
  const features = (box: ScreenBox) =>
    `popup=yes,menubar=no,toolbar=no,location=no,status=no,left=${box.availLeft},top=${box.availTop},width=${box.availWidth},height=${box.availHeight}`;
  const opened = window.open("/stage", "velenka-stage", "popup=yes,menubar=no,toolbar=no,location=no,status=no");
  hideStageChrome(opened);
  try {
    const getDetails = (window as Window & { getScreenDetails?: () => Promise<{ currentScreen: ScreenBox; screens: ScreenBox[] }> }).getScreenDetails;
    if (getDetails) {
      const details = await getDetails();
      const screens = details.screens ?? [];
      const other =
        screens.find((screen) => screen !== details.currentScreen && screen.isPrimary === false) ??
        screens.find((screen) => screen !== details.currentScreen) ??
        screens[1];
      const target = other ?? details.currentScreen;
      place(opened, target);
      return;
    }
  } catch {
    /* 瀏覽器不允許讀第二個螢幕時，改開到現在螢幕的右邊 */
  }
  const screenBox = window.screen as Screen & { availLeft?: number; availTop?: number };
  const box = {
    availLeft: (screenBox.availLeft ?? 0) + window.screen.availWidth,
    availTop: screenBox.availTop ?? 0,
    availWidth: window.screen.availWidth,
    availHeight: window.screen.availHeight,
  };
  if (!opened) {
    place(window.open("/stage", "velenka-stage", features(box)), box);
    return;
  }
  place(opened, box);
}
