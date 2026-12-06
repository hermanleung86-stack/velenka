export type FigureKind = "plain" | "ink" | "paper" | "chibi" | "gothic" | "mech" | "wash" | "line" | "pixel" | "toon";

export type FigureSpec = {
  label: string;
  kind: FigureKind;
  note: string;
  /** New art. Stays out of the gacha until the GM ticks it. */
  pick?: boolean;
  head: number;
  body: number;
  tall: number;
  arm: number;
  hair?: boolean;
  cape?: boolean;
  hat?: boolean;
  armor?: boolean;
  /** Healthy pose. Yellow and red change that body part. */
  pose?: "flex" | "guard" | "root";
  /** Cartoon look. */
  toon?: "plain" | "cap" | "cat" | "hood";
  group?: "series" | "stratum";
  match?: string;
  skin?: string;
  shirt?: string;
  mark?: "book" | "badge" | "scarf" | "hood" | "crest" | "coin" | "patch" | "collar";
  costume?: "student" | "detective" | "police" | "border" | "noble" | "rich" | "elite" | "spice" | "common" | "hill" | "army" | "law" | "poor";
};

export const HP_FIGURES: FigureSpec[] = [
  { label: "圓臉", kind: "plain", note: "幾何", head: 16, body: 28, tall: 36, arm: 7 },
  { label: "高瘦", kind: "plain", note: "幾何", head: 12, body: 18, tall: 48, arm: 5 },
  { label: "壯碩", kind: "plain", note: "幾何", head: 15, body: 36, tall: 32, arm: 9 },
  { label: "矮圓", kind: "plain", note: "幾何", head: 18, body: 34, tall: 26, arm: 8 },
  { label: "長髮", kind: "plain", note: "幾何", head: 14, body: 24, tall: 40, arm: 6, hair: true },
  { label: "披風", kind: "plain", note: "幾何", head: 13, body: 22, tall: 40, arm: 6, cape: true },
  { label: "帽子", kind: "plain", note: "幾何", head: 13, body: 24, tall: 36, arm: 6, hat: true },
  { label: "短袍", kind: "plain", note: "幾何", head: 13, body: 32, tall: 46, arm: 6 },
  { label: "鎧甲", kind: "plain", note: "幾何", head: 14, body: 32, tall: 38, arm: 7, armor: true },
  { label: "寬袖", kind: "plain", note: "幾何", head: 14, body: 22, tall: 36, arm: 11 },
  { label: "墨線", kind: "ink", note: "書法筆觸", pick: true, head: 14, body: 22, tall: 44, arm: 5, hair: true },
  { label: "紙雕", kind: "paper", note: "層紙剪影", pick: true, head: 13, body: 26, tall: 40, arm: 6, cape: true },
  { label: "Q版", kind: "chibi", note: "大頭短身", pick: true, head: 24, body: 18, tall: 16, arm: 6 },
  { label: "哥德", kind: "gothic", note: "尖帽長披風", pick: true, head: 11, body: 16, tall: 52, arm: 4, cape: true, hat: true },
  { label: "機甲", kind: "mech", note: "方塊裝甲", pick: true, head: 12, body: 34, tall: 36, arm: 8, armor: true },
  { label: "水彩", kind: "wash", note: "暈開色塊", pick: true, head: 16, body: 30, tall: 34, arm: 7 },
  { label: "線稿", kind: "line", note: "只留輪廓", pick: true, head: 13, body: 18, tall: 46, arm: 4, hair: true },
  { label: "像素", kind: "pixel", note: "方格", pick: true, head: 14, body: 24, tall: 32, arm: 6 },
  { label: "健身", kind: "plain", note: "正面屈臂，強壯", pose: "flex", head: 12, body: 28, tall: 36, arm: 7 },
  { label: "守勢", kind: "plain", note: "雙手護前", pose: "guard", head: 12, body: 24, tall: 38, arm: 6 },
  { label: "扎馬", kind: "plain", note: "馬步站穩", pose: "root", head: 12, body: 26, tall: 34, arm: 7 },
  { label: "卡通", kind: "toon", note: "笑臉、裂開、碎掉", toon: "plain", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "卡通帽", kind: "toon", note: "戴帽", toon: "cap", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "卡通貓", kind: "toon", note: "貓耳", toon: "cat", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "術士學生", kind: "toon", note: "方帽、齊瀏海、學院袍", group: "series", match: "術士|學院|學生", toon: "plain", shirt: "#3c4cb5", costume: "student", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "靈探", kind: "toon", note: "寬帽、暗色風衣、領帶", group: "series", match: "靈探|偵探|黑貓", toon: "plain", shirt: "#2c3138", costume: "detective", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "執法隊", kind: "toon", note: "大蓋帽、腰帶、手套", group: "series", match: "執法|特殊部隊", toon: "plain", shirt: "#1f5fbf", costume: "police", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "邊防軍", kind: "toon", note: "斗篷、風帽、長靴", group: "series", match: "邊防|小隊長", toon: "hood", shirt: "#6a7a32", costume: "border", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "貴族", kind: "toon", note: "小冠、披風、金邊", group: "stratum", match: "貴族", toon: "plain", skin: "#f6debf", shirt: "#d4c4a8", costume: "noble", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "富人", kind: "toon", note: "高禮帽、金鍊、馬甲", group: "stratum", match: "富人", toon: "plain", shirt: "#a33b52", costume: "rich", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "菁英", kind: "toon", note: "儒巾、髮髻、眼鏡、翻開的書", group: "stratum", match: "菁英|精英", toon: "plain", shirt: "#2d6d78", costume: "elite", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "香戶", kind: "toon", note: "頭巾、圍裙、香囊", group: "stratum", match: "香戶|香料", toon: "plain", shirt: "#d0893a", costume: "spice", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "平民", kind: "toon", note: "齊耳短髮、腰帶", group: "stratum", match: "平民", toon: "plain", shirt: "#7e93ab", costume: "common", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "山民", kind: "toon", note: "毛邊風帽、皮綁帶", group: "stratum", match: "山民|山", toon: "hood", skin: "#e8b98a", shirt: "#8d5a34", costume: "hill", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "軍戶", kind: "toon", note: "船形帽、斜背帶", group: "stratum", match: "軍戶|軍隊", toon: "plain", shirt: "#3f6a43", costume: "army", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "法戶", kind: "toon", note: "方帽、白領、黑長袍", group: "stratum", match: "法戶", toon: "plain", shirt: "#2a2a32", costume: "law", head: 16, body: 28, tall: 40, arm: 8 },
  { label: "貧民", kind: "toon", note: "亂髮、補丁、破邊", group: "stratum", match: "貧民|貧", toon: "plain", skin: "#e0b48a", shirt: "#8a8176", costume: "poor", head: 16, body: 28, tall: 40, arm: 8 },
];

