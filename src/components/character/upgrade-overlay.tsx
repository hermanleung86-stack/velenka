import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { finishUpgradeFn, listUpgradeBoardFn, undoUpgradeFn } from "@/lib/sheet/progress";
import { listJobsFn, jobOpen } from "@/lib/sheet/jobs";
import { armorPenalty, effectiveSkill, listCatalogFn, SHOP_CATS } from "@/lib/sheet/catalog";
import { ensureCharacter } from "@/lib/sheet/parse";
import { loadCharacterFn } from "@/lib/sheet/server";
import { elementSkill, findElement } from "@/lib/sheet/elements";
import { skillTone, skillTotal } from "@/lib/sheet/skills";
import {
  EXTRA_FACES,
  CORE_ATTRS,
  abilityRank,
  addClue,
  addRelation,
  addStory,
  attrScore,
  buyGoods,
  canTrain,
  craftListed,
  downtimeOf,
  gatherIntel,
  healCharacter,
  hasSeriousWound,
  intelPoints,
  isDetective,
  isSorcererStudent,
  knowsBlackMarket,
  knowsRumor,
  marketDeal,
  payFace,
  progressNeed,
  raiseAbility,
  raiseCore,
  raiseNamedSkill,
  raiseSkill,
  researchChoices,
  researchSpell,
  restCharacter,
  rollAttrDie,
  rollDie,
  setBuild,
  silverText,
  skillNames,
  spreadRumor,
  takeJob,
  trainSpell,
  tryRelation,
  unlockElement,
  elementChoices,
} from "@/lib/sheet/upgrade";
import type { Character } from "@/lib/sheet/types";

type Step =
  | "learn"
  | "train"
  | "element"
  | "skill"
  | "attr"
  | "ability"
  | "spell"
  | "intel"
  | "clue"
  | "craft"
  | "bond"
  | "job"
  | "rumor"
  | "look"
  | "market"
  | "shop"
  | "story";

const MAIN_STEPS = new Set<Step>(["learn", "train", "element", "skill", "attr", "ability", "spell"]);

export function UpgradeOverlay({ id, onClose }: { id: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["character", id],
    queryFn: async () => ensureCharacter(await loadCharacterFn({ data: { id } })),
  });
  const character = query.data;
  const [step, setStep] = useState<Step | null>(null);
  const [draft, setDraft] = useState<Character | null>(null);
  const [main, setMain] = useState<string | null>(null);
  const [sides, setSides] = useState<string[]>([]);
  const [ask, setAsk] = useState<"save" | "cancel" | null>(null);
  const current = draft ?? character;
  const ready = Boolean(main) && sides.length === 3;
  const mine = useQuery({
    queryKey: ["upgrade-board"],
    queryFn: () => listUpgradeBoardFn(),
  }).data?.find((row) => row.tabId.trim().toLowerCase() === id.trim().toLowerCase());
  const charges = mine?.charges ?? 0;
  const level = mine?.level ?? 0;
  const save = useMutation({
    mutationFn: async (next: Character) => finishUpgradeFn({ data: { id, character: next } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], result.character);
      void queryClient.invalidateQueries({ queryKey: ["upgrade-board"] });
      toast.success(result.notes.length ? result.notes.join("；") : "已記下");
      onClose();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒有寫入"),
  });
  const undo = useMutation({
    mutationFn: () => undoUpgradeFn({ data: { id } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], result.character);
      void queryClient.invalidateQueries({ queryKey: ["upgrade-board"] });
      toast.success("已退回上一級");
      onClose();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "退不回去"),
  });

  function stage(next: Character, slot: "main" | "side", action: string) {
    if (charges < 1) return;
    if (slot === "main") {
      if (main) return;
      setMain(action);
    } else {
      if (sides.includes(action) || sides.length >= 3) return;
      setSides((rows) => [...rows, action]);
    }
    setDraft(next);
    setStep(null);
  }

  function goBack() {
    if (ask) {
      setAsk(null);
      return;
    }
    if (step) {
      setStep(null);
      return;
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-bg/70 sm:items-center">
      <section
        role="dialog"
        aria-label="升級"
        className="panel max-h-[88dvh] w-full max-w-lg overflow-y-auto p-4 sm:rounded-[var(--radius-md)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="kicker">升級</p>
            <h2 className="mt-1 font-serif text-2xl leading-tight">{current?.name || id}</h2>
            <p className="mt-1 text-xs text-muted">
              升級行動 {charges} · 等級 {level} · 主要 {main ? "1/1" : "0/1"} · 次要 {sides.length}/3
            </p>
          </div>
          {level > 0 ? (
            <button
              type="button"
              disabled={undo.isPending}
              onClick={() => undo.mutate()}
              className="h-11 shrink-0 rounded-[var(--radius-sm)] border border-border px-2 text-xs"
            >
              退回上一級
            </button>
          ) : null}
          <button type="button" aria-label="返回" onClick={goBack} className="flex size-11 items-center justify-center">
            <X className="size-5" />
          </button>
        </div>
        {query.isLoading || !current ? (
          <p className="mt-4 text-sm text-muted">讀取角色中…</p>
        ) : charges < 1 ? (
          <p className="mt-4 text-sm text-muted">沒有升級行動，不能升級。GM 在玩家頁解鎖一次之後才能按。</p>
        ) : (
          <UpgradeBody
            character={current}
            step={step}
            busy={save.isPending}
            usedMain={main}
            usedSide={sides}
            onStep={setStep}
            onStage={stage}
          />
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={goBack} className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm">
            返回
          </button>
          <button
            type="button"
            disabled={!ready || save.isPending || !draft || charges < 1}
            onClick={() => setAsk("save")}
            className="h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
          >
            確定
          </button>
        </div>
        {ask ? (
          <div className="mt-3 rounded-[var(--radius-sm)] border border-border p-3">
            <p className="text-sm">{ask === "save" ? "確定寫入這次升級？" : "取消這次升級？已選的不會寫入。"}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAsk(null)} className="h-10 rounded-[var(--radius-sm)] bg-elevated text-sm">
                返回
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ask === "save" && draft) save.mutate(draft);
                  else onClose();
                }}
                className="h-10 rounded-[var(--radius-sm)] bg-fg text-sm text-bg"
              >
                {ask === "save" ? "確定寫入" : "確定取消"}
              </button>
            </div>
          </div>
        ) : null}
        {!ready ? <p className="mt-2 text-xs text-muted">要用完 1 個主要和 3 個次要才能確定。</p> : null}
      </section>
    </div>
  );
}

