export const DEFAULT_SCENE = "/scenes/day-street.jpg";

/** 舊預設背景（seed /scenes/*）唔入 picker；地區圖 /scenes/districts/* 係 GM 圖庫，照顯示。 */
export function isPresetSceneSrc(src?: string | null) {
  const value = String(src ?? "").trim();
  return value.startsWith("/scenes/") && !value.startsWith("/scenes/districts/");
}

export function sceneSrc(scene?: string | null) {
  const value = String(scene ?? "").trim();
  if (!value || value === "/scenes/street.jpg" || value === DEFAULT_SCENE) return "";
  return value;
}

/** 玩家背景：預設冇背景，只有系列一個地點；去過（GM 強制／跟場景）先解鎖。 */
export const DEFAULT_BACKGROUNDS = [
  { id: "default-black-cat", label: "黑貓偵探社", src: "/scenes/districts/old/02-stone-shop-street.webp", test: /靈探|偵探|黑貓/ },
  { id: "default-zhenglv", label: "正律區", src: "/scenes/districts/main/06-zhenglv-court-street.webp", test: /執法|快速應變|特殊部隊/ },
  { id: "default-border", label: "城郊哨站", src: "/scenes/districts/suburb/06-border-outpost.webp", test: /邊防|小隊/ },
  { id: "default-academy", label: "學院", src: "/scenes/districts/academy/01-academy-gate.webp", test: /學生|學院|術士/ },
  { id: "default-guizu", label: "貴族區莊園", src: "/scenes/districts/main/02-guizu-manor-garden.webp", test: /貴族/ },
] as const;

/** 系列據點唔係角色卡背景：唔入 picker、唔入解鎖清單，只係預設所在位置。 */
export const SERIES_BASE_SRCS = new Set(DEFAULT_BACKGROUNDS.map((row) => row.src));
export function isSeriesBaseSrc(src?: string | null) {
  return SERIES_BASE_SRCS.has(String(src ?? "").trim() as never);
}