export const FIGURE_MAX = HP_FIGURES.length - 1;

const KEPT_LABELS = new Set(["圓臉", "像素", "卡通", "卡通帽", "卡通貓"]);

export function figureKept(index: number) {
  return KEPT_LABELS.has(HP_FIGURES[index]?.label ?? "");
}

export const DOLL_IDLES = [
  { id: "breath", label: "呼吸", note: "胸口輕輕起伏，一直重複。" },
  { id: "blink", label: "眨眼", note: "每隔一下眨一次眼。" },
  { id: "sway", label: "輕晃", note: "站着慢慢左右晃。" },
  { id: "nod", label: "點頭", note: "頭會點一下，然後再來。" },
  { id: "look", label: "張望", note: "頭轉去看左右兩邊。" },
  { id: "shift", label: "換腳", note: "重心在兩隻腳之間換。" },
  { id: "read", label: "翻書", note: "菁英手裡的書會翻頁。其他人不受影響。" },
  { id: "wave", label: "揮手", note: "一隻手抬起來揮。" },
  { id: "shrug", label: "聳肩", note: "兩邊肩膀抬一下。" },
  { id: "shiver", label: "發抖", note: "整個人輕輕抖。" },
  { id: "stamp", label: "跺腳", note: "腳跟一下一下點地。" },
  { id: "stretch", label: "伸懶腰", note: "身子拉長再縮回來。" },
  { id: "yawn", label: "打哈欠", note: "頭往後仰一下。" },
] as const;

export const KNEEL_IDLES = [
  { id: "kneel-breath", label: "喘息", note: "跪着時胸口一起一伏。" },
  { id: "kneel-nod", label: "低頭", note: "頭垂下去，再抬起來。" },
  { id: "kneel-sway", label: "晃身", note: "跪着左右慢慢晃。" },
  { id: "kneel-arm", label: "手前", note: "一隻手伸向前，再換另一隻。" },
  { id: "kneel-shift", label: "換膝", note: "重心在兩邊膝蓋之間換。" },
] as const;

export const DOWN_IDLES = [
  { id: "down-breath", label: "起伏", note: "趴着時背一起一伏。" },
  { id: "down-head", label: "側頭", note: "頭往側邊轉一下。" },
  { id: "down-crawl", label: "爬手", note: "一隻手往前爬，再收回。" },
  { id: "down-kick", label: "蹬腳", note: "雙腳小幅度往後蹬。" },
  { id: "down-twitch", label: "抽動", note: "整個人短短抖一下。" },
] as const;

