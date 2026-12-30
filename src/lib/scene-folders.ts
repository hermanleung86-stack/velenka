// 場景圖資料夾分類：主城區（九區）／舊城區（地區）／學院／城郊。
// GM 可以喺任何頂層資料夾下面加／改名／刪子資料夾；主城九區係地圖定名，只可改名唔可刪。
// 呢個檔只放共用定義，持久化喺 src/lib/sheet/scene-folders.ts。

export type SceneFolder = {
  id: string;
  /** 頂層資料夾 parentId 係 ""；子資料夾 parentId 係頂層 id（只分一層）。 */
  parentId: string;
  name: string;
  /** true = 只可改名，唔可刪（主城九區＋四個頂層）。 */
  locked: boolean;
  sort: number;
};

export type SceneItem = {
  /** basic:<id>、upload:<slot> 或 wardrobe:<id>（角色卡背景） */
  key: string;
  src: string;
  label: string;
  folderId: string;
  kind: "basic" | "upload" | "card" | "district";
  slot?: number;
};

export const SCENE_TOP_FOLDERS: SceneFolder[] = [
  { id: "main", parentId: "", name: "主城區", locked: true, sort: 0 },
  { id: "old", parentId: "", name: "舊城區", locked: true, sort: 1 },
  { id: "academy", parentId: "", name: "學院", locked: true, sort: 2 },
  { id: "suburb", parentId: "", name: "城郊", locked: true, sort: 3 },
];

/** 主城九區（地圖定名）：只可改名，唔可刪。 */
export const MAIN_DISTRICTS: SceneFolder[] = [
  { id: "main-central", parentId: "main", name: "中央區", locked: true, sort: 0 },
  { id: "main-guizu", parentId: "main", name: "貴族區", locked: true, sort: 1 },
  { id: "main-xinghua", parentId: "main", name: "星華區", locked: true, sort: 2 },
  { id: "main-xiqiao", parentId: "main", name: "西橋區", locked: true, sort: 3 },
  { id: "main-wenyuan", parentId: "main", name: "文苑區", locked: true, sort: 4 },
  { id: "main-zhenglv", parentId: "main", name: "正律區", locked: true, sort: 5 },
  { id: "main-nancheng", parentId: "main", name: "南城區", locked: true, sort: 6 },
  { id: "main-baiting", parentId: "main", name: "白庭區", locked: true, sort: 7 },
  { id: "main-jinwu", parentId: "main", name: "金梧區", locked: true, sort: 8 },
];

/** 舊城區起始地區（首頁提過嘅地方）：GM 可以改名／加／刪。 */
export const OLD_TOWN_STARTERS: SceneFolder[] = [
  { id: "old-residential", parentId: "old", name: "老住宅區", locked: false, sort: 0 },
  { id: "old-shops", parentId: "old", name: "商店街", locked: false, sort: 1 },
  { id: "old-temple", parentId: "old", name: "宗教建築", locked: false, sort: 2 },
  { id: "old-clocktower", parentId: "old", name: "鐘樓一帶", locked: false, sort: 3 },
];

export const SEED_SCENE_FOLDERS: SceneFolder[] = [
  ...SCENE_TOP_FOLDERS,
  ...MAIN_DISTRICTS,
  ...OLD_TOWN_STARTERS,
];

/** 基本場景預設歸邊個資料夾（GM 之後可以搬，搬完以資料庫為準）。 */
export const BASIC_SCENE_FOLDER: Record<string, string> = {
  street: "main-nancheng", // 白天街道 → 南城區（市場日常）
  downtown: "main-xinghua", // 鬧市 → 星華區（娛樂商業）
  restaurant: "main-wenyuan", // 餐廳 → 文苑區
  night: "main-xinghua", // 夜景 → 星華區
  banquet: "main-guizu", // 宴會 → 貴族區
  school: "academy", // 學校 → 學院
  classroom: "academy", // 教室 → 學院
  haunted: "old-residential", // 鬼屋 → 舊城區・老住宅區
  slum: "old", // 貧民區 → 舊城區
  forest: "suburb", // 山林 → 城郊
  ruins: "suburb", // 廢墟 → 城郊
  battlefield: "suburb", // 戰場 → 城郊
};

export function basicSceneKey(id: string) {
  return `basic:${id}`;
}

export function uploadSceneKey(slot: number) {
  return `upload:${slot}`;
}

/** 資料夾完整路徑名，例如「主城區 › 南城區」。 */
export function folderPathName(folders: SceneFolder[], folderId: string): string {
  const folder = folders.find((row) => row.id === folderId);
  if (!folder) return "未分類";
  if (!folder.parentId) return folder.name;
  const parent = folders.find((row) => row.id === folder.parentId);
  return parent ? `${parent.name} › ${folder.name}` : folder.name;
}

export function districtSceneKey(id: string) {
  return `district:${id}`;
}

export function wardrobeSceneKey(id: string) {
  return `wardrobe:${id}`;
}

/**
 * 角色卡背景未指派資料夾時，按名入面嘅關鍵字估一個預設位置；
 * GM 喺後臺更衣室搬過之後以資料庫為準。估唔到就入主城區頂層。
 */
export function cardBackgroundDefaultFolder(name: string): string {
  const text = String(name ?? "");
  if (/學院|學校|教室|課室|圖書館|宿舍/.test(text)) return "academy";
  if (/宴會|貴族|莊園|舞會|宮殿/.test(text)) return "main-guizu";
  if (/鬼|舊屋|老宅|廢屋|靈堂|墳|墓/.test(text)) return "old-residential";
  if (/貧民|後巷|舊城|老街|鐘樓|教堂|神社|寺/.test(text)) return "old";
  if (/山|林|森林|廢墟|戰場|郊外|野外|河邊|海邊|碼頭外/.test(text)) return "suburb";
  if (/餐廳|咖啡|茶室|書店|文苑/.test(text)) return "main-wenyuan";
  if (/夜|酒吧|鬧市|商場|星華/.test(text)) return "main-xinghua";
  if (/法庭|律師|警局|正律/.test(text)) return "main-zhenglv";
  if (/橋|西橋/.test(text)) return "main-xiqiao";
  if (/市場|街道|街市|南城/.test(text)) return "main-nancheng";
  if (/花園|庭院|白庭/.test(text)) return "main-baiting";
  if (/金梧|梧桐/.test(text)) return "main-jinwu";
  if (/中央|市政|廣場/.test(text)) return "main-central";
  return "main";
}
