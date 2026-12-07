import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";

export type FlowChoice = { label: string; explain: string };
export type FlowStep = {
  id: string;
  title: string;
  explain: string;
  example: string;
  kind: "text" | "choice";
  choices: FlowChoice[];
};
export type CreationFlow = { intro: string; steps: FlowStep[]; portrait: boolean };

const FLOW_REV = 3;

function choice(label: string, explain: string): FlowChoice {
  return { label, explain };
}

const ATTRS: FlowChoice[] = [
  choice("體術", "力氣、耐力和近身對抗。跑、搬、打、撐，都看這一項。"),
  choice("靈巧", "手法、平衡和精細動作。閃、偷、開鎖、用巧勁。"),
  choice("感知", "眼、耳、鼻和現場細節。先發現不對勁的人。"),
  choice("社交", "說話、讀人和帶動別人。讓人信你、幫你、讓路。"),
  choice("知識", "讀書、道理和專業。知道規則、歷史、機器怎麼運作。"),
  choice("精神", "意志和專注。痛、怕、壓力來的時候還能不能做。"),
];

const SKILLS: FlowChoice[] = [
  choice("近戰格鬥", "用拳頭、刀或近身武器打。"),
  choice("運動/推拉", "跑、跳、搬，或把東西推開。"),
  choice("擒抱/控制", "抓住人，或把人按住不讓動。"),
  choice("防禦/承受", "挨打、擋下、硬撐過去。"),
  choice("閃避/反應", "躲開攻擊和突然發生的事。"),
  choice("潛行/躲藏", "不被發現地走，或藏起來。"),
  choice("巧手/喬裝", "開鎖、扒竊，或裝成另一個人。"),
  choice("射擊/投擲", "遠距離打中目標。"),
  choice("搜查/痕跡", "找線索，看現場留下了什麼。"),
  choice("觀察/聆聽", "注意眼前和耳邊的細節。"),
  choice("閱讀氣氛", "感覺這個房間的人，氣氛不對。"),
  choice("危險/預感", "還沒看到，就覺得要出事。"),
  choice("取悅/信任", "讓人喜歡你，或願意相信你。"),
  choice("騙術/表演", "說謊、演戲、把假的說成真的。"),
  choice("引導/交涉", "談條件，把對話帶去你要的方向。"),
  choice("打動/領導", "鼓舞別人，或讓人跟著你。"),
  choice("分析/道理", "把事情拆開，講得通。"),
  choice("法律/科技", "法條、程序、機器和城裡的規矩。"),
  choice("勢力/傳聞", "誰掌權，街上正在傳什麼。"),
  choice("神秘/另類", "怪事、儀式，和不寫在教科書上的知識。"),
  choice("專注/抵抗", "扛住恐懼、疼痛或精神上的壓迫。"),
  choice("殘酷/脅逼", "用狠的手段嚇人或逼人。"),
  choice("直覺/回憶", "忽然想起，或憑感覺知道。"),
  choice("安撫/激勵", "讓人冷靜，或把人撐起來。"),
];

function step(
  id: string,
  title: string,
  explain: string,
  example: string,
  kind: "text" | "choice",
  choices: FlowChoice[] = [],
): FlowStep {
  return { id, title, explain, example, kind, choices };
}

