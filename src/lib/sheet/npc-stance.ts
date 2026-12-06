export type NpcStance = { story: string; social: string; combat: string };

export function npcStance(alignment: string, legality: string): NpcStance[] {
  const rows: NpcStance[] = [];
  if (alignment === "善良") {
    rows.push({
      story: "受過害的人、學生和普通市民較願意把你算成自己人。",
      social: "對這些人做普通社交，對方較肯聽。",
      combat: "他們較不先動手。你先傷人，這份善意會收走。",
    });
  } else if (alignment === "邪惡") {
    rows.push({
      story: "黑市、狠角色和吃人的勢力較肯跟你談。",
      social: "正派的人社交較難，開口就被防。",
      combat: "對方較早把你當敵人，警告較少。",
    });
  }
  if (legality === "守法") {
    rows.push({
      story: "執法隊、學院和官面較給你方便。",
      social: "對官方和守規矩的人，普通社交較容易。",
      combat: "官方人員較傾向先警告，而不是先開火。",
    });
  } else if (legality === "違法" || legality === "不守法") {
    rows.push({
      story: "地下、邊境和不怕髒的人較不拒你。",
      social: "官面社交較難。不守法的人較肯跟你說話。",
      combat: "執法人員較早動武。黑道則較不先對你下手。",
    });
  }
  return rows;
}