function UpgradeBody({
  character,
  step,
  busy,
  usedMain,
  usedSide,
  onStep,
  onStage,
}: {
  character: Character;
  step: Step | null;
  busy: boolean;
  usedMain: string | null;
  usedSide: string[];
  onStep: (step: Step | null) => void;
  onStage: (next: Character, slot: "main" | "side", action: string) => void;
}) {
  const student = isSorcererStudent(character);
  const detective = isDetective(character);
  const downtime = downtimeOf(character);
  const market = knowsBlackMarket(character);
  const rumor = knowsRumor(character);
  const wounded = hasSeriousWound(character);
  const school = findElement(downtime.secondaryElement);
  const jobs = useQuery({ queryKey: ["upgrade-jobs"], queryFn: () => listJobsFn(), enabled: step === "job" });
  const mainFull = Boolean(usedMain);
  const sideFull = usedSide.length >= 3;
  const used = (id: string) => usedMain === id || usedSide.includes(id);

  return (
    <div className="mt-4 space-y-4">
      <div className="space-y-1 rounded-[var(--radius-sm)] border border-border p-3 text-sm">
        <p>每項只能做一次。</p>
        <p>銀幣：{silverText(downtime.cash)}</p>
        <p className="text-xs text-muted">100 銀幣 = 1 金幣。打工是兩星期。</p>
        <p>情報：{intelPoints(character)}</p>
        <p>私人物品：</p>
        {character.items.filter(Boolean).length === 0 ? (
          <p className="text-muted">沒有</p>
        ) : (
          <ul className="list-disc pl-5">
            {character.items.filter(Boolean).map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      {step === "job" ? (
        <div className="space-y-2">
          <button type="button" onClick={() => onStep(null)} className="text-xs text-muted">
            返回
          </button>
          {(jobs.data ?? []).map((job) => {
            const gate = jobOpen(character, job);
            return (
              <Choice
                key={job.id}
                label={job.name}
                detail={gate.reason}
                disabled={!gate.open || sideFull || used("job")}
                onClick={() => onStage(takeJob(character, job.name, job.pay), "side", "job")}
              />
            );
          })}
          {jobs.isSuccess && jobs.data.length === 0 ? <p className="text-xs text-muted">GM 還沒有設定工作。</p> : null}
        </div>
      ) : step ? (
        <StepForm
          character={character}
          step={step}
          busy={busy}
          onBack={() => onStep(null)}
          onApply={(next) => onStage(next, MAIN_STEPS.has(step) ? "main" : "side", step)}
        />
      ) : (
        <>
          <Group title="主要">
            {student ? (
              <>
                <Choice label="提升技能" detail="24 個技能裡選一個 +1" disabled={mainFull || used("learn")} onClick={() => onStep("learn")} />
                <Choice label="鍛煉元素熟練度" detail="每解鎖一個，元素熟練度 +1" disabled={mainFull || used("train")} onClick={() => onStep("train")} />
                <Choice
                  label="掌握新元素"
                  detail={character.elementProficiency >= 10 ? "解鎖副元素" : `主元素熟練要到 10，現在 ${character.elementProficiency}`}
                  disabled={mainFull || used("element") || character.elementProficiency < 10}
                  onClick={() => onStep("element")}
                />
                <Choice
                  label="研究新術法"
                  detail={character.elementProficiency >= 20 ? "從已有元素學一招" : `熟練要到 20，現在 ${character.elementProficiency}`}
                  disabled={mainFull || used("spell") || character.elementProficiency < 20}
                  onClick={() => onStep("spell")}
                />
              </>
            ) : null}
            {detective ? (
              <Choice label="提升單個技能" detail="擲 1d8，累積要大於現在數值，最少 2" disabled={mainFull || used("skill")} onClick={() => onStep("skill")} />
            ) : null}
            <Choice label="提升主屬性" detail="體術、靈巧、感知、社交、知識、精神" disabled={mainFull || used("attr")} onClick={() => onStep("attr")} />
            <Choice
              label="提升特殊能力"
              detail={(character.classTraits ?? []).some((row) => row.name) ? "其他能力體系" : "一般人沒有"}
              disabled={mainFull || used("ability") || !(character.classTraits ?? []).some((row) => row.name)}
              onClick={() => onStep("ability")}
            />
          </Group>
          <Group title="次要">
            <Choice label="收集情報" detail="選人物、物品、勢力或其他，1d4 + 知識" disabled={sideFull || used("intel")} onClick={() => onStep("intel")} />
            <Choice
              label="調查線索"
              detail={downtime.intel.length ? "從已有情報往下查" : "要先有情報"}
              disabled={sideFull || used("clue") || downtime.intel.length === 0}
              onClick={() => onStep("clue")}
            />
            <Choice label="製作物品" detail="普通可做，其他要知識" disabled={sideFull || used("craft")} onClick={() => onStep("craft")} />
            <Choice label="增進或建立關係" detail="1d4 + 社交，累積到等級 ×2 就升一級" disabled={sideFull || used("bond")} onClick={() => onStep("bond")} />
            <Choice
              label="休息"
              detail={character.stress.current > 0 ? "1d精神" : "壓力已經是 0"}
              disabled={sideFull || used("rest") || character.stress.current <= 0}
              onClick={() => {
                const rolled = rollAttrDie(character, "精神");
                const next = restCharacter(character, rolled.roll);
                toast(next.message);
                onStage(next.character, "side", "rest");
              }}
            />
            <Choice
              label="療傷"
              detail={wounded ? "1d體術" : "沒有重傷"}
              disabled={sideFull || used("heal") || !wounded}
              onClick={() => {
                const rolled = rollAttrDie(character, "體術");
                const next = healCharacter(character, rolled.roll);
                toast(next.message);
                onStage(next.character, "side", "heal");
              }}
            />
            <Choice label="打工" detail="選一份工作，兩星期" disabled={sideFull || used("job")} onClick={() => onStep("job")} />
            <Choice
              label="散播謠言"
              detail={rumor ? `強度 ${downtime.rumor}，1d知識` : "還沒學會謠言"}
              disabled={sideFull || used("rumor") || !rumor}
              onClick={() => onStep("rumor")}
            />
            <Choice label="改變外觀" detail={downtime.look.build || "整容、減肥、增肥"} disabled={sideFull || used("look")} onClick={() => onStep("look")} />
            <Choice
              label="黑市"
              detail={!market.known ? "還不知道地點" : !market.access ? "知道地點，但進不去" : downtime.cash > 0 ? "可以進去" : "沒有銀幣"}
              disabled={sideFull || used("market") || !market.open || downtime.cash <= 0}
              onClick={() => onStep("market")}
            />
            <Choice label="購物" detail="用銀幣買一般物品" disabled={sideFull || used("shop") || downtime.cash <= 0} onClick={() => onStep("shop")} />
            <Choice
              label="故事發展"
              detail={downtime.storyUnlocked || character.tags.includes("故事") ? "GM 已解鎖" : "特殊情節，GM 解鎖"}
              disabled={sideFull || used("story") || !(downtime.storyUnlocked || character.tags.includes("故事"))}
              onClick={() => onStep("story")}
            />
          </Group>
          {school ? (
            <p className="text-xs leading-relaxed text-muted">
              副元素 {school.icon} {school.name}：{school.spells.map((row) => row.name).join("、")}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function StepForm({
  character,
  step,
  busy,
  onBack,
  onApply,
}: {
  character: Character;
  step: Step;
  busy: boolean;
  onBack: () => void;
  onApply: (next: Character) => void;
}) {
  const [text, setText] = useState("");
  const [craftNote, setCraftNote] = useState("");
  const [extra, setExtra] = useState("");
  const [kind, setKind] = useState<"角色" | "勢力">("角色");
  const [intelId, setIntelId] = useState(downtimeOf(character).intel[0]?.title ?? "");
  const [known, setKnown] = useState(false);
  const [access, setAccess] = useState(false);
  const [rumorFlag, setRumorFlag] = useState(false);
  const [openSpell, setOpenSpell] = useState("");
  const [confirmTrain, setConfirmTrain] = useState("");
  const downtime = downtimeOf(character);
  const catalog = useQuery({
    queryKey: ["upgrade-catalog"],
    queryFn: () => listCatalogFn(),
    enabled: step === "craft" || step === "shop" || step === "look",
  });
  const knowledge = attrScore(character, "知識");
  const social = attrScore(character, "社交");
  const surgeryPrice = catalog.data?.find((row) => row.kind === "surgery")?.price ?? 2000;
  const craftRows = (catalog.data ?? []).filter((row) => row.kind === "craft");
  const shopRows = (catalog.data ?? []).filter((row) => row.kind === "shop");

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="text-xs text-muted">
        返回
      </button>
      {step === "skill" ? (
        <ul className="space-y-1">
          {character.attributes.filter((row) => row.skillName).map((row) => {
            const index = character.attributes.indexOf(row);
            const bank = downtime.skillBank[row.skillName] ?? 0;
            const need = progressNeed(row.skillValue, 2);
            return (
              <li key={`${row.skillName}-${index}`}>
                <Choice
                  label={row.skillName}
                  detail={`現在 ${row.skillValue} · 累積 ${bank}/${need}`}
                  disabled={busy}
                  onClick={() => {
                    const rolled = raiseSkill(character, index, rollDie(8));
                    toast(rolled.message);
                    onApply(rolled.character);
                  }}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      {step === "attr" ? (
        <ul className="space-y-1">
          {CORE_ATTRS.map((name) => {
            const row = character.attributes.find((attr) => attr.skillName === name);
            const value = row?.skillValue ?? 0;
            const bank = downtime.attrBank[name] ?? 0;
            const need = progressNeed(value, 1);
            return (
              <li key={name}>
                <Choice
                  label={name}
                  detail={row ? `現在 ${value} · 累積 ${bank}/${need}` : "這張卡沒有"}
                  disabled={busy || !row}
                  onClick={() => {
                    const rolled = raiseCore(character, name, rollDie(4));
                    toast(rolled.message);
                    onApply(rolled.character);
                  }}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      {step === "ability" ? (
        <ul className="space-y-2">
          {(character.classTraits ?? []).filter((row) => row.name).map((trait) => {
            const index = character.classTraits.indexOf(trait);
            const rank = abilityRank(character, index, trait.name);
            return (
              <li key={`${trait.name}-${index}`} className="rounded-[var(--radius-sm)] border border-border p-2">
                <p className="text-sm">
                  {trait.name}
                  <span className="ml-2 text-xs text-subtle">數值 {rank.value}</span>
                </p>
                <div className="mt-2 flex gap-2">
                  <Small label={rank.quick ? "已是快速" : "解鎖快速"} disabled={busy || rank.quick} onClick={() => onApply(raiseAbility(character, index, "fast"))} />
                  <Small
                    label={rank.expert ? "已是大師" : "升成大師"}
                    disabled={busy || !rank.quick || rank.expert}
                    onClick={() => onApply(raiseAbility(character, index, "master"))}
                  />
                </div>
              </li>
            );
          })}
          {(character.classTraits ?? []).every((row) => !row.name) ? <p className="text-sm text-muted">這張卡還沒有特殊能力。</p> : null}
        </ul>
      ) : null}
      {step === "learn" ? (
        <ul className="space-y-1">
          {skillNames(character)
            .filter((row) => !row.parent)
            .map((row) => {
              const parent = character.attributes.find((attr) => attr.skillName === row.parentName);
              const base = effectiveSkill(parent?.skillName || row.parentName, parent?.skillValue || 0, armorPenalty(character.armors));
              const now = skillTotal(base, skillTone(row.name, character)) + (character.downtime?.skillBank?.[row.name] ?? 0);
              return (
                <li key={row.name}>
                  <Choice label={row.name} detail={`現在 ${now}`} disabled={busy} onClick={() => onApply(raiseNamedSkill(character, row.name))} />
                </li>
              );
            })}
        </ul>
      ) : null}
      {step === "train" ? (
        <div className="space-y-2">
          <p className="text-sm leading-relaxed">每解鎖一個，元素熟練度 +1。現在熟練 {character.elementProficiency}。</p>
          {character.spells.map((spell, index) => {
            const info = elementSkill(spell.name);
            const open = openSpell === spell.name;
            const unlocked = spell.expert ? "基礎、快速、大師" : spell.quick ? "基礎、快速" : "基礎";
            const nextMode = !spell.quick ? "fast" : spell.quick && !spell.expert ? "master" : "";
            return (
              <div key={`${spell.name}-${index}`} className="rounded-[var(--radius-sm)] border border-border p-2">
                <p className="text-sm">{spell.name}</p>
                <p className="mt-1 text-xs text-muted">已解鎖：{unlocked}</p>
                <button
                  type="button"
                  onClick={() => {
                    setOpenSpell(open ? "" : spell.name);
                    setConfirmTrain("");
                  }}
                  className="mt-2 h-9 w-full rounded-[var(--radius-sm)] bg-elevated text-xs"
                >
                  解鎖／技能介紹
                </button>
                {open ? (
                  <div className="mt-2 space-y-1 text-xs leading-relaxed">
                    <p>基礎：{info?.desc || spell.desc || "沒有介紹"}</p>
                    <p>快速：{info?.quick || spell.quickEffect || "沒有額外改動"}</p>
                    <p>大師：{info?.expert || spell.expertEffect || "沒有額外改動"}</p>
                    {nextMode && confirmTrain && openSpell === spell.name ? (
                      <div className="mt-2 rounded-[var(--radius-sm)] border border-border p-2">
                        <p>確定解鎖{nextMode === "fast" ? "快速" : "大師"}？熟練度會 +1。</p>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => setConfirmTrain("")} className="h-9 rounded-[var(--radius-sm)] bg-elevated text-xs">
                            返回
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onApply(trainSpell(character, index, nextMode))}
                            className="h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg"
                          >
                            確定
                          </button>
                        </div>
                      </div>
                    ) : nextMode ? (
                      <button
                        type="button"
                        disabled={busy || !canTrain(spell, nextMode)}
                        onClick={() => setConfirmTrain(nextMode)}
                        className="mt-2 h-9 w-full rounded-[var(--radius-sm)] bg-fg text-xs text-bg disabled:opacity-40"
                      >
                        解鎖{nextMode === "fast" ? "快速" : "大師"}
                      </button>
                    ) : (
                      <p className="text-muted">快速和大師都解鎖了。</p>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
          {character.spells.length === 0 ? <p className="text-sm text-muted">這張卡還沒有術式。</p> : null}
        </div>
      ) : null}
      {step === "element" ? (
        <ul className="space-y-1">
          {elementChoices(character).map((row) => (
            <li key={row.name}>
              <Choice label={`${row.icon} ${row.name}`} detail={row.hint} disabled={busy} onClick={() => onApply(unlockElement(character, row.name))} />
            </li>
          ))}
        </ul>
      ) : null}
      {step === "spell" ? (
        character.elementProficiency < 20 ? (
          <p className="text-sm text-muted">研究新術法要熟練 20。現在 {character.elementProficiency}。</p>
        ) : (
          <ul className="space-y-1">
            {researchChoices(character).map((spell) => (
              <li key={spell.name}>
                <Choice label={spell.name} detail={spell.desc} disabled={busy} onClick={() => onApply(researchSpell(character, spell.name))} />
              </li>
            ))}
            {researchChoices(character).length === 0 ? <p className="text-sm text-muted">已有元素裡沒有新術法。</p> : null}
          </ul>
        )
      ) : null}
      {step === "intel" ? (
        <div className="grid grid-cols-2 gap-2">
          {["人物", "物品", "勢力", "其他"].map((kindName) => (
            <button
              key={kindName}
              type="button"
              disabled={busy}
              onClick={() => {
                const next = gatherIntel(character, kindName, rollDie(4), knowledge);
                toast(next.message);
                onApply(next.character);
              }}
              className="h-11 rounded-[var(--radius-sm)] border border-border text-sm"
            >
              {kindName}
            </button>
          ))}
          <p className="col-span-2 text-xs text-muted">1d4 + 知識 {knowledge} = 情報點數。</p>
        </div>
      ) : null}
      {step === "craft" ? (
        <div className="space-y-3">
          <p className="text-xs text-muted">知識 {knowledge}。材料費另計。普通物品不用配方，其他可能要知識和設計圖。</p>
          <label className="block text-xs text-subtle">
            標註（可留空）
            <input
              value={craftNote}
              onChange={(event) => setCraftNote(event.target.value)}
              placeholder="例如 瓦倫卡學生證"
              className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
            />
          </label>
          {["普通物品", "藥劑", "科技物品", "術力物品", "特殊物品", "神秘學物品"].map((cat) => {
            const rows = craftRows.filter((row) => row.category === cat);
            if (rows.length === 0) return null;
            return (
              <div key={cat}>
                <p className="kicker">{cat}</p>
                <ul className="mt-1 space-y-1">
                  {rows.map((item) => {
                    const note = craftNote.trim().slice(0, 24);
                    const label = note ? `${item.name}（${note}）` : item.name;
                    const recipe = item.recipe?.trim() ?? "";
                    const owned = !recipe || [...character.items, ...downtime.crafted].some((row) => row.includes(recipe));
                    const locked = (cat !== "普通物品" && knowledge < item.need) || !owned || downtime.cash < item.price;
                    const detail = [
                      item.price ? `材料 ${item.price}` : "不用材料費",
                      cat === "普通物品" ? "普通" : `知識 ${knowledge}/${item.need}`,
                      recipe ? `配方 ${recipe}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <li key={item.id}>
                        <Choice
                          label={item.name}
                          detail={detail}
                          disabled={busy || locked}
                          onClick={() => {
                            const next = craftListed(character, label, item.category, item.need, item.price, recipe);
                            toast(next.message);
                            if (next.character !== character) {
                              setCraftNote("");
                              onApply(next.character);
                            }
                          }}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {catalog.isSuccess && craftRows.length === 0 ? <p className="text-sm text-muted">Crafting 清單是空的。</p> : null}
        </div>
      ) : null}
      {step === "shop" ? (
        <div className="space-y-3">
          <p className="text-xs text-muted">{silverText(downtime.cash)}</p>
          {[...SHOP_CATS, "其他"].map((cat) => {
            const rows = shopRows.filter((item) => (item.category || "其他") === cat);
            if (rows.length === 0) return null;
            return (
              <div key={cat}>
                <p className="kicker">{cat}</p>
                <ul className="mt-1 space-y-1">
                  {rows.map((item) => (
                    <li key={item.id}>
                      <Choice
                        label={item.name}
                        detail={`${item.price} 銀幣`}
                        disabled={busy || downtime.cash < item.price}
                        onClick={() => {
                          const next = buyGoods(character, item.name, item.price);
                          toast(next.message);
                          if (next.character !== character) onApply(next.character);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {catalog.isSuccess && shopRows.length === 0 ? <p className="text-sm text-muted">Shopping 清單是空的。</p> : null}
        </div>
      ) : null}
      {step === "market" ? <Field label="這次交易" value={text} onChange={setText} /> : null}
      {step === "clue" ? (
        <>
          <label className="block text-xs text-subtle">
            用哪條情報
            <select
              value={intelId}
              onChange={(event) => setIntelId(event.target.value)}
              className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
            >
              {downtime.intel.map((row) => (
                <option key={row.id} value={row.title}>
                  {row.title}
                </option>
              ))}
            </select>
          </label>
          <Field label="線索" value={text} onChange={setText} />
          <Field label="內容" value={extra} onChange={setExtra} />
        </>
      ) : null}
      {step === "bond" ? (
        <>
          <p className="text-xs text-subtle">1d4 + 社交 {social}。累積到等級 ×2 就升一級。</p>
          <ul className="space-y-1">
            {character.relationships.map((row, index) => {
              const raw = String(row.level ?? "").trim();
              const level = raw !== "" && Number.isFinite(Number(raw)) ? Number(raw) : 0;
              const need = Math.max(2, level * 2);
              const bank = downtime.bondBank[row.name || String(index)] ?? 0;
              return (
                <li key={`${row.name}-${index}`}>
                  <Choice
                    label={row.name || "未名"}
                    detail={`${row.relation || "關係"} · ${level}級 · ${bank}/${need}`}
                    disabled={busy}
                    onClick={() => {
                      const next = tryRelation(character, index, rollDie(4), social);
                      toast(next.message);
                      onApply(next.character);
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2">
            {(["角色", "勢力"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setKind(item)}
                className={item === kind ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
              >
                {item}
              </button>
            ))}
          </div>
          <Field label="新的名字" value={text} onChange={setText} />
          <Field label="關係" value={extra} onChange={setExtra} />
        </>
      ) : null}
      {step === "story" ? (
        <>
          <Field label="發生了什麼" value={text} onChange={setText} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={known} onChange={(event) => setKnown(event.target.checked)} />
            知道黑市地點
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={access} onChange={(event) => setAccess(event.target.checked)} />
            可以進入黑市
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={rumorFlag} onChange={(event) => setRumorFlag(event.target.checked)} />
            學會謠言
          </label>
          <Field label="重傷，可留空" value={extra} onChange={setExtra} />
        </>
      ) : null}
      {step === "rumor" ? <Field label="謠言內容" value={text} onChange={setText} /> : null}
      {step === "look" ? (
        <ul className="space-y-1">
          <li>
            <Choice label="減肥" detail="頭像體型改瘦" disabled={busy} onClick={() => onApply(setBuild(character, "瘦"))} />
          </li>
          <li>
            <Choice label="增肥" detail="頭像體型改壯" disabled={busy} onClick={() => onApply(setBuild(character, "壯"))} />
          </li>
          {EXTRA_FACES.map((face) => (
            <li key={face}>
              <Choice
                label={`整容 · ${face}`}
                detail={`付 ${surgeryPrice} 銀幣，身上 ${silverText(downtime.cash)}`}
                disabled={busy || downtime.cash < surgeryPrice}
                onClick={() => {
                  const next = payFace(character, face, surgeryPrice);
                  toast(next.message);
                  if (next.character !== character) onApply(next.character);
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {step === "clue" || step === "market" || step === "bond" || step === "story" || step === "rumor" ? (
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => {
            if (step === "clue") onApply(addClue(character, text, extra, intelId));
            if (step === "market") onApply(marketDeal(character, text));
            if (step === "bond") onApply(addRelation(character, { name: text, kind, detail: extra }));
            if (step === "rumor") {
              const know = rollAttrDie(character, "知識");
              const next = spreadRumor(character, text, know.roll);
              toast(next.message);
              onApply(next.character);
            }
            if (step === "story") onApply(addStory(character, text, { known, access, wound: extra, rumor: rumorFlag }));
          }}
          className="h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
        >
          {busy ? "寫入中…" : "確定"}
        </button>
      ) : null}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="kicker">{title}</p>
      <div className="mt-2 space-y-1">{children}</div>
    </div>
  );
}

function Choice({
  label,
  detail,
  disabled,
  onClick,
}: {
  label: string;
  detail: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-baseline justify-between gap-3 rounded-[var(--radius-sm)] border border-border px-3 py-2 text-left disabled:opacity-40"
    >
      <span className="text-sm">{label}</span>
      <span className="shrink-0 text-[11px] text-subtle">{detail}</span>
    </button>
  );
}

function Small({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-9 flex-1 rounded-[var(--radius-sm)] bg-elevated text-xs disabled:opacity-40">
      {label}
    </button>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-xs text-subtle">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg outline-none"
      />
    </label>
  );
}