export function defaultCreationFlow(): CreationFlow {
  return {
    intro: "一題一題填。要選的，請選擇一個。要填的，照題目輸入。",
    portrait: true,
    steps: [
      step("name", "名字", "名字必填。姓氏和花名可以空。角色卡會寫成姓加名字，有花名就加在後面。", "請輸入名字", "text"),
      step("sheet", "檔案編號", "角色卡的編號。用英文小寫，不要空格。沒寫 -01 的話，建立時會自動加上。", "請輸入檔案編號", "text"),
      step(
        "gender",
        "性別",
        "寫在角色卡上的性別。只影響資料，不影響能力。",
        "請選擇一個",
        "choice",
        [
          choice("男", "角色卡寫「男」。"),
          choice("女", "角色卡寫「女」。"),
        ],
      ),
      step(
        "origin",
        "階層",
        "出身決定公民號碼的樣子，也影響學生的年齡和資產。選最接近的一個。",
        "請選擇一個",
        "choice",
        [
          choice("貴族", "城裡的舊家族。公民號碼用世代。學生年齡會當 16 歲。"),
          choice("富人", "有錢，但不是貴族。學生年齡 18，資產比一般學生好。"),
          choice("菁英", "靠研究或才能上來的人。公民號碼用研究成果。"),
          choice("香戶", "做香料和買賣的商家。"),
          choice("平民", "普通市民，沒有特別的家世。"),
          choice("山民", "城外山裡的人。和城裡的規矩比較遠。"),
          choice("軍戶", "軍人家庭，或自己就是軍隊裡的人。"),
          choice("法戶", "跟律法、法庭有關的人家。"),
          choice("貧民", "沒有家底。公民號碼沒有字母。"),
        ],
      ),
      step("height", "身高", "請輸入厘米，或幾尺幾。5尺3 會換成 177 cm。最低 135，最高 210。", "請輸入身高", "text"),
      step(
        "physique",
        "體型",
        "選最接近的一個。都不是的話，選其他，自己填幾個字。",
        "請選擇一個",
        "choice",
        [
          choice("瘦削", "偏瘦，衣服容易顯得空。"),
          choice("普通", "不特別瘦，也不特別壯。"),
          choice("結實", "有肌肉，或常常勞動。"),
          choice("高大", "看起來比周圍的人高一截。"),
          choice("矮小", "個子不高，身形也小。"),
          choice("肥胖", "胖，佔的地方比較大。"),
          choice("其他", "上面都不是。自己填幾個字。"),
        ],
      ),
      step("traits", "性格", "請選2個 或其他自填", "請選擇兩個", "choice", [
        choice("溫柔", "正面。說話和動手都偏輕。"),
        choice("熱心", "正面。看到事會先湊上去。"),
        choice("正直", "正面。不喜歡繞路和說謊。"),
        choice("勤奮", "正面。事情沒做完會不安。"),
        choice("幽默", "正面。習慣用笑話帶過。"),
        choice("謹慎", "正面。先看清楚才動。"),
        choice("慷慨", "正面。願意把東西分出去。"),
        choice("心軟", "正面。看到人吃虧會心軟。"),
        choice("好奇", "正面。沒看過的東西想弄明白。"),
        choice("驕傲", "正面。自己的本事不肯被看輕。"),
        choice("勇敢", "正面。怕還是會上。"),
        choice("忠誠", "正面。認了的人不會隨便丟。"),
        choice("開朗", "正面。人多也不往後躲。"),
        choice("謙虛", "正面。有本事也不先說。"),
        choice("體貼", "正面。會先想到別人怎麼受。"),
        choice("果斷", "正面。要做就做，不拖。"),
        choice("樂觀", "正面。壞消息也能往下走。"),
        choice("可靠", "正面。答應的事會做到。"),
        choice("傲慢", "負面。覺得自己比別人高。"),
        choice("冷淡", "負面。不愛接話，表情少。"),
        choice("多疑", "負面。不輕易相信別人。"),
        choice("懶散", "負面。能拖就拖。"),
        choice("嚴肅", "負面。很少開玩笑。"),
        choice("衝動", "負面。先做，再想後果。"),
        choice("固執", "負面。決定了就不肯改。"),
        choice("圓滑", "負面。會把話說得兩邊都能聽。"),
        choice("害羞", "負面。人多的時候會退開。"),
        choice("張揚", "負面。喜歡被看見。"),
        choice("貪婪", "負面。想要的東西會抓著不放。"),
        choice("殘忍", "負面。可以對別人很狠。"),
        choice("記仇", "負面。受過的氣會記得很久。"),
        choice("健忘", "負面。小事很快忘掉。"),
        choice("麻木", "負面。驚嚇和壞消息都不太有反應。"),
        choice("刻薄", "負面。話出口就帶刺。"),
        choice("虛偽", "負面。面上一套，底下一套。"),
        choice("暴躁", "負面。火來得快。"),
        choice("其他", "自己填兩個字。"),
      ]),
      step(
        "alignment",
        "立場",
        "這個人做事的偏向。善良和邪惡會改部分 NPC 的態度，劇情、普通社交、戰鬥都算。中立沒有。",
        "請選擇一個",
        "choice",
        [
          choice("善良", "部分 NPC 會把你當自己人。劇情、普通社交、戰鬥都會受影響。"),
          choice("中立", "沒有這項態度修正。"),
          choice("邪惡", "部分 NPC 會防你，另一部分肯跟你談。劇情、普通社交、戰鬥都會受影響。"),
        ],
      ),
      step(
        "legality",
        "守法",
        "守法和不守法會改部分 NPC 的態度，劇情、普通社交、戰鬥都算。灰色地帶沒有。",
        "請選擇一個",
        "choice",
        [
          choice("守法", "官方和守規矩的 NPC 態度會變。劇情、社交、戰鬥都算。"),
          choice("灰色地帶", "沒有這項態度修正。"),
          choice("違法", "當作不守法。地下的人較肯理你，官面較早把你當對手。劇情、社交、戰鬥都算。"),
        ],
      ),
      step(
        "affiliation",
        "隸屬",
        "現在跟著哪個組織。選了以後，職業會自動填上對應的那個。",
        "請選擇一個",
        "choice",
        [
          choice("術士學院", "學生，學法術。職業會寫成「學生」。"),
          choice("黑貓偵探社", "查古怪案子的靈探。職業會寫成「靈探」。"),
          choice("執法隊", "城裡的特殊部隊。職業會寫成「特殊部隊」。"),
          choice("邊防軍", "守邊界。職業會寫成「小隊長」。"),
        ],
      ),
      step(
        "series",
        "哪個系列",
        "按主持指引選擇。術士學生全部是術士。其他系列可以是術士，也可以是普通人。",
        "請選擇一個",
        "choice",
        [
          choice("術士學生", "在術士學院上課。全部是術士，下一題不用選。能力是 4、3、2、2、2、2，有術式。職業寫成「學生」。"),
          choice("靈探", "查古怪案子。可以是術士，也可以是普通人。職業寫成「靈探」。"),
          choice("執法隊", "城裡的特殊部隊。可以是術士，也可以是普通人。職業寫成「特殊部隊」。"),
          choice("邊防軍", "守邊界。可以是術士，也可以是普通人。職業寫成「小隊長」。"),
        ],
      ),
      step(
        "caster",
        "你是術士嗎？",
        "術士有術式，六項能力是 4、3、2、2、2、2。普通人沒有術式，能力比較高，六項是 5、4、3、2、2、2。術士學生只能選是。",
        "請選擇一個",
        "choice",
        [
          choice("是", "術士。有術式。只選兩項較高的能力：第一高是 4，第二高是 3，其餘是 2。"),
          choice("不是", "普通人。沒有術式。第一高是 5，第二高是 4，第三高是 3，其餘是 2。接著選一項普通人特質。"),
        ],
      ),
      step(
        "boon",
        "普通人特質",
        "非術士都能立刻選擇一項特質",
        "請選擇一個",
        "choice",
        [
          choice("街頭眼", "在城裡長大，認得哪條巷會出事。"),
          choice("硬骨頭", "挨打比較撐得住。"),
          choice("快手", "手比別人先動。"),
          choice("會看人", "知道對方有沒有說謊。"),
          choice("老關係", "城裡有人欠你一個人情。"),
          choice("夜行", "晚上比白天清醒。"),
          choice("扛得住", "痛和嚇比較難把你壓垮。"),
          choice("記性好", "看過的臉和話不容易忘。"),
          choice("會修東西", "壞掉的鎖、燈、門，你能讓它再動。"),
          choice("不引人注意", "站在人群裡，別人容易把你看成路人。"),
        ],
      ),
      step("bio", "背景", "請自己填。下面三段按你的階層和系列寫，只是參考。", "請輸入背景", "text"),
      step("attr1", "第一高屬性", "普通人這項是 5。術士這項是 4。沒被選中的屬性之後都是 2。", "請選擇一個", "choice", ATTRS),
      step("attr2", "第二高屬性", "普通人這項是 4。術士這項是 3。不要和第一高選同一項。", "請選擇一個", "choice", ATTRS),
      step("attr3", "第三高屬性", "只有普通人要選。這項是 3。不要和前面兩項重複。三個都選完，剩下三項是 2。術士沒有第三高，其餘都是 2。", "請選擇一個", "choice", ATTRS),
      step("skill1", "強項", "請一次選兩個。不要和弱點相同。", "請選擇兩個", "choice", SKILLS),
      step("skill2", "強項 2", "和第二個強項一起選，不用分開答。", "請選擇一個", "choice", SKILLS),
      step("weak", "弱點", "請選擇一個。不要和兩個強項相同。", "請選擇一個", "choice", SKILLS),
    ],
  };
}

