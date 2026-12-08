import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { listHpMigrationPreviewFn } from "@/lib/sheet/hp-preview";
import {
  ORDINARY_POOL,
  SORCERER_POOL,
  partMaxFromBody,
  poolTotal,
  previewHpMigration,
  totalHpFromBody,
  type HpMigrationPreview,
} from "@/lib/sheet/hp-rules";
import { PART_LABEL } from "@/lib/sheet/vitals";
import type { Character } from "@/lib/sheet/types";

const PARTS = ["head", "torso", "lhand", "rhand", "lfoot", "rfoot"] as const;

const STATUS_LABEL: Record<HpMigrationPreview["status"], string> = {
  created: "新建",
  already: "已有紀錄",
  full: "滿血維持滿血",
  wounded: "保留已損失生命",
  zero: "維持 0，不復活",
  dead: "保留死亡",
  anomaly: "異常，交 GM",
  "gm-confirm": "會變成 0，要 GM 確認",
};

function exampleCard(): Character {
  return {
    tabId: "example-hurt",
    name: "例子・受傷",
    vitalsFormula: 2,
    attributes: [
      { name: "體術", value: 5, skillName: "體術", skillValue: 8, specialties: ["防禦/承受"] },
      { name: "靈巧", value: 2, skillName: "靈巧", skillValue: 2, specialties: [] },
      { name: "感知", value: 4, skillName: "感知", skillValue: 4, specialties: [] },
      { name: "精神", value: 3, skillName: "精神", skillValue: 3, specialties: [] },
    ],
    hp: { current: 2, max: 6, label: "生命" },
    energy: { current: 7, max: 7, label: "能量" },
    stress: { current: 1, max: 5, label: "壓力" },
    armors: [{ name: "舊甲", armor: "4", req: "-2", law: "", slot: "body" }],
  } as Character;
}

function sampleCards(): Array<{ card: Character; dead?: boolean }> {
  const body = (id: string, name: string, current: number, max: number) =>
    ({
      tabId: id,
      name,
      vitalsFormula: 2,
      attributes: [{ name: "體術", value: 5, skillName: "體術", skillValue: 5, specialties: [] }],
      hp: { current, max, label: "生命" },
      energy: { current: 7, max: 7, label: "能量" },
      stress: { current: 0, max: 5, label: "壓力" },
    }) as unknown as Character;
  return [
    { card: exampleCard() },
    { card: body("example-full", "例子・滿血", 6, 6) },
    { card: body("example-zero", "例子・生命 0", 0, 8) },
    { card: body("example-dead", "例子・已死亡", 0, 8), dead: true },
    { card: body("example-anomaly", "例子・缺上限", 3, 0) },
    { card: body("example-confirm", "例子・會變成 0", 1, 20) },
  ];
}

function partText(parts: HpMigrationPreview["oldParts"], caps: boolean) {
  if (!parts) return "沒有部位紀錄";
  return PARTS.map((id) => `${PART_LABEL[id]} ${parts[id]}${caps ? "" : ""}`).join("、");
}

export function HpMigrationDesk() {
  const live = useQuery({ queryKey: ["hp-migration-preview"], queryFn: () => listHpMigrationPreviewFn() });
  const samples = sampleCards().map((item) => previewHpMigration(item.card, { dead: item.dead }));
  const rows = [...samples, ...(live.data?.allowed ? live.data.rows : [])];
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <p className="kicker">Batch 1</p>
      <h1 className="mt-1 font-serif text-3xl leading-tight">HP 遷移預覽</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">只顯示對照，不改任何角色。滿血維持滿血；受傷保留已損失生命；生命 0 維持 0，不會復活；已死亡保留死亡。舊上限是 0 或資料缺失就標異常。若會把活人變成 0，要 GM 確認。沒有部位紀錄不推測。Energy 和壓力不在這張表裡。</p>
      <section className="mt-6">
        <h2 className="font-serif text-xl">新建角的數字</h2>
        <p className="mt-2 text-sm">普通人 {ORDINARY_POOL.join("、")}，共 {poolTotal(false)}。術士 {SORCERER_POOL.join("、")}，共 {poolTotal(true)}。六個數字自由分配。</p>
      </section>
      <section className="mt-6 overflow-x-auto">
        <h2 className="font-serif text-xl">新 HP 公式</h2>
        <p className="mt-2 text-sm text-muted">S 是基本體術。護甲、盾、傷勢和技能訓練值不算進去。總生命不是六個部位相加。</p>
        <table className="mt-3 w-full min-w-[32rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-muted">
              <th className="py-2 pr-3 font-normal">體術</th>
              <th className="py-2 pr-3 font-normal">總生命</th>
              <th className="py-2 pr-3 font-normal">頭</th>
              <th className="py-2 pr-3 font-normal">軀幹</th>
              <th className="py-2 pr-3 font-normal">每手</th>
              <th className="py-2 font-normal">每腳</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 10 }, (_, index) => {
              const body = index + 1;
              const caps = partMaxFromBody(body);
              return (
                <tr key={body} className="border-b border-border">
                  <td className="py-2 pr-3 tabular-nums">{body}</td>
                  <td className="py-2 pr-3 tabular-nums">{totalHpFromBody(body)}</td>
                  <td className="py-2 pr-3 tabular-nums">{caps.head}</td>
                  <td className="py-2 pr-3 tabular-nums">{caps.torso}</td>
                  <td className="py-2 pr-3 tabular-nums">{caps.lhand}</td>
                  <td className="py-2 tabular-nums">{caps.lfoot}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="mt-6">
        <h2 className="font-serif text-xl">建議遷移</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          規則版本 {samples[0]?.version ?? 1}。下面先是內建例子，沒有寫入。
          {live.data?.allowed ? " 接著是已儲存的角色，仍然沒有寫入。墓園裡的卡會標成死亡。" : " 登入 GM 才會列出已儲存角色。"}
        </p>
        <div className="mt-3 space-y-3">
          {rows.map((row) => (
            <article key={`${row.rules}-${row.id}`} className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-lg">{row.name}</h3>
                <p className="text-xs text-muted">{STATUS_LABEL[row.status]} · 基本體術 {row.body}</p>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <div>原有最大生命</div>
                <div className="tabular-nums">{row.oldMax ?? "缺失"}</div>
                <div>原有現在生命</div>
                <div className="tabular-nums">{row.oldCurrent ?? "缺失"}</div>
                <div>新最大生命</div>
                <div className="tabular-nums">{row.newMax}</div>
                <div>建議遷移後</div>
                <div className="tabular-nums">{row.suggestedCurrent == null ? "不套用" : row.suggestedCurrent}</div>
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-muted">舊部位：{partText(row.oldParts, false)}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                新部位上限：{PARTS.map((id) => `${PART_LABEL[id]} ${row.newPartMax[id]}`).join("、")}
              </p>
              <p className="mt-2 text-xs leading-relaxed">{row.note}</p>
            </article>
          ))}
        </div>
      </section>
      <p className="mt-6 text-sm">
        <Link to="/" className="underline">
          返回
        </Link>
      </p>
    </div>
  );
}
