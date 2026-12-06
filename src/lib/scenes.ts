export const DEFAULT_SCENE = "/scenes/day-street.jpg";

export function sceneSrc(scene?: string | null) {
  const value = String(scene ?? "").trim();
  if (!value || value === "/scenes/street.jpg") return DEFAULT_SCENE;
  return value;
}

export const BASIC_SCENES = [
  { id: "street", label: "白天街道", src: DEFAULT_SCENE },
  { id: "school", label: "學校", src: "/scenes/school.jpg" },
  { id: "restaurant", label: "餐廳", src: "/scenes/restaurant.jpg" },
  { id: "battlefield", label: "戰場", src: "/scenes/battlefield.jpg" },
  { id: "ruins", label: "廢墟", src: "/scenes/ruins.jpg" },
  { id: "downtown", label: "鬧市", src: "/scenes/downtown.jpg" },
  { id: "haunted", label: "鬼屋", src: "/scenes/haunted.jpg" },
  { id: "classroom", label: "教室", src: "/scenes/classroom.jpg" },
  { id: "night", label: "夜景", src: "/scenes/night.jpg" },
  { id: "forest", label: "山林", src: "/scenes/forest.jpg" },
  { id: "slum", label: "貧民區", src: "/scenes/slum.jpg" },
  { id: "banquet", label: "宴會", src: "/scenes/banquet.jpg" },
] as const;

/** 階層只看出身，系列只看職業和所屬。開頭各解鎖一張。 */
const STRATA: { test: RegExp; scenes: readonly string[] }[] = [
  { test: /邊防/, scenes: ["ruins", "forest"] },
  { test: /貴族/, scenes: ["banquet"] },
  { test: /菁英|精英/, scenes: ["classroom", "banquet"] },
  { test: /法戶|律師|法官/, scenes: ["downtown"] },
  { test: /平民/, scenes: ["street", "downtown", "restaurant"] },
  { test: /官/, scenes: ["downtown"] },
  { test: /富|商|香戶/, scenes: ["banquet", "restaurant", "downtown"] },
  { test: /執法|警察|警官/, scenes: ["night", "downtown"] },
  { test: /軍/, scenes: ["battlefield"] },
  { test: /山/, scenes: ["forest"] },
  { test: /貧|賤|低下|底層/, scenes: ["slum"] },
  { test: /非人|妖|鬼|獸人|精靈|魔物/, scenes: ["haunted", "ruins"] },
];

const SERIES: { test: RegExp; scenes: readonly string[] }[] = [
  { test: /學生|學院|術士/, scenes: ["school", "classroom"] },
  { test: /靈探|偵探/, scenes: ["night", "downtown", "haunted"] },
  { test: /特殊部隊|執法/, scenes: ["night", "downtown"] },
  { test: /邊防|小隊/, scenes: ["ruins", "forest"] },
];

export function unlockedScenes(character: {
  origin?: string | null;
  occupation?: string | null;
  affiliation?: string | null;
}) {
  const origin = String(character.origin ?? "");
  const seriesText = `${character.occupation ?? ""} ${character.affiliation ?? ""}`;
  const stratum = STRATA.find((row) => row.test.test(origin));
  const stratumId = stratum?.scenes[0] ?? "street";
  const series = SERIES.find((row) => row.test.test(seriesText));
  const seriesId =
    series?.scenes.find((id) => id !== stratumId) ??
    (stratumId === "downtown" ? "night" : "downtown");
  const picked = new Set([stratumId, seriesId]);
  return BASIC_SCENES.filter((item) => picked.has(item.id));
}