function cleanChoice(value: unknown): FlowChoice | null {
  if (!value || typeof value !== "object") return null;
  const row = value as { label?: unknown; explain?: unknown };
  const label = String(row.label ?? "").trim().slice(0, 40);
  if (!label) return null;
  return { label, explain: String(row.explain ?? "").trim().slice(0, 200) };
}

export function normalizeCreationFlow(value: unknown): CreationFlow {
  const base = defaultCreationFlow();
  const raw = value && typeof value === "object" ? (value as { intro?: unknown; steps?: unknown; portrait?: unknown; rev?: unknown }) : {};
  if (Number(raw.rev) < FLOW_REV) return base;
  const intro = String(raw.intro ?? base.intro).trim().slice(0, 400) || base.intro;
  const saved = Array.isArray(raw.steps) ? raw.steps : [];
  const byId = new Map(base.steps.map((item) => [item.id, item]));
  const ordered: FlowStep[] = [];
  for (const item of saved) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<FlowStep>;
    const id = String(row.id ?? "");
    const fallback = byId.get(id);
    if (!fallback || ordered.some((step) => step.id === id)) continue;
    const choices = Array.isArray(row.choices)
      ? row.choices.map(cleanChoice).filter((choice): choice is FlowChoice => Boolean(choice)).slice(0, 40)
      : [];
    ordered.push({
      id,
      title: String(row.title ?? fallback.title).trim().slice(0, 40) || fallback.title,
      explain: String(row.explain ?? fallback.explain).trim().slice(0, 400),
      example: String(row.example ?? fallback.example).trim().slice(0, 200),
      kind: fallback.kind,
      choices: fallback.kind === "choice" ? choices : [],
    });
    byId.delete(id);
  }
  const present = new Set(ordered.map((item) => item.id));
  for (let index = 0; index < base.steps.length; index += 1) {
    const item = base.steps[index]!;
    if (present.has(item.id)) continue;
    let at = ordered.length;
    for (let prev = index - 1; prev >= 0; prev -= 1) {
      const prevId = base.steps[prev]!.id;
      const found = ordered.findIndex((step) => step.id === prevId);
      if (found >= 0) {
        at = found + 1;
        break;
      }
    }
    ordered.splice(at, 0, item);
    present.add(item.id);
  }
  return { intro, steps: ordered, portrait: raw.portrait !== false };
}

