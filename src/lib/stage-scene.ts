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

export type StageAudio = { src: string; label: string };
export const SFX_PRESETS = [
  { id: "/sfx/rain.mp3", label: "雨聲（循環）", loop: true },
  { id: "/sfx/thunder.mp3", label: "雷聲", loop: false },
  { id: "/sfx/bell.mp3", label: "鐘聲", loop: false },
  { id: "/sfx/academy-bell.mp3", label: "學院鐘", loop: false },
  { id: "/sfx/heartbeat.mp3", label: "心跳", loop: false },
  { id: "/sfx/alarm.mp3", label: "警報聲", loop: false },
  { id: "/sfx/night-street.mp3", label: "夜街（循環）", loop: true },
  { id: "/sfx/tavern.mp3", label: "酒館人聲（循環）", loop: true },
  { id: "/sfx/wind.mp3", label: "風聲（循環）", loop: true },
  { id: "/sfx/waves.mp3", label: "海浪（循環）", loop: true },
  { id: "/sfx/fire.mp3", label: "火爐（循環）", loop: true },
  { id: "/sfx/door.mp3", label: "開門", loop: false },
  { id: "/sfx/glass.mp3", label: "玻璃碎", loop: false },
  { id: "/sfx/whisper.mp3", label: "耳語", loop: false },
  { id: "/sfx/footsteps.mp3", label: "腳步", loop: false },
] as const;
export const MUSIC_CATEGORIES = [
  { id: "town", label: "日常／城鎮", tracks: [
    { id: "/music/town-day.mp3", label: "城鎮白天" },
    { id: "/music/market-morning.mp3", label: "市場晨光" },
    { id: "/music/tram-street.mp3", label: "電車街" },
    { id: "/music/park-afternoon.mp3", label: "公園午後" },
    { id: "/music/cafe-corner.mp3", label: "咖啡角落" },
    { id: "/music/festival-prep.mp3", label: "節慶準備" },
  ] },
  { id: "tavern", label: "酒館", tracks: [
    { id: "/music/tavern.mp3", label: "酒館" },
    { id: "/music/tavern-fiddle.mp3", label: "提琴酒館" },
    { id: "/music/tavern-late.mp3", label: "深夜酒館" },
    { id: "/music/tavern-toast.mp3", label: "舉杯" },
    { id: "/music/tavern-backroom.mp3", label: "酒館後房" },
    { id: "/music/tavern-rainy.mp3", label: "雨天酒館" },
  ] },
  { id: "academy", label: "學院", tracks: [
    { id: "/music/academy.mp3", label: "學院" },
    { id: "/music/academy-library.mp3", label: "圖書館" },
    { id: "/music/academy-classroom.mp3", label: "教室午後" },
    { id: "/music/academy-training.mp3", label: "訓練場" },
    { id: "/music/academy-greenhouse.mp3", label: "溫室" },
    { id: "/music/academy-night.mp3", label: "學院夜燈" },
  ] },
  { id: "investigation", label: "調查／懸疑", tracks: [
    { id: "/music/investigation.mp3", label: "調查" },
    { id: "/music/tension.mp3", label: "緊張" },
    { id: "/music/clue-room.mp3", label: "線索房" },
    { id: "/music/interrogation.mp3", label: "盤問" },
    { id: "/music/following.mp3", label: "跟蹤" },
    { id: "/music/archive-secret.mp3", label: "檔案秘密" },
    { id: "/music/invest-noir-piano.mp3", label: "★夜探鋼琴" },
    { id: "/music/invest-case-file.mp3", label: "★案件卷宗" },
    { id: "/music/invest-clue-thread.mp3", label: "★線索紅線" },
    { id: "/music/invest-night-tail.mp3", label: "★夜跟蹤" },
    { id: "/music/invest-deduction.mp3", label: "★推理" },
    { id: "/music/invest-surveillance.mp3", label: "監視" },
    { id: "/music/invest-archive-dust.mp3", label: "檔案塵" },
    { id: "/music/invest-interrogation-room.mp3", label: "審訊室" },
    { id: "/music/invest-cold-trail.mp3", label: "冷線索" },
    { id: "/music/invest-evidence-lab.mp3", label: "證物室" },
  ] },
  { id: "horror", label: "恐怖", tracks: [
    { id: "/music/horror.mp3", label: "恐怖" },
    { id: "/music/horror-whisper.mp3", label: "耳語走廊" },
    { id: "/music/horror-oldhouse.mp3", label: "舊屋" },
    { id: "/music/horror-ritual.mp3", label: "儀式" },
    { id: "/music/horror-eye.mp3", label: "眼睛" },
    { id: "/music/horror-basement.mp3", label: "地庫" },
    { id: "/music/horror-cathedral.mp3", label: "鏽蝕大教堂" },
    { id: "/music/horror-subsonic.mp3", label: "地底次聲" },
    { id: "/music/horror-fogtown.mp3", label: "霧鎮鋼琴" },
    { id: "/music/horror-machine.mp3", label: "機器低語" },
    { id: "/music/horror-gothic.mp3", label: "哥德合唱" },
    { id: "/music/horror-ritual-drum.mp3", label: "★儀式鼓" },
    { id: "/music/horror-black-rain.mp3", label: "★黑雨" },
    { id: "/music/horror-crawling-strings.mp3", label: "★爬行弦樂" },
    { id: "/music/horror-abyss-choir.mp3", label: "★深淵合唱" },
    { id: "/music/horror-mirror-room.mp3", label: "★鏡房" },
    { id: "/music/horror-final-door.mp3", label: "最後一道門" },
    { id: "/music/horror-glass-corridor.mp3", label: "玻璃走廊" },
    { id: "/music/horror-empty-ward.mp3", label: "空病房" },
    { id: "/music/horror-drowned-bell.mp3", label: "沉鐘" },
    { id: "/music/horror-insect-hive.mp3", label: "蟲巢" },
  ] },
  { id: "battle", label: "戰鬥", tracks: [
    { id: "/music/battle.mp3", label: "戰鬥" },
    { id: "/music/battle-alley.mp3", label: "後巷戰" },
    { id: "/music/battle-chase.mp3", label: "追逐" },
    { id: "/music/battle-boss.mp3", label: "強敵" },
    { id: "/music/battle-defense.mp3", label: "守住門口" },
    { id: "/music/battle-final.mp3", label: "最後決戰" },
  ] },
  { id: "noble", label: "貴族", tracks: [
    { id: "/music/noble-ball.mp3", label: "貴族舞會" },
    { id: "/music/noble-garden.mp3", label: "莊園花園" },
    { id: "/music/noble-dinner.mp3", label: "晚宴" },
    { id: "/music/noble-waltz.mp3", label: "華爾滋" },
    { id: "/music/noble-intrigue.mp3", label: "暗湧" },
    { id: "/music/noble-morning.mp3", label: "貴族晨光" },
  ] },
  { id: "night", label: "夜晚／雨", tracks: [
    { id: "/music/night-street.mp3", label: "夜街" },
    { id: "/music/rain-night.mp3", label: "雨夜" },
    { id: "/music/night-alley.mp3", label: "夜巷" },
    { id: "/music/rain-rooftop.mp3", label: "雨打屋簷" },
    { id: "/music/midnight-tram.mp3", label: "午夜電車" },
    { id: "/music/oldcity-rain.mp3", label: "舊城雨聲" },
  ] },
] as const;
export const MUSIC_PRESETS = MUSIC_CATEGORIES.flatMap((c) => c.tracks.map((t) => ({ ...t, category: c.id })));
export function audioListOf(raw: unknown): StageAudio[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is StageAudio => Boolean(r) && typeof r === "object" && typeof (r as StageAudio).src === "string" && Boolean((r as StageAudio).src))
    .map((r) => ({ src: r.src, label: typeof r.label === "string" && r.label ? r.label : "音檔" })).slice(0, 8);
}
export type StageControls = { musicVolume: number; musicRate: number; sfxVolume: number; fxSpeed: number; fxIntensity: number; fxDensity: number };
export const DEFAULT_CONTROLS: StageControls = { musicVolume: 0.7, musicRate: 1, sfxVolume: 0.8, fxSpeed: 1, fxIntensity: 1, fxDensity: 1 };
export type StageScene = {
  controls: StageControls;
  music: StageAudio[];
  sfx: StageAudio[];
  muted: boolean;
  sfxToken: number;
  background: string | null;
  backgroundKind: "image" | "video";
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
  playlistIndex: number;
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
  controls: DEFAULT_CONTROLS,
  music: [],
  sfx: [],
  muted: false,
  sfxToken: 0,
  background: null,
  backgroundKind: "image",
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
  playlistIndex: -1,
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

export function normalizeStage(input: unknown): StageScene {
  try {
    const parsed = (input && typeof input === "object" ? input : {}) as Partial<StageScene>;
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
    const clamp=(v:unknown,d:number,lo:number,hi:number)=>{if(v==null||v===""||typeof v==="boolean")return d;const n=Number(v);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d};
    const c=(parsed.controls??{}) as Partial<StageControls>;
    return {
      controls:{musicVolume:clamp(c.musicVolume,0.7,0,1),musicRate:clamp(c.musicRate,1,0.5,1.5),sfxVolume:clamp(c.sfxVolume,0.8,0,1),fxSpeed:clamp(c.fxSpeed,1,0.3,2.5),fxIntensity:clamp(c.fxIntensity,1,0,1),fxDensity:clamp(c.fxDensity,1,0.2,2)},
      muted: parsed.muted === true,
      music: audioListOf(parsed.music),
      sfx: audioListOf(parsed.sfx),
      sfxToken: Number(parsed.sfxToken) || 0,
      playlistIndex: Number.isInteger(parsed.playlistIndex) ? Number(parsed.playlistIndex) : -1,
      background: typeof parsed.background === "string" ? parsed.background : null,
      backgroundKind: parsed.backgroundKind === "video" || isVideoSrc(typeof parsed.background === "string" ? parsed.background : null) ? "video" : "image",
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

export function readStage(): StageScene {
  if (typeof window === "undefined") return EMPTY_STAGE;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY_STAGE;
    return normalizeStage(JSON.parse(raw));
  } catch { return EMPTY_STAGE; }
}

export function writeStage(scene: StageScene): boolean {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(scene);
    channel.close();
  } catch { /* ignore */ }
  try { window.localStorage.setItem(KEY, JSON.stringify(scene)); return true; } catch { return false; }
}

export function subscribeStage(onScene: (scene: StageScene) => void) {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event) => {
    const data = event.data as StageScene | undefined;
    if (data && Array.isArray(data.figures)) onScene(normalizeStage(data));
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

// ── 場景序列（電視播放清單） ──────────────────────────────────
// 同舞台狀態一樣存 GM 電腦 localStorage：電視係同一部機第二個畫面，唔使上 server。
export type StagePlaylistItem = { src: string; label: string; music?: StageAudio[]; fx?: string[]; sfx?: StageAudio[] };
const PLAYLIST_KEY = "velenka-stage-playlist-v1";
const MODULE_KEY = "velenka-stage-module-v1";
const scoped = (base: string, moduleId?: string) => moduleId ? `${base}:${moduleId}` : base;
export function readStageModule(): string {
  try { return window.localStorage.getItem(MODULE_KEY) || ""; } catch { return ""; }
}
export function writeStageModule(moduleId: string) {
  try { window.localStorage.setItem(MODULE_KEY, moduleId); } catch { /* ignore */ }
}

export function readPlaylist(moduleId?: string): StagePlaylistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(scoped(PLAYLIST_KEY, moduleId)) || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row): row is StagePlaylistItem =>
        Boolean(row) && typeof row === "object" &&
        typeof (row as StagePlaylistItem).src === "string" && Boolean((row as StagePlaylistItem).src))
      .map((row) => ({ src: row.src, label: typeof row.label === "string" && row.label ? row.label : "場景", music: audioListOf(row.music), fx: Array.isArray(row.fx) ? row.fx.filter((k): k is string => typeof k === "string") : [], sfx: audioListOf(row.sfx) }))
      .slice(0, 60);
  } catch {
    return [];
  }
}