export function defaultBackgroundFor(character: {
  occupation?: string | null;
  affiliation?: string | null;
  origin?: string | null;
  tags?: readonly string[] | null;
}) {
  for (const text of [character.affiliation ?? "", character.occupation ?? "", (character.tags ?? []).join(" ")]) {
    const hit = DEFAULT_BACKGROUNDS.find((row) => row.test.test(text));
    if (hit) return hit;
  }
  return /貴族/.test(character.origin ?? "")
    ? DEFAULT_BACKGROUNDS.find((row) => row.id === "default-guizu") ?? null
    : null;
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

/** 地區圖庫：主城區／城郊／學院／舊城區各 10 張。入 picker 俾 GM 揀，圖格預設仍然全空。 */
export const DISTRICT_SCENES = [
  { id: "main-01-central-starlight-plaza", label: "中央區・星光塔廣場", src: "/scenes/districts/main/01-central-starlight-plaza.webp", folderId: "main-central" },
  { id: "main-02-guizu-manor-garden", label: "貴族區・莊園花園", src: "/scenes/districts/main/02-guizu-manor-garden.webp", folderId: "main-guizu" },
  { id: "main-03-xinghua-theatre-night", label: "星華區・大劇院夜", src: "/scenes/districts/main/03-xinghua-theatre-night.webp", folderId: "main-xinghua" },
  { id: "main-04-xiqiao-station-bridge", label: "西橋區・總站大橋", src: "/scenes/districts/main/04-xiqiao-station-bridge.webp", folderId: "main-xiqiao" },
  { id: "main-05-wenyuan-library", label: "文苑區・中央圖書館", src: "/scenes/districts/main/05-wenyuan-library.webp", folderId: "main-wenyuan" },
  { id: "main-06-zhenglv-court-street", label: "正律區・法院檔案街", src: "/scenes/districts/main/06-zhenglv-court-street.webp", folderId: "main-zhenglv" },
  { id: "main-07-nancheng-market", label: "南城區・市場", src: "/scenes/districts/main/07-nancheng-market.webp", folderId: "main-nancheng" },
  { id: "main-08-baiting-riverside-homes", label: "白庭區・河景住宅", src: "/scenes/districts/main/08-baiting-riverside-homes.webp", folderId: "main-baiting" },
  { id: "main-09-jinwu-glass-towers", label: "金梧區・玻璃塔梧桐大道", src: "/scenes/districts/main/09-jinwu-glass-towers.webp", folderId: "main-jinwu" },
  { id: "main-10-central-tram-night", label: "中央區・夜景電車街", src: "/scenes/districts/main/10-central-tram-night.webp", folderId: "main-central" },
  { id: "suburb-01-suburb-road", label: "城郊公路", src: "/scenes/districts/suburb/01-suburb-road.webp", folderId: "suburb" },
  { id: "suburb-02-farm-village", label: "農田村莊", src: "/scenes/districts/suburb/02-farm-village.webp", folderId: "suburb" },
  { id: "suburb-03-forest-path", label: "山林小徑", src: "/scenes/districts/suburb/03-forest-path.webp", folderId: "suburb" },
  { id: "suburb-04-ruined-factory", label: "廢墟工廠", src: "/scenes/districts/suburb/04-ruined-factory.webp", folderId: "suburb" },
  { id: "suburb-05-river-valley-bridge", label: "河谷橋", src: "/scenes/districts/suburb/05-river-valley-bridge.webp", folderId: "suburb" },
  { id: "suburb-06-border-outpost", label: "邊防哨站遠景", src: "/scenes/districts/suburb/06-border-outpost.webp", folderId: "suburb" },
  { id: "suburb-07-lakeside-cabin", label: "湖邊小屋", src: "/scenes/districts/suburb/07-lakeside-cabin.webp", folderId: "suburb" },
  { id: "suburb-08-mine-entrance", label: "礦山入口", src: "/scenes/districts/suburb/08-mine-entrance.webp", folderId: "suburb" },
  { id: "suburb-09-grassland-windmill", label: "草原風車", src: "/scenes/districts/suburb/09-grassland-windmill.webp", folderId: "suburb" },
  { id: "suburb-10-suburb-stars-night", label: "夜晚郊外星空", src: "/scenes/districts/suburb/10-suburb-stars-night.webp", folderId: "suburb" },
  { id: "academy-01-academy-gate", label: "學院大門", src: "/scenes/districts/academy/01-academy-gate.webp", folderId: "academy" },
  { id: "academy-02-main-hall-plaza", label: "主樓廣場", src: "/scenes/districts/academy/02-main-hall-plaza.webp", folderId: "academy" },
  { id: "academy-03-classroom", label: "教室", src: "/scenes/districts/academy/03-classroom.webp", folderId: "academy" },
  { id: "academy-04-library-tower", label: "圖書塔", src: "/scenes/districts/academy/04-library-tower.webp", folderId: "academy" },
  { id: "academy-05-training-ground", label: "訓練場", src: "/scenes/districts/academy/05-training-ground.webp", folderId: "academy" },
  { id: "academy-06-dorm-corridor", label: "宿舍走廊", src: "/scenes/districts/academy/06-dorm-corridor.webp", folderId: "academy" },
  { id: "academy-07-greenhouse", label: "溫室花園", src: "/scenes/districts/academy/07-greenhouse.webp", folderId: "academy" },
  { id: "academy-08-canteen", label: "食堂", src: "/scenes/districts/academy/08-canteen.webp", folderId: "academy" },
  { id: "academy-09-academy-night", label: "夜晚學院燈", src: "/scenes/districts/academy/09-academy-night.webp", folderId: "academy" },
  { id: "academy-10-clocktower-roof", label: "鐘塔天台", src: "/scenes/districts/academy/10-clocktower-roof.webp", folderId: "academy" },
  { id: "old-01-vacant-house", label: "老住宅區空置屋", src: "/scenes/districts/old/01-vacant-house.webp", folderId: "old-residential" },
  { id: "old-02-stone-shop-street", label: "石板街商店街", src: "/scenes/districts/old/02-stone-shop-street.webp", folderId: "old-shops" },
  { id: "old-03-clocktower-plaza", label: "鐘樓廣場", src: "/scenes/districts/old/03-clocktower-plaza.webp", folderId: "old-clocktower" },
  { id: "old-04-chapel", label: "小教堂", src: "/scenes/districts/old/04-chapel.webp", folderId: "old-temple" },
  { id: "old-05-old-bookshop", label: "舊書店", src: "/scenes/districts/old/05-old-bookshop.webp", folderId: "old-shops" },
  { id: "old-06-incense-teahouse", label: "香戶茶館", src: "/scenes/districts/old/06-incense-teahouse.webp", folderId: "old" },
  { id: "old-07-alley-courtyard", label: "後巷天井", src: "/scenes/districts/old/07-alley-courtyard.webp", folderId: "old-residential" },
  { id: "old-08-old-tram-platform", label: "舊電車站月台", src: "/scenes/districts/old/08-old-tram-platform.webp", folderId: "old" },
  { id: "old-09-riverside-old-bridge", label: "河邊舊橋", src: "/scenes/districts/old/09-riverside-old-bridge.webp", folderId: "old" },
  { id: "old-10-hillside-villas-night", label: "山坡別墅夜", src: "/scenes/districts/old/10-hillside-villas-night.webp", folderId: "old-residential" },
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