export const DOLL_DANCES = [
  { id: "dance-clap", label: "拍手", note: "雙手在身前拍兩下。" },
  { id: "dance-kick", label: "踢腿", note: "左腳踢一下，再換右腳。" },
  { id: "dance-ripple", label: "波浪", note: "動作從胸口傳到腰，再傳到手。" },
  { id: "dance-robot", label: "機械", note: "一格一格停住：舉手、單手、蹲一下。" },
  { id: "dance-spin", label: "轉圈", note: "重心左右換，雙手掃過去。" },
  { id: "dance-twist", label: "扭腰", note: "腰和胸口反着轉。" },
  { id: "dance-hop", label: "蹦跳", note: "原地跳兩下，雙手跟着抬。" },
  { id: "dance-shimmy", label: "搖肩", note: "左右肩很快輪流抬。" },
  { id: "dance-bow", label: "鞠躬", note: "向前彎一下再站直。" },
  { id: "dance-punch", label: "出拳", note: "一手先收着，再往前打出去，然後換另一手。" },
  { id: "dance-near", label: "手前擺", note: "兩隻手小幅一前一後。略大是向前，略小是向後。" },
  { id: "dance-far", label: "腳前擺", note: "兩隻腳小幅一前一後。略大是踏前，略小是收後。" },
  { id: "dance-rock", label: "順步", note: "同一邊的手和腳一起向前，再換另一邊。" },
  { id: "dance-lunge", label: "對步", note: "右手和左腳向前，再換成左手和右腳。" },
  { id: "dance-recline", label: "開合", note: "雙手向前時雙腳向後，然後反過來。" },
] as const;

export function normalizeDollIdles(raw: string) {
  const known = new Set<string>([...DOLL_IDLES, ...KNEEL_IDLES, ...DOWN_IDLES].map((item) => item.id));
  if (!raw.trim()) return ["breath", "blink", "sway"];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ["breath", "blink", "sway"];
    return parsed.map((item) => String(item)).filter((item) => known.has(item));
  } catch {
    return ["breath", "blink", "sway"];
  }
}

export function normalizeOpenDances(raw: unknown) {
  const known = new Set<string>(DOLL_DANCES.map((item) => item.id));
  if (!Array.isArray(raw)) return DOLL_DANCES.map((item) => item.id);
  const ids = raw.map((item) => String(item)).filter((item) => known.has(item));
  const older = ["dance-clap", "dance-kick", "dance-ripple", "dance-robot", "dance-spin", "dance-twist", "dance-hop", "dance-shimmy", "dance-bow", "dance-punch"];
  if (older.every((id) => ids.includes(id))) {
    for (const item of DOLL_DANCES) if (!ids.includes(item.id)) ids.push(item.id);
  }
  return ids;
}

export function normalizeCutMotions(raw: unknown) {
  const known = new Set<string>([...DOLL_IDLES, ...KNEEL_IDLES, ...DOWN_IDLES, ...DOLL_DANCES].map((item) => item.id));
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((item) => String(item)))].filter((id) => known.has(id));
}

export function motionLabel(id: string) {
  return [...DOLL_IDLES, ...KNEEL_IDLES, ...DOWN_IDLES, ...DOLL_DANCES].find((item) => item.id === id)?.label ?? id;
}

export function cleanDollDance(value: unknown) {
  const id = String(value ?? "");
  return DOLL_DANCES.some((item) => item.id === id) ? id : "";
}

export function cleanDollLook(value: unknown) {
  const id = String(value ?? "").trim();
  if (/^(hair|hat):[^:]{1,24}$/.test(id)) return id;
  const lower = id.toLowerCase();
  if (/^a[0-7][0-9a-f]{6}(?:t[1-3][0-9a-f]{6})?$/.test(lower)) return lower;
  if (/^[0-7][0-5][0-5][0-3][0-3][0-3]$/.test(lower)) return lower;
  return "";
}

export function figureListed(index: number) {
  const group = HP_FIGURES[index]?.group;
  return group === "series" || group === "stratum";
}

export function figureForGroup(group: "series" | "stratum", text: string) {
  return HP_FIGURES.findIndex((fig) => fig.group === group && !!fig.match && new RegExp(fig.match).test(text));
}

export function figureForSeries(affiliation: string, occupation: string) {
  const index = figureForGroup("series", `${affiliation} ${occupation}`);
  if (index >= 0) return index;
  const common = HP_FIGURES.findIndex((fig) => fig.label === "平民");
  return common >= 0 ? common : 0;
}

export function defaultHpOpen(): number[] {
  const listed = HP_FIGURES.map((_, index) => index).filter(figureListed);
  return listed.length > 0 ? listed : [0];
}

export function poseIndexes() {
  return HP_FIGURES.map((fig, index) => (fig.pose ? index : -1)).filter((index) => index >= 0);
}

export function normalizeHpOpen(raw: unknown): number[] {
  if (!Array.isArray(raw)) return defaultHpOpen();
  const next = [
    ...new Set(raw.map((item) => Math.round(Number(item))).filter((item) => item >= 0 && item <= FIGURE_MAX)),
  ];
  return next.length > 0 ? next : [0];
}
