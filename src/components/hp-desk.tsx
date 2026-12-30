import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { CombatMigrateDesk } from "@/components/combat-migrate-desk";
import { FigurePreview } from "@/components/character/body-hp";
import { HP_FIGURES, DOLL_IDLES, DOLL_DANCES, KNEEL_IDLES, DOWN_IDLES, defaultHpOpen, motionLabel } from "@/lib/sheet/figures";
import { getRulesFn, setHpDeskFn } from "@/lib/sheet/rules";
import { defaultPartBase, defaultPartRates, defaultPartTune, PART_LABEL, type PartHpBase, type PartRates, type PartTune } from "@/lib/sheet/vitals";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

export function HpDesk() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn() });
  const [mode, setMode] = useState<"normal" | "parts">("normal");
  const [figure, setFigure] = useState(0);
  const [hurt, setHurt] = useState("");
  const [cripple, setCripple] = useState("");
  const [tune, setTune] = useState<PartTune>(defaultPartTune);
  const [bases, setBases] = useState<PartHpBase>(defaultPartBase);
  const [rates, setRates] = useState<PartRates>(defaultPartRates);
  const [open, setOpen] = useState<number[]>(defaultHpOpen);
  const [bySeries, setBySeries] = useState(true);
  const [idles, setIdles] = useState<string[]>(["breath", "blink", "sway"]);
  const [dances, setDances] = useState<string[]>(DOLL_DANCES.map((item) => item.id));
  const [cut, setCut] = useState<string[]>([]);
  const [joint, setJoint] = useState<"1.5" | "2.0">("1.5");
  const [fxPortrait, setFxPortrait] = useState(true);
  const [fxPortraitStress, setFxPortraitStress] = useState(true);
  const [fxHp, setFxHp] = useState(true);
  const [fxStress, setFxStress] = useState(true);
  const [dollFaceOn, setDollFaceOn] = useState(true);

  useEffect(() => {
    if (!rules.data) return;
    setMode(rules.data.hpMode);
    setFigure(rules.data.hpFigure ?? 0);
    setHurt(rules.data.hurtDebuff);
    setCripple(rules.data.crippleDebuff);
    setTune(rules.data.partTune ?? defaultPartTune());
    setBases(rules.data.partBase ?? defaultPartBase());
    setRates(rules.data.partRates ?? defaultPartRates());
    setOpen(rules.data.hpOpen ?? defaultHpOpen());
    setBySeries(rules.data.hpBySeries !== false);
    setIdles(rules.data.hpIdles ?? ["breath", "blink", "sway"]);
    setDances(rules.data.hpDances ?? DOLL_DANCES.map((item) => item.id));
    setCut(rules.data.hpCut ?? []);
    setJoint(rules.data.hpJoints === "2.0" ? "2.0" : "1.5");
    setFxPortrait(rules.data.fxPortrait !== false);
    setFxPortraitStress(rules.data.fxPortraitStress !== false);
    setFxHp(rules.data.fxHp !== false);
    setFxStress(rules.data.fxStress !== false);
    setDollFaceOn(rules.data.dollFaceOn !== false);
  }, [rules.data]);

  const save = useMutation({
    mutationFn: (patch?: { joints?: "1.5" | "2.0"; idles?: string[]; dances?: string[]; cut?: string[] }) =>
      setHpDeskFn({
        data: {
          mode,
          figure,
          open,
          bySeries,
          idles: patch?.idles ?? idles,
          dances: patch?.dances ?? dances,
          cut: patch?.cut ?? cut,
          joints: patch?.joints ?? joint,
          fxPortrait,
          fxPortraitStress,
          fxHp,
          fxStress,
          dollFaceOn,
          hurtDebuff: hurt,
          crippleDebuff: cripple,
          partTune: tune,
          partBase: bases,
          partRates: rates,
        },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      toast.success("血量 2.0 已保存");
    },
    onError: () => toast.error("沒有保存"),
  });

  function dropMotion(id: string, label: string) {
    if (!window.confirm(`刪除「${label}」？`)) return;
    const nextCut = cut.includes(id) ? cut : [...cut, id];
    const nextIdles = idles.filter((item) => item !== id);
    const nextDances = dances.filter((item) => item !== id);
    setCut(nextCut);
    setIdles(nextIdles);
    setDances(nextDances);
    save.mutate({ idles: nextIdles, dances: nextDances, cut: nextCut });
  }

  function restoreMotion(id: string) {
    const nextCut = cut.filter((item) => item !== id);
    const dance = DOLL_DANCES.some((item) => item.id === id);
    const nextIdles = !dance && !idles.includes(id) ? [...idles, id] : idles;
    const nextDances = dance && !dances.includes(id) ? [...dances, id] : dances;
    setCut(nextCut);
    setIdles(nextIdles);
    setDances(nextDances);
    save.mutate({ idles: nextIdles, dances: nextDances, cut: nextCut });
  }

  const xButton = "flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs leading-none text-[#1c1916]";

  return (
    <>
    <FoldSection title="血量 2.0" className="mt-6">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode("normal")}
          className={mode === "normal" ? "h-11 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"}
        >
          普通血量
        </button>
        <button
          type="button"
          onClick={() => setMode("parts")}
          className={mode === "parts" ? "h-11 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"}
        >
          血量 2.0
        </button>
      </div>
      <FoldSection title="角色卡效果" compact defaultOpen>
        <div className="mt-2 grid gap-2">
          {(
            [
              ["頭像血量", fxPortrait, setFxPortrait],
              ["頭像壓力", fxPortraitStress, setFxPortraitStress],
              ["人仔血量", fxHp, setFxHp],
              ["人仔壓力", fxStress, setFxStress],
              ["人仔五官", dollFaceOn, setDollFaceOn],
              ["人仔左右", idles.includes("sway"), (on: boolean) => setIdles((current) => (on ? (current.includes("sway") ? current : [...current, "sway"]) : current.filter((id) => id !== "sway")))],
            ] as const
          ).map(([label, on, setOn]) => (
            <button
              key={label}
              type="button"
              onClick={() => setOn(!on)}
              className={on ? "rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-left text-sm text-bg" : "rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-left text-sm"}
            >
              <span className="block">{on ? `${label} · 開` : `${label} · 關`}</span>
            </button>
          ))}
        </div>
      </FoldSection>
      <FoldSection title="人仔選擇" compact defaultOpen>
        <button
          type="button"
          onClick={() => setBySeries((value) => !value)}
          className={bySeries ? "h-11 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"}
        >
          {bySeries ? "自己的系列" : "全角色同一人仔"}
        </button>
        {(
          [
            ["series", "系列"],
            ["stratum", "階層"],
          ] as const
        ).map(([group, title]) => (
          <div key={group}>
            <p className="text-xs text-muted">{title}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {HP_FIGURES.map((item, index) => {
                if (item.group !== group) return null;
                const picked = !bySeries && figure === index;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      if (!bySeries) setFigure(index);
                    }}
                    className={
                      picked
                        ? "rounded-[var(--radius-sm)] border-2 border-fg bg-elevated p-2 text-left"
                        : "rounded-[var(--radius-sm)] border border-border bg-surface p-2 text-left"
                    }
                  >
                    <FigurePreview index={index} idles={idles} joints={joint} className="mx-auto h-24 w-16 text-fg" />
                    <span className="mt-1 block text-center font-serif text-sm">{item.label}</span>
                    <span className="block text-center text-[11px] text-muted">{item.note}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="rounded-[var(--radius-sm)] border border-border p-3">
          <p className="text-sm">術士學生的三個姿勢</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ["ok", "100%"],
                ["hurt", "50%"],
                ["down", "0%"],
              ] as const
            ).map(([pose, label]) => {
              const index = HP_FIGURES.findIndex((item) => item.costume === "student");
              return (
                <div key={pose} className="rounded-[var(--radius-sm)] bg-[#c4baae] p-1 text-[#2a221c]">
                  <FigurePreview index={index} stance={pose} joints={joint} idles={pose === "ok" ? idles : []} className="mx-auto h-28 w-full" />
                  <p className="text-center text-[11px]">{label}</p>
                </div>
              );
            })}
          </div>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-border p-3">
          <p className="text-sm">日常動作</p>
          <div className="mx-auto mt-2 w-24 overflow-hidden rounded-[var(--radius-sm)] bg-[#c4baae] p-1 text-[#2a221c]">
            <FigurePreview index={HP_FIGURES.findIndex((item) => item.costume === "student")} idles={idles} joints={joint} className="mx-auto h-32 w-full" />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {DOLL_IDLES.filter((item) => !cut.includes(item.id)).map((item) => (
              <div key={item.id} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={idles.includes(item.id)}
                  onChange={() =>
                    setIdles((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))
                  }
                />
                <span className="min-w-0 flex-1">
                  {item.label}
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted">{item.note}</span>
                </span>
                <button type="button" aria-label={`刪除${item.label}`} onClick={() => dropMotion(item.id, item.label)} className={xButton}>
                  ×
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm">跪下動作</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {KNEEL_IDLES.filter((item) => !cut.includes(item.id)).map((item) => (
              <div key={item.id} className="relative overflow-hidden rounded-[var(--radius-sm)] bg-[#c4baae] p-1 text-[#2a221c]">
                <button type="button" aria-label={`刪除${item.label}`} onClick={() => dropMotion(item.id, item.label)} className={`absolute right-1 top-1 z-10 ${xButton}`}>
                  ×
                </button>
                <FigurePreview index={HP_FIGURES.findIndex((fig) => fig.costume === "student")} stance="hurt" idles={[item.id]} joints={joint} className="mx-auto h-28 w-full" />
                <label className="flex items-center justify-center gap-1 py-1 text-[11px]">
                  <input type="checkbox" checked={idles.includes(item.id)} onChange={() => setIdles((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))} />
                  {item.label}
                </label>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm">趴下動作</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {DOWN_IDLES.filter((item) => !cut.includes(item.id)).map((item) => (
              <div key={item.id} className="relative overflow-hidden rounded-[var(--radius-sm)] bg-[#c4baae] p-1 text-[#2a221c]">
                <button type="button" aria-label={`刪除${item.label}`} onClick={() => dropMotion(item.id, item.label)} className={`absolute right-1 top-1 z-10 ${xButton}`}>
                  ×
                </button>
                <FigurePreview index={HP_FIGURES.findIndex((fig) => fig.costume === "student")} stance="down" idles={[item.id]} joints={joint} className="mx-auto h-28 w-full" />
                <label className="flex items-center justify-center gap-1 py-1 text-[11px]">
                  <input type="checkbox" checked={idles.includes(item.id)} onChange={() => setIdles((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))} />
                  {item.label}
                </label>
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="flex h-11 w-full items-center justify-center rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
        >
          {save.isPending ? "保存中" : "確定"}
        </button>
      </FoldSection>
      <FoldSection title="舞蹈" compact defaultOpen>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["1.5", "2.0"] as const).map((version) => (
            <button
              key={version}
              type="button"
              disabled={save.isPending}
              onClick={() => {
                setJoint(version);
                save.mutate({ joints: version });
              }}
              className={`rounded-[var(--radius-sm)] border px-2 py-2 text-sm ${joint === version ? "border-fg bg-fg text-bg" : "border-border"}`}
            >
              套用 {version}
              <span className="mt-0.5 block text-[11px]">{version === "1.5" ? "單關節" : "雙關節"}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {DOLL_DANCES.filter((item) => !cut.includes(item.id)).map((item) => {
            const on = dances.includes(item.id);
            return (
              <div key={item.id} className="relative overflow-hidden rounded-[var(--radius-sm)] bg-[#c4baae] p-1 text-[#2a221c]">
                <button type="button" aria-label={`刪除${item.label}`} onClick={() => dropMotion(item.id, item.label)} className={`absolute right-1 top-1 z-10 ${xButton}`}>
                  ×
                </button>
                <FigurePreview index={HP_FIGURES.findIndex((fig) => fig.costume === "student")} idles={[item.id]} joints={joint} className="mx-auto h-36 w-full overflow-hidden" />
                <label className="flex items-center justify-center gap-1 py-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setDances((current) => (on ? current.filter((id) => id !== item.id) : [...current, item.id]))}
                  />
                  {item.label}
                  {on ? " · 開放" : " · 關閉"}
                </label>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="mt-2 flex h-11 w-full items-center justify-center rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
        >
          {save.isPending ? "保存中" : "確定"}
        </button>
      </FoldSection>
      <FoldSection title="動作墓園" compact defaultOpen={false}>
        {cut.length === 0 ? <p className="mt-2 text-sm text-muted">墓園是空的。</p> : null}
        <div className="mt-2 grid gap-2">
          {cut.map((id) => (
            <div key={id} className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-sm">
              <span>{motionLabel(id)}</span>
              <button type="button" onClick={() => restoreMotion(id)} className="h-8 shrink-0 rounded-[var(--radius-xs)] bg-fg px-2 text-xs text-bg">
                移回
              </button>
            </div>
          ))}
        </div>
      </FoldSection>
      <FoldSection title="受傷註記" compact defaultOpen={false}>
        <label className="block text-xs text-muted">
          受傷（黃色）
          <input value={hurt} onChange={(event) => setHurt(event.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="block text-xs text-muted">
          重傷（紅色）註記
          <input value={cripple} onChange={(event) => setCripple(event.target.value)} className={`${field} mt-1`} />
        </label>
      </FoldSection>
      <FoldSection title="部位底數" compact defaultOpen={false}>
        <PartBaseFields bases={bases} onChange={setBases} />
      </FoldSection>
      <FoldSection title="屬性加成" compact defaultOpen={false}>
        <PartRateFields rates={rates} onChange={setRates} />
      </FoldSection>
      <FoldSection title="部位減益" compact defaultOpen={false}>
        <PartTuneFields tune={tune} onChange={setTune} />
      </FoldSection>
      <button
        type="button"
        disabled={save.isPending}
        onClick={() => save.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        保存
      </button>
    </FoldSection>
    <CombatMigrateDesk />
    </>
  );
}

const TUNE_GROUPS: { title: string; rows: { key: keyof PartTune; label: string }[] }[] = [
  {
    title: "頭 · 重傷",
    rows: [
      { key: "headRedSense", label: "感知" },
      { key: "headRedSpirit", label: "精神" },
      { key: "headRedSocial", label: "社交" },
      { key: "headRedKnowledge", label: "知識" },
    ],
  },
  {
    title: "軀幹 · 重傷",
    rows: [
      { key: "torsoRedBody", label: "體術" },
      { key: "torsoRedInit", label: "先攻" },
    ],
  },
  {
    title: "手 · 重傷",
    rows: [
      { key: "handRedDex", label: "靈巧" },
      { key: "handCap", label: "雙手合計上限" },
    ],
  },
  {
    title: "腳 · 重傷",
    rows: [
      { key: "footRedBody", label: "體術" },
      { key: "footRedInit", label: "先攻" },
      { key: "footRedJump", label: "跳躍" },
    ],
  },
];

function PartBaseFields({ bases, onChange }: { bases: PartHpBase; onChange: (next: PartHpBase) => void }) {
  function setSlot(id: keyof PartHpBase, key: "normal" | "yellow", raw: string) {
    const n = Math.max(0, Math.min(30, Math.round(Number(raw)) || 0));
    const slot = { ...bases[id], [key]: n };
    onChange({ ...bases, [id]: slot });
  }
  return (
    <div className="space-y-2">
      {(["torso", "head", "lhand", "rhand", "lfoot", "rfoot"] as const).map((id) => (
        <div key={id} className="grid grid-cols-[4.5rem_1fr_1fr] items-center gap-2">
          <span className="text-sm">{PART_LABEL[id]}</span>
          <label className="text-[11px] text-muted">
            正常
            <input type="number" min={0} max={30} value={bases[id].normal} onChange={(event) => setSlot(id, "normal", event.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-[11px] text-muted">
            黃色
            <input type="number" min={0} max={30} value={bases[id].yellow} onChange={(event) => setSlot(id, "yellow", event.target.value)} className={`${field} mt-1`} />
          </label>
        </div>
      ))}
    </div>
  );
}

function PartRateFields({ rates, onChange }: { rates: PartRates; onChange: (next: PartRates) => void }) {
  function setRate(key: keyof PartRates, raw: string) {
    const n = Math.max(0, Math.min(300, Math.round(Number(raw)) || 0));
    onChange({ ...rates, [key]: n });
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-muted">
          體術百分比
          <input type="number" min={0} max={300} value={rates.bodyPercent} onChange={(event) => setRate("bodyPercent", event.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="text-[11px] text-muted">
          防禦／承受比率
          <input type="number" min={0} max={300} value={rates.guardPercent} onChange={(event) => setRate("guardPercent", event.target.value)} className={`${field} mt-1`} />
        </label>
      </div>
    </div>
  );
}

function PartTuneFields({ tune, onChange }: { tune: PartTune; onChange: (next: PartTune) => void }) {
  function setNum(key: keyof PartTune, raw: string) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return;
    onChange({ ...tune, [key]: n });
  }
  return (
    <div className="space-y-3">
      {TUNE_GROUPS.map((group) => (
        <FoldSection key={group.title} title={group.title} compact defaultOpen={false}>
          <div className="grid grid-cols-2 gap-2">
            {group.rows.map((row) => (
              <label key={row.key} className="text-[11px] text-muted">
                {row.label}
                <input
                  type="number"
                  min={-8}
                  max={0}
                  value={Number(tune[row.key])}
                  onChange={(event) => setNum(row.key, event.target.value)}
                  className={`${field} mt-1 tabular-nums`}
                />
              </label>
            ))}
          </div>
        </FoldSection>
      ))}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={tune.bothFeetZero}
          onChange={(event) => onChange({ ...tune, bothFeetZero: event.target.checked })}
        />
        雙腳重傷時跳躍變成 0
      </label>
      <label className="block text-xs text-muted">
        全部減益最多扣到
        <input
          type="number"
          min={-8}
          max={-1}
          value={tune.cap}
          onChange={(event) => setNum("cap", event.target.value)}
          className={`${field} mt-1 w-24 tabular-nums`}
        />
      </label>
    </div>
  );
}