async function readRaw() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists game_rules (
      key text primary key,
      value text not null
    )`,
  );
  const rows = await sql.query<{ value: string }>(`select value from game_rules where key = 'creationFlow'`);
  return rows[0]?.value ?? "";
}

export async function readCreationFlow(): Promise<CreationFlow> {
  const raw = await readRaw();
  if (!raw) return defaultCreationFlow();
  try {
    return normalizeCreationFlow(JSON.parse(raw));
  } catch {
    return defaultCreationFlow();
  }
}

export const getCreationFlowFn = createServerFn({ method: "GET" }).handler(async () => readCreationFlow());

export const setCreationFlowFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      intro: z.string().max(400),
      portrait: z.boolean().optional(),
      steps: z
        .array(
          z.object({
            id: z.string().max(40),
            title: z.string().max(40),
            explain: z.string().max(400),
            example: z.string().max(200),
            kind: z.enum(["text", "choice"]),
            choices: z.array(z.object({ label: z.string().max(40), explain: z.string().max(200) })).max(40),
          }),
        )
        .max(24),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const next = normalizeCreationFlow({ ...data, rev: FLOW_REV, portrait: data.portrait !== false });
    const sql = await getSql();
    await sql.query(
      `insert into game_rules (key, value) values ('creationFlow', $1)
       on conflict (key) do update set value = excluded.value`,
      [JSON.stringify({ ...next, rev: FLOW_REV })],
    );
    return next;
  });
