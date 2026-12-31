export const SPREADSHEET_ID = "1mu0IxGB66eFS2D2Bnicp0tVKFSFlnKAEnkwSYZDWd6g";

export const SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`;

/** Dead deployment (Google 404). Do not use as a default. */
export const APPS_SCRIPT_WEBHOOK = "";

export const DEAD_WEBHOOKS = [
  "AKfycbxxtmVH-ltFbVkcIVkhKNXNDQcLOYtsBxzJetCgIpl4M7eTRNuGTdSiFTrFNa1BMJZTlA",
];

export const ENEMY_SPREADSHEET_ID = "1GmTtZQyejoQUt6bG46qH9KoZRe_bRlnvGnSTTZJyBZ8";

export const ENEMY_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${ENEMY_SPREADSHEET_ID}/edit`;

export const FLOW_SPREADSHEET_ID = "1qSHsNLkkbgRsCLgNelQCJffXus1huqeGEcoOyxsd6fk";

export const FLOW_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${FLOW_SPREADSHEET_ID}/edit`;

export const META_SHEET_RE = /技能表|裝備表|工作表|副本|新角色卡|template|冒險|其他人物/i;

export const ENEMY_SKIP_RE = /技能表|裝備表|副本|template|目錄|清單|index|catalog/i;

export const ADVENTURE_SHEET = "裝備表";
export const ADVENTURE_CELL = "Z1";
export const ADVENTURE_PREFIX = "冒險:";

export const ENEMY_SHEET = "裝備表";
export const ENEMY_CELL = "Z2";
export const ENEMY_PREFIX = "敵人:";

export const PING_SHEET = "裝備表";
export const PING_CELL = "AB1";
export const PING_PREFIX = "VELENKA-PING:";

export const HOOK_SHEET = "裝備表";
export const HOOK_CELL = "AB2";
export const HOOK_PREFIX = "VELENKA-HOOK:";

export const PLAY_SYNC_MS = 1_000;

export function isLiveWebhook(url: string): boolean {
  const v = url.trim().replace(/\/$/, "");
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(v)) {
    return false;
  }
  return !DEAD_WEBHOOKS.some((id) => v.includes(id));
}

export const CELLS = {
  hpMax: "Q6",
  hpCurrent: "U6",
  energyMax: "Q8",
  energyCurrent: "U8",
  stressMax: "Q10",
  stressCurrent: "U10",
  armor: "Q12",
  jump: "U12",
  leadMax: "Q13",
  leadCurrent: "U13",
  knowMax: "KNOW_MAX",
  knowCurrent: "KNOW_CUR",
} as const;

export type StatField = "hp" | "energy" | "stress" | "leadership" | "knowledge";

export const STAT_CELLS: Record<StatField, { current: string; max: string }> = {
  hp: { current: CELLS.hpCurrent, max: CELLS.hpMax },
  energy: { current: CELLS.energyCurrent, max: CELLS.energyMax },
  stress: { current: CELLS.stressCurrent, max: CELLS.stressMax },
  leadership: { current: CELLS.leadCurrent, max: CELLS.leadMax },
  knowledge: { current: CELLS.knowCurrent, max: CELLS.knowMax },
};

export type Resource = {
  current: number;
  max: number;
  label: string;
};

export type AttributeBlock = {
  name: string;
  value: number;
  skillName: string;
  skillValue: number;
  specialties: string[];
};

export type Weapon = {
  temporary?: boolean;
  name: string;
  range: string;
  damage: string;
  maxDamage: string;
  req: string;
  law: string;
};

export type Armor = {
  temporary?: boolean;
  name: string;
  armor: string;
  req: string;
  law: string;
  slot?: "body" | "shield";
};

export type Spell = {
  name: string;
  desc: string;
  quick: boolean;
  quickEffect: string;
  expert: boolean;
  expertEffect: string;
};

export const TRAIT_TONES = ["背景", "正", "半", "負"] as const;
export type TraitTone = (typeof TRAIT_TONES)[number] | "";

export type ClassTrait = {
  name: string;
  desc: string;
  tone: TraitTone;
};

export type Relationship = {
  name: string;
  relation: string;
  level: string;
  desc: string;
  effect: string;
};

export type Subordinate = {
  name: string;
  desc: string;
};

export type DowntimeNote = {
  id: string;
  title: string;
  detail: string;
  at: number;
};

export type AbilityRank = {
  quick: boolean;
  expert: boolean;
  value: number;
};

export type CharacterLook = {
  build: "" | "瘦" | "壯";
  face: string;
  expression: string;
  clothes: string;
  hair: string;
  hat: string;
  pose: string;
  shoes: string;
  accessory: string;
  coat: string;
  motion: string;
  scene: string;
  fx: string;
  place: number;
  zoom: number;
  zoomX: number;
  zoomY: number;
  bodyScale: number;
  bodyY: number;
  edge: boolean | "white";
  inkIndex: number;
  fontIndex: number;
  rev: number;
  unlocked: string[];
  blocked: string[];
  clothesUnlocked: string[];
  hairUnlocked: string[];
  facesUnlocked: string[];
  rendered: string;
};

export type Downtime = {
  intel: DowntimeNote[];
  clues: DowntimeNote[];
  cash: number;
  cashInitialized?: boolean;
  blackMarketKnown: boolean;
  blackMarketAccess: boolean;
  secondaryElement: string;
  wounds: string[];
  crafted: string[];
  stories: DowntimeNote[];
  journals: Record<string, string>;
  missionBits: Record<string, { relation: string; intel: string; clue: string; item: string }>;
  titleUnlocked: string[];
  titleWorn: string[];
  skillBank: Record<string, number>;
  attrBank: Record<string, number>;
  bondBank: Record<string, number>;
  abilityRanks: Record<string, AbilityRank>;
  rumor: number;
  rumorKnown: boolean;
  storyUnlocked: boolean;
  growthPoints?: number;
  gachaDraws?: number;
  /** 舊自選 token，讀取時每 1 個折 $100 優惠券。 */
  choiceTokens?: number;
  couponBalance?: number;
  look: CharacterLook;
};

export type SessionLog = {
  id: string;
  at: number;
  enemies: string;
  story: string;
  loot: string;
};

export type StressBreakKind =
  | "hp"
  | "energy"
  | "drop-weapon"
  | "drop-item"
  | "blur"
  | "patience"
  | "shake"
  | "snap"
  | "scold"
  | "flee"
  | "mind"
  | "weak"
  | "restore"
  | "burst";

export type StressDrop = {
  id: string;
  kind: "weapon" | "item";
  name: string;
  weapon?: Weapon;
  note: string;
};

export type StressBreak = {
  id: string;
  kind: StressBreakKind;
  at: number;
  title: string;
  detail: string;
  session: boolean;
  targetName?: string;
};

export type StressBreakState = {
  log: StressBreak[];
  drops: StressDrop[];
  blur: number;
  patience: number;
  shake: number;
  mind: number;
  flee: number;
  weak: number;
  burst: number;
};

export type BodyPartId = "head" | "torso" | "lhand" | "rhand" | "lfoot" | "rfoot";

export type BodyParts = Record<BodyPartId, number>;

/** Morale 四軸：守法／自由／善良／邪惡。 */
export type MoraleAxes = { lawful: number; free: number; good: number; evil: number };

export type Character = {
  tabId: string;
  title: string;
  name: string;
  tags: string[];
  age: string;
  gender: string;
  physique: string;
  height: string;
  occupation: string;
  traits: string[];
  affiliation: string;
  origin: string;
  alignment: string;
  legality: string;
  wealth: string;
  bio: string;
  followers: string;
  specialties: { label: string; value: string }[];
  weakness: { name: string; effect: string } | null;
  /** Extra weaknesses after the first. Each one is −3, same as weakness. */
  weakList?: string[];
  hp: Resource;
  energy: Resource;
  stress: Resource;
  leadership: Resource;
  knowledge: Resource;
  /** Morale 士氣。唔喺 Sheet 入面，預設 0，clamp 0..99，冇 max；舊卡缺省當 0。 */
  morale?: number;
  /** Morale 四軸（守法／自由／善良／邪惡）：各預設 0，clamp 0..99，冇 max；舊卡缺省當全 0。 */
  moraleAxes?: MoraleAxes;
  /** GM 手動標記 5 格（隊伍頁背包下面 checkbox），逐角色存，預設全空。 */
  gmChecks?: boolean[];
  /** 買過／擁有過嘅裝備永久解鎖 key，之後裝備唔再問付費免費。 */
  gearUnlocked?: string[];
  /** 特殊能量。電系第一格是電池，生命系第一格是生命能量。 */
  pools?: [Resource, Resource];
  armor: number;
  /** 移動力。沒填就是 0。 */
  move?: number;
  jump: number;
  initiative: number;
  attributes: AttributeBlock[];
  weapons: Weapon[];
  armors: Armor[];
  gear?: import("./gear.ts").GearLoadout;
  elementProficiency: number;
  elementIcon: string;
  elementName: string;
  personality: string[];
  cantrips: { name: string; desc: string }[];
  spells: Spell[];
  items: string[];
  classTraits: ClassTrait[];
  subordinates: Subordinate[];
  relationships: Relationship[];
  quickActions: string[];
  reactions: string[];
  socialActions: string[];
  sessionLogs: SessionLog[];
  downtime?: Downtime;
  stressBreaks?: StressBreakState;
  stressTemp?: number;
  /** Sheet max, before temporary stress or break penalties. */
  nativeStressMax?: number;
  /** Sheet energy max, before break bonuses. */
  nativeEnergyMax?: number;
  /** 2 = 舊公式（最大生命 4+靈巧）。3 = 新 HP（6+基本體術）。缺省表示尚未鎖定。 */
  vitalsFormula?: number;
  /** 1 = 已完成市民檔案更新。沒有這欄只表示舊卡尚未更新，不阻止打開角色卡。 */
  coreRebuild?: number;
  coreRebuildAt?: number;
  /** 防止同一張卡被重複遷移。沒有這欄代表尚未遷移。 */
  hpMigration?: import("./hp-rules.ts").HpMigrationRecord;
  /** 新 HP 總生命歸零。只代表瀕死標記，不含瀕死檢定。 */
  downed?: boolean;
  parts?: BodyParts;
  partMarks?: Partial<Record<BodyPartId, "ok" | "hurt" | "crippled">>;
  citizenId?: string;
  /** 這張卡自己選的血量人型，0–9。沒有就用後台預設。 */
  hpFigure?: number;
  /** 人仔表情 0–9。沒有或 null 就按傷勢自動。 */
  figureFace?: number | null;
  /** 人仔對白，最多 3 句，每句最多 10 字。 */
  dollTalk?: string[];
  /** 這張卡正在跳的舞蹈。空的就是不跳。 */
  dollDance?: string;
  /** 人仔髮型或帽子，對應已解鎖的更衣室物品。hair:名字 或 hat:名字。 */
  dollLook?: string;
  nameBlood?: boolean;
  portrait: string | null;
  zoomPortrait?: string | null;
  bodyPortrait?: string | null;
  wornBody?: string | null;
  wornZoom?: string | null;
  motionPortrait?: string | null;
  sheetPulledAt?: number;
  playUpdatedAt?: number;
  packRevision?: number;
};

export type RosterEntry = {
  id: string;
  name: string;
  tags: string[];
  occupation: string;
  affiliation: string;
  portrait: string | null;
  cash?: number;
  citizenId?: string;
  titles?: string[];
  hp?: Resource;
  energy?: Resource;
  stress?: Resource;
  morale?: number;
  items?: string[];
  weapons?: Weapon[];
  armors?: Armor[];
  /** 1 = 已完成市民檔案更新。缺省表示舊卡尚未更新。 */
  coreRebuild?: number;
};

export type EnemySkill = { name: string; value: number };

export type EnemyWeapon = { name: string; damage: string; range: string };

export type EnemyAbility = { name: string; desc: string };

export type EnemyFact = { label: string; value: string };

export type Enemy = {
  id: string;
  name: string;
  tags: string[];
  portrait: string | null;
  hp: Resource;
  energy: Resource | null;
  armor: number;
  occupation: string;
  affiliation: string;
  bio: string;
  traits: string[];
  skills: EnemySkill[];
  weapons: EnemyWeapon[];
  abilities: EnemyAbility[];
  facts: EnemyFact[];
  melee: string;
  ranged: string;
  dodge: string;
  weakness: string;
  special: string;
  fields: EnemyFact[];
};
