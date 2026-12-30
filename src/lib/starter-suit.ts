/** 新角色 N 套裝：按階層（起源）＋性別，一套入賬號共享解鎖。 */
export const STARTER_ORIGINS = ["貴族", "富人", "菁英", "香戶", "平民", "山民", "軍戶", "法戶", "貧民"] as const;

export function starterOriginOf(origin: string): string {
  const text = String(origin ?? "");
  for (const name of STARTER_ORIGINS) if (text.includes(name)) return name;
  if (/皇族|王公|公爵|伯爵|侯爵/.test(text)) return "貴族";
  if (/富戶|有錢/.test(text)) return "富人";
  if (/精英|研究/.test(text)) return "菁英";
  if (/商戶|商人|商家|商賈/.test(text)) return "香戶";
  if (/山區|大山|山村/.test(text)) return "山民";
  if (/軍隊|軍人|邊防/.test(text)) return "軍戶";
  if (/律法|法庭|法官|執法/.test(text)) return "法戶";
  if (/貧窮|貧困|乞丐/.test(text)) return "貧民";
  return "平民";
}

export function starterSuitId(origin: string, gender: string): string {
  const female = /女|female/i.test(String(gender ?? ""));
  return `starter-n-${starterOriginOf(origin)}-${female ? "f" : "m"}`;
}

export function starterSuitName(origin: string): string {
  return `${starterOriginOf(origin)} N 套裝`;
}