export function writePlaylist(items: StagePlaylistItem[], moduleId?: string): boolean {
  try { window.localStorage.setItem(scoped(PLAYLIST_KEY, moduleId), JSON.stringify(items.slice(0, 60))); return true; } catch { return false; }
}

// ── 地點圖格（4 行 × 5 列 = 20 格）──────────────────────────────
// GM 自由添加地圖／場景圖，每格標注地點。存 GM 電腦 localStorage；
// 上載嘅圖本身入 server 背景槽，格入面只存 URL。
export function isVideoSrc(src: string | null | undefined) { return Boolean(src && (/^data:video\//i.test(src) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(src))); }
export type StageBox = { src: string; kind?: "image" | "video"; label: string; place: string; music?: StageAudio[]; fx?: string[]; sfx?: StageAudio[] } | null;
export const STAGE_BOX_COUNT = 20;
const BOXES_KEY = "velenka-stage-boxes-v1";

/** null = 未設定過，圖格全部空（唔預設場景）；之後永遠係 20 格陣列。 */
export function readStageBoxes(moduleId?: string): StageBox[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(scoped(BOXES_KEY, moduleId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return Array.from({ length: STAGE_BOX_COUNT }, (_, i) => {
      const row = parsed[i] as { src?: unknown; kind?: unknown; label?: unknown; place?: unknown } | null;
      if (!row || typeof row.src !== "string" || !row.src) return null;
      const r = row as { music?: unknown; fx?: unknown; sfx?: unknown };
      return {
        src: row.src,
        kind: row.kind === "video" || isVideoSrc(row.src) ? "video" : "image",
        label: typeof row.label === "string" && row.label ? row.label : "場景",
        place: typeof row.place === "string" ? row.place : "",
        music: audioListOf(r.music),
        fx: Array.isArray(r.fx) ? r.fx.filter((k): k is string => typeof k === "string") : [],
        sfx: audioListOf(r.sfx),
      };
    });
  } catch {
    return null;
  }
}

export function writeStageBoxes(boxes: StageBox[], moduleId?: string): boolean {
  try {
  window.localStorage.setItem(
    scoped(BOXES_KEY, moduleId),
    JSON.stringify(Array.from({ length: STAGE_BOX_COUNT }, (_, i) => boxes[i] ?? null)),
  );
  return true;
  } catch { return false; }
}
