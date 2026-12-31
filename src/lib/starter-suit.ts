/** 新角色 N 套裝：V3 目錄十階層 N 套裝（同預覽 502 件一致）。 */
export const STARTER_ORIGINS = ["貴族", "富人", "菁英", "官戶", "香戶", "平民", "山民", "軍戶", "法戶", "貧民"] as const;

export function starterOriginLabel(origin: string): string {
  return origin === "富人" ? "富戶" : origin;
}

export function starterOriginOf(origin: string): string {
  const text = String(origin ?? "");
  for (const name of STARTER_ORIGINS) if (text.includes(name)) return name;
  if (/皇族|王公|公爵|伯爵|侯爵/.test(text)) return "貴族";
  if (/富戶|有錢/.test(text)) return "富人";
  if (/精英|研究/.test(text)) return "菁英";
  if (/官員|公務|政府/.test(text)) return "官戶";
  if (/商戶|商人|商家|商賈/.test(text)) return "香戶";
  if (/山區|大山|山村/.test(text)) return "山民";
  if (/軍隊|軍人|邊防/.test(text)) return "軍戶";
  if (/律法|法庭|法官|執法/.test(text)) return "法戶";
  if (/貧窮|貧困|乞丐/.test(text)) return "貧民";
  return "平民";
}

const V3_N_SUIT_INDEX: Record<string, number> = {
  貴族: 0, 菁英: 3, 官戶: 6, 富人: 9, 軍戶: 12,
  法戶: 15, 平民: 18, 香戶: 21, 山民: 24, 貧民: 27,
};

export function starterSuitId(origin: string, gender: string): string {
  const female = /女|female/i.test(String(gender ?? ""));
  const index = V3_N_SUIT_INDEX[starterOriginOf(origin)] ?? 18;
  return `v3-suit${female ? "F" : "M"}-${index}`;
}

export function starterSuitName(origin: string): string {
  return `${starterOriginLabel(starterOriginOf(origin))} N 套裝`;
}
