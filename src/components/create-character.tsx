import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { pushFromBrowser, spawnSheetFromBrowser } from "@/lib/sheet/client-sync";
import { applyLifeDefaults, draftSheetUpdates, type CharacterDraft } from "@/lib/sheet/character-draft";
import { ATTR_NAMES, assignmentFits, formatAssignment, parseAssignment, poolFor, remainingValues } from "@/lib/sheet/hp-rules";
import { getCreationFlowFn, setCreationFlowFn, type CreationFlow, type FlowChoice, type FlowStep } from "@/lib/sheet/creation-flow";
import { backgroundSamples } from "@/lib/sheet/bio-samples";
import { readWebhook } from "@/lib/sheet/overlay";
import { readTemplateIdentityFn, importHubSheetFn, sheetExistsFn } from "@/lib/sheet/server";
import { claimOwnSheetFn, getAccountFn, nextSheetFn } from "@/lib/sheet/account";
import { isAdminUnlocked, ADMIN_PIN } from "@/lib/admin-gate";
import { getRulesFn } from "@/lib/sheet/rules";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { attachCreationPortraitsFn, generateCreationLookFn, reviseCreationSurfaceFn } from "@/lib/sheet/creation-portrait";
import { REBUILD_STEPS, rebuildBrief } from "@/lib/sheet/core-rebuild";
import type { Character } from "@/lib/sheet/types";

type RebuildCard = ReturnType<typeof rebuildBrief>;

type Appearance = { skinTone: string; faceType: string; hairColor: string; eyeColor: string };

const EMPTY_APPEARANCE: Appearance = { skinTone: "", faceType: "", hairColor: "", eyeColor: "" };

const SKIN_TONES = ["白皙", "自然", "麥色", "古銅", "深棕", "深色"] as const;
const FACE_TYPES = ["亞洲人", "外國人"] as const;
const HAIR_COLORS = ["黑色", "深啡", "淺啡", "金色", "紅色", "銀灰", "白色", "藍色", "綠色", "粉紅", "紫色"] as const;
const EYE_COLORS = ["黑色", "深啡", "淺啡", "灰色", "藍色", "綠色", "琥珀色", "紅色", "紫色", "金色"] as const;

const APPEARANCE_GROUPS: Array<{ key: keyof Appearance; label: string; options: readonly string[] }> = [
  { key: "skinTone", label: "膚色", options: SKIN_TONES },
  { key: "faceType", label: "臉孔", options: FACE_TYPES },
  { key: "hairColor", label: "髮色", options: HAIR_COLORS },
  { key: "eyeColor", label: "眼睛顏色", options: EYE_COLORS },
];

const JOB: Record<string, string> = {
  術士學生: "學生",
  術士學院: "學生",
  靈探: "靈探",
  黑貓偵探社: "靈探",
  執法隊: "特殊部隊",
  邊防軍: "小隊長",
};

const ORG: Record<string, string> = {
  術士學生: "術士學院",
  靈探: "黑貓偵探社",
  執法隊: "執法隊",
  邊防軍: "邊防軍",
};

function heightCm(raw: string) {
  const text = raw.trim();
  const chi = text.match(/^(\d+)\s*尺\s*(\d+)?\s*寸?$/);
  if (chi) {
    const chiN = Number(chi[1]);
    const cun = Number(chi[2] ?? 0);
    return Math.round(chiN * (100 / 3) + cun * (10 / 3));
  }
  if (/^\d{2,3}$/.test(text)) return Number(text);
  return null;
}

function isMage(answers: Record<string, string>) {
  return answers.series === "術士學生" || answers.series === "術士學院" || answers.caster === "是";
}

function visibleSteps(steps: FlowStep[], answers: Record<string, string>) {
  const mage = isMage(answers);
  const hasSeries = steps.some((item) => item.id === "series");
  const filtered = steps.filter((item) => {
    if (item.id === "sheet" || item.id === "skill2") return false;
    if (item.id === "affiliation" && hasSeries) return false;
    if (item.id === "caster" && (answers.series === "術士學生" || answers.series === "術士學院")) return false;
    if (item.id === "boon" && mage) return false;
    return true;
  });
  const bio = filtered.find((item) => item.id === "bio");
  const rest = filtered.filter((item) => item.id !== "bio");
  if (!bio) return rest;
  let at = rest.findIndex((item) => item.id === "series");
  if (at < 0) return [...rest, bio];
  at += 1;
  while (at < rest.length && (rest[at]?.id === "caster" || rest[at]?.id === "boon")) at += 1;
  rest.splice(at, 0, bio);
  return rest;
}

function takenFor(id: string, answers: Record<string, string>) {
  const taken = new Set<string>();
  if (id === "attr2" || id === "attr3") taken.add(answers.attr1 ?? "");
  if (id === "attr3") taken.add(answers.attr2 ?? "");
  if (id === "skill1" || id === "weak") {
    taken.add(answers.skill1 ?? "");
    taken.add(answers.skill2 ?? "");
  }
  if (id === "skill1") taken.clear();
  taken.delete("");
  return taken;
}

function splitPicks(value: string) {
  return value.split("，").map((item) => item.trim()).filter(Boolean);
}

function displayName(answers: Record<string, string>) {
  const given = (answers.name ?? "").trim();
  const surname = (answers.surname ?? "").trim();
  const alias = (answers.alias ?? "").trim();
  const full = `${surname}${given}`;
  return alias ? `${full}（${alias}）` : full;
}

async function waitForSheet(name: string) {
  for (let i = 0; i < 8; i += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 2000));
    try {
      if (await sheetExistsFn({ data: { name } }).then((found) => found.ok)) return true;
    } catch {
      /* keep waiting */
    }
  }
  return false;
}

export function CreateCharacter({ onDone, rebuild }: { onDone?: () => void; rebuild?: RebuildCard }) {
  const queryClient = useQueryClient();
  const { user, isPending } = useCurrentUserState();
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccountFn(), enabled: Boolean(user) });
  const flow = useQuery({ queryKey: ["creation-flow"], queryFn: () => getCreationFlowFn() });
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn(), staleTime: 15_000 });
  const [copy, setCopy] = useState<CreationFlow | null>(null);
  const [clerk, setClerk] = useState(false);
  const editingCopy = !rebuild && clerk && Boolean(rules.data?.gmEdit);
  const live = copy ?? flow.data;
  const steps = live?.steps ?? [];
  const [at, setAt] = useState(0);
  const [review, setReview] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (!rebuild) return initial;
    initial.caster = rebuild.caster;
    return initial;
  });
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState("");
  const [surfaceNote, setSurfaceNote] = useState("");
  const [surfaceUsed, setSurfaceUsed] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(EMPTY_APPEARANCE);
  useEffect(() => {
    setClerk(isAdminUnlocked());
  }, []);
  useEffect(() => {
    if (flow.data) setCopy(flow.data);
  }, [flow.data]);
  const numbered = useQuery({
    queryKey: ["next-sheet", account.data?.handle],
    queryFn: () => nextSheetFn(),
    enabled: !rebuild && review && Boolean(account.data?.handle),
  });
  const progress = useJobProgress(busy);
  const saveCopy = useMutation({
    mutationFn: () =>
      setCreationFlowFn({
        data: { intro: (copy ?? flow.data)?.intro ?? "", portrait: false, steps: (copy ?? flow.data)?.steps ?? [] },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["creation-flow"], next);
      setCopy(next);
      toast.success("這頁文字已保存");
    },
    onError: () => toast.error("沒有保存"),
  });
  const shown = rebuild ? REBUILD_STEPS.map((id) => steps.find((item) => item.id === id)).filter((item) => item != null) : visibleSteps(steps, answers);
  const index = shown.length === 0 ? 0 : Math.min(at, shown.length - 1);
  const step = shown[index];
  const value = step ? answers[step.id] ?? "" : "";

  function pick(next: string) {
    if (!step) return;
    setAnswers((current) => {
      const updated = { ...current, [step.id]: next };
      if (step.id === "series") {
        if (next === "術士學生" || next === "術士學院") updated.caster = "是";
        else if (current.series === "術士學生" || current.series === "術士學院") updated.caster = "";
      }
      if (step.id === "series" || step.id === "caster") {
        const mage = isMage(updated);
        if (!assignmentFits(parseAssignment(updated.attrs ?? ""), mage)) updated.attrs = "";
      }
      return updated;
    });
  }

  function toggleLimited(key: string, label: string, max: number) {
    setAnswers((current) => {
      const picked = splitPicks(current[key] ?? "");
      const next = picked.includes(label) ? picked.filter((item) => item !== label) : picked.length >= max ? picked : [...picked, label];
      const updated = { ...current, [key]: next.join("，") };
      if (key === "skills") {
        updated.skill1 = next[0] ?? "";
        updated.skill2 = next[1] ?? "";
      }
      return updated;
    });
  }

  async function create() {
    setBusy(true);
    try {
      if (rebuild) {
        const scores = parseAssignment(answers.attrs ?? "");
        if (!assignmentFits(scores, rebuild.caster === "是")) {
          toast.error("六項能力要剛好用完這組數字");
          return;
        }
        await commitCoreRebuildFn({
          data: {
            id: rebuild.tabId,
            scores: {
              體術: scores.體術 ?? 0,
              靈巧: scores.靈巧 ?? 0,
              感知: scores.感知 ?? 0,
              社交: scores.社交 ?? 0,
              知識: scores.知識 ?? 0,
              精神: scores.精神 ?? 0,
            },
            skill1: (answers.skill1 ?? "").trim(),
            skill2: (answers.skill2 ?? "").trim(),
            weak: (answers.weak ?? "").trim(),
          },
        });
        void queryClient.invalidateQueries({ queryKey: ["character", rebuild.tabId] });
        toast.success("檔案已更新");
        onDone?.();
        return;
      }
      const name = displayName(answers);
      if (!(answers.name ?? "").trim()) {
        toast.error("請輸入名字");
        return;
      }
      const cm = heightCm(answers.height ?? "");
      if (cm == null || cm < 145 || cm > 185) {
        toast.error("身高要在 145 到 185 厘米之間");
        return;
      }
      const numberedSheet = await nextSheetFn();
      const sheet = numberedSheet.sheet;
      const series = answers.series || answers.affiliation || "";
      let occupation = JOB[series] || "";
      let affiliation = ORG[series] || series;
      if (!occupation || !affiliation) {
        try {
          const tmpl = await readTemplateIdentityFn();
          if (!occupation) occupation = tmpl.occupation;
          if (!affiliation) affiliation = tmpl.affiliation;
        } catch {
          /* still try */
        }
      }
      const mage = isMage(answers);
      const scores = parseAssignment(answers.attrs ?? "");
      if (!assignmentFits(scores, mage)) {
        toast.error("六項能力要剛好用完這組數字");
        setBusy(false);
        return;
      }
      const personality = splitPicks(answers.traits ?? "").map((item) => (item === "其他" ? (answers.traitNote ?? "").trim() : item));
      const draft: CharacterDraft = applyLifeDefaults({
        sheetName: sheet,
        name,
        gender: answers.gender ?? "",
        age: "",
        height: `${cm}cm`,
        physique: answers.physique === "其他" ? (answers.physiqueNote ?? "").trim() : (answers.physique ?? ""),
        origin: answers.origin ?? "",
        alignment: answers.alignment ?? "",
        legality: answers.legality ?? "",
        occupation,
        affiliation,
        wealth: "",
        bio: answers.bio ?? "",
        traits: [...(mage ? [] : [answers.boon ?? ""]), ...personality].map((item) => item.trim()).filter(Boolean).slice(0, 4),
        attributes: [...ATTR_NAMES],
        attributeScores: scores,
        bestSkills: [answers.skill1, answers.skill2].map((item) => item?.trim() ?? "").filter(Boolean),
        worstSkill: (answers.weak ?? "").trim(),
      });
      const updates = draftSheetUpdates(draft);
      const result = await spawnSheetFromBrowser(readWebhook(), {
        name: draft.sheetName,
        updates,
        attributes: draft.attributes,
        attributeScores: scores,
        bestSkills: draft.bestSkills,
        worstSkill: draft.worstSkill,
      });
      if (!result.ok && result.error !== "SENT") {
        toast.error(result.detail || "沒有生成角色卡");
        return;
      }
      if (!result.ok) {
        toast("已送出，正在等新分頁…");
        const found = await waitForSheet(draft.sheetName);
        if (!found) {
          toast.error("新分頁還沒出現。請確認設定裡的腳本已新增部署。");
          return;
        }
        const written = await pushFromBrowser(readWebhook(), draft.sheetName, updates);
        if (!written.ok) {
          toast.error(`分頁 ${draft.sheetName} 已出現，但資料沒寫完。`);
          return;
        }
      }
      try {
        const added = await importHubSheetFn({ data: { name: draft.sheetName, hpRules: "batch1", attributeScores: scores } });
        await claimOwnSheetFn({ data: { id: draft.sheetName } }).catch(() => undefined);
        void queryClient.invalidateQueries({ queryKey: ["roster"] });
        void queryClient.invalidateQueries({ queryKey: ["account"] });
        toast.success(`已建立 ${added.name || draft.sheetName}`);
      } catch {
        toast.success(`分頁 ${draft.sheetName} 已建立。主頁名冊稍後會出現。`);
      }
      if (look) {
        try {
          await attachCreationPortraitsFn({ data: { id: draft.sheetName, body: look } });
        } catch {
          toast.error("角色已建立，但人物圖沒有存上。");
        }
      }
      setAnswers({});
      setAt(0);
      setReview(false);
      setLook("");
      setSurfaceNote("");
      setSurfaceUsed(false);
      setAppearance(EMPTY_APPEARANCE);
      onDone?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有建立");
    } finally {
      setBusy(false);
    }
  }

  async function beginLook() {
    const missing = APPEARANCE_GROUPS.filter((group) => !appearance[group.key]).map((group) => group.label);
    if (missing.length) {
      toast.error(`生成前請先選擇：${missing.join("、")}。四項都選好才能生成人物。`);
      return;
    }
    setBusy(true);
    try {
      const result = await generateCreationLookFn({
        data: {
          gender: answers.gender ?? "",
          origin: answers.origin ?? "",
          series: answers.series ?? "",
          height: answers.height ?? "",
          physique: answers.physique === "其他" ? (answers.physiqueNote ?? "").trim() : (answers.physique ?? ""),
          age: answers.age ?? "",
          kind: isMage(answers) ? "術士" : "普通",
          school: answers.school ?? "",
          profession: answers.profession ?? answers.occupation ?? "",
          // beginLook() has already checked all four are chosen from these lists.
          skinTone: appearance.skinTone as (typeof SKIN_TONES)[number],
          faceType: appearance.faceType as (typeof FACE_TYPES)[number],
          hairColor: appearance.hairColor as (typeof HAIR_COLORS)[number],
          eyeColor: appearance.eyeColor as (typeof EYE_COLORS)[number],
        },
      });
      setLook(result.image);
      setSurfaceNote("");
      setSurfaceUsed(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "人物沒有生成");
    } finally {
      setBusy(false);
    }
  }

  async function reviseSurface() {
    const note = surfaceNote.trim();
    if (!look || surfaceUsed || !note) return;
    setBusy(true);
    try {
      const result = await reviseCreationSurfaceFn({ data: { image: look, note } });
      setLook(result.image);
      setSurfaceUsed(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有改成");
    } finally {
      setBusy(false);
    }
  }

  if (isPending) return <p className="mt-4 text-sm text-muted">正在確認登入…</p>;
  if (!user) {
    return (
      <div className="mt-2">
        <p className="kicker">{rebuild ? "市民檔案更新" : "新市民"}</p>
        <h2 className="mt-1 font-serif text-2xl leading-tight">{rebuild ? "市民檔案更新" : "創建角色"}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{rebuild ? "要先登入帳號，才能更新這份市民檔案。" : "要先登入帳號，才能創建角色。"}</p>
        <Link to="/lobby" search={{ create: true }} className="mt-4 inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          登入／註冊
        </Link>
      </div>
    );
  }
  if (account.isPending) return <p className="mt-4 text-sm text-muted">正在確認帳號…</p>;
  if (!rebuild && !account.data?.handle) {
    return (
      <div className="mt-2">
        <p className="kicker">新市民</p>
        <h2 className="mt-1 font-serif text-2xl leading-tight">創建角色</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">這個登入還沒有用戶ID。選定之後，新角色會排成那個 ID 的下一號。</p>
        <Link to="/lobby" search={{ create: true }} className="mt-4 inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          去選定用戶ID
        </Link>
      </div>
    );
  }
  if (flow.isPending) return <p className="mt-4 text-sm text-muted">正在讀取創建流程…</p>;
  if (!step || !live || (rebuild && shown.length !== REBUILD_STEPS.length)) return <p className="mt-4 text-sm text-muted">創建流程是空的。</p>;

  const taken = takenFor(step.id, answers);
  const choices = (step.kind === "choice" ? step.choices : [])
    .filter((item) => !taken.has(item.label))
    .filter((item) => step.id !== "gender" || item.label === "男" || item.label === "女")
    .filter((item) => step.id !== "alignment" || item.label === "善良" || item.label === "中立" || item.label === "邪惡")
    .filter((item) => item.label !== "反社會" && item.label !== "背叛");
  const traitPicks = splitPicks(answers.traits ?? "");
  const skillPicks = [answers.skill1, answers.skill2].map((item) => item?.trim() ?? "").filter(Boolean);
  const cm = heightCm(answers.height ?? "");
  const traitNoteOk = !traitPicks.includes("其他") || ((answers.traitNote ?? "").trim().length === 2 && answers.traitNote?.trim() !== "背叛");
  const ready =
    step.id === "name"
      ? Boolean((answers.name ?? "").trim())
      : step.id === "height"
        ? cm != null && cm >= 145 && cm <= 185
        : step.id === "physique"
          ? Boolean(answers.physique) && (answers.physique !== "其他" || Boolean(answers.physiqueNote?.trim()))
          : step.id === "traits"
            ? traitPicks.length === 2 && traitNoteOk
            : step.id === "attrs"
              ? assignmentFits(parseAssignment(answers.attrs ?? ""), isMage(answers))
              : step.id === "skill1"
              ? skillPicks.length === 2
              : Boolean(value.trim()) && (!rebuild || !taken.has(value));
  function patchStep(id: string, part: Partial<FlowStep>) {
    setCopy((current) => {
      const base = current ?? flow.data;
      if (!base) return current;
      return { ...base, steps: base.steps.map((item) => (item.id === id ? { ...item, ...part } : item)) };
    });
  }
  function patchChoice(id: string, choiceIndex: number, part: Partial<FlowChoice>) {
    setCopy((current) => {
      const base = current ?? flow.data;
      if (!base) return current;
      return {
        ...base,
        steps: base.steps.map((item) => {
          if (item.id !== id) return item;
          return {
            ...item,
            choices: item.choices.map((choice, index) => (index === choiceIndex ? { ...choice, ...part } : choice)),
          };
        }),
      };
    });
  }
  const samples = step.id === "bio" ? backgroundSamples(answers.origin ?? "", answers.series ?? "") : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="shrink-0">
      <p className="kicker">{rebuild ? "市民檔案更新" : "新市民"}</p>
      <h2 className="mt-1 font-serif text-2xl leading-tight">{rebuild ? "市民檔案更新" : "創建角色"}</h2>
      {rebuild ? (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          編號 {rebuild.tabId} 不變。系列：{rebuild.series}。術系：{rebuild.element || "沒有"}。
          {rebuild.caster === "是" ? "術士，六項是 4、3、3、2、2、1。" : "普通人，六項是 5、4、3、3、2、1。"}
          舊能力只供參考，不能沿用：{rebuild.priorAttrs}。確認前不會改掉舊檔。
        </p>
      ) : editingCopy ? (
        <label className="mt-2 block text-xs text-muted">
          開頭說明
          <textarea
            value={live.intro}
            rows={2}
            onChange={(event) => setCopy({ ...live, intro: event.target.value })}
            className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm text-fg outline-none"
          />
        </label>
      ) : live.intro ? (
        <p className="mt-2 text-sm leading-relaxed text-muted">{live.intro}</p>
      ) : null}
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-elevated">
        <div className="h-full bg-fg" style={{ width: `${((review ? shown.length : index) / shown.length) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs tabular-nums text-subtle">{review ? "確認" : `${index + 1} / ${shown.length}`}</p>
      </div>
      {look ? (
        <article className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            <h3 className="font-serif text-xl leading-tight">人物</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">正常站姿，衣服按階層。看完之後可以改一次，只限五官、髮型、膚色、疤痕。衣服和姿勢不會改。</p>
            <img src={look} alt="新人物全身" className="mx-auto mt-3 max-h-[52dvh] w-auto max-w-full object-contain" />
            {surfaceUsed ? (
              <p className="mt-3 text-sm text-muted">已經改過一次。</p>
            ) : (
              <label className="mt-3 block text-xs text-muted">
                要改的表面特徵
                <textarea
                  value={surfaceNote}
                  onChange={(event) => setSurfaceNote(event.target.value.slice(0, 200))}
                  rows={3}
                  placeholder="例如：短黑髮、膚色深一點、左眉有一道疤"
                  className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm text-fg outline-none"
                />
              </label>
            )}
          </div>
          <div className="flex shrink-0 gap-2 border-t border-border p-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setLook("");
                setSurfaceNote("");
                setSurfaceUsed(false);
              }}
              className="h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-40"
            >
              返回
            </button>
            {surfaceUsed ? null : (
              <button type="button" disabled={busy || !surfaceNote.trim()} onClick={() => void reviseSurface()} className="h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-40">
                改一次
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => void create()} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">
              用這張建立
            </button>
          </div>
        </article>
      ) : review ? (
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!rebuild && numbered.data?.sheet ? <p className="text-sm text-muted">檔案編號會是 {numbered.data.sheet}，排在你的帳號後面。</p> : null}
          <Review steps={shown} answers={answers} busy={busy} nextLabel={rebuild ? "確認更新" : "生成人物"} onBack={() => setReview(false)} onNext={() => void (rebuild ? create() : beginLook())}>
            {!rebuild ? <AppearancePicker appearance={appearance} onPick={(key, value) => setAppearance((current) => ({ ...current, [key]: value }))} /> : null}
          </Review>
        </div>
      ) : (
        <article className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {editingCopy ? (
            <CopyFields
              step={step}
              saving={saveCopy.isPending}
              onStep={(part) => patchStep(step.id, part)}
              onChoice={(choiceIndex, part) => patchChoice(step.id, choiceIndex, part)}
              onAdd={() => patchStep(step.id, { choices: [...step.choices, { label: "新選項", explain: "" }] })}
              onRemove={(choiceIndex) => patchStep(step.id, { choices: step.choices.filter((_, index) => index !== choiceIndex) })}
              onSave={() => saveCopy.mutate()}
            />
          ) : (
            <>
              <h3 className="font-serif text-xl leading-tight">{step.title}</h3>
              {step.explain ? <p className="mt-2 text-sm leading-relaxed">{step.explain}</p> : null}
            </>
          )}
          {step.id === "name" ? (
            <div className="mt-4 space-y-2">
              <Field label="名字" required value={answers.name ?? ""} placeholder="請輸入名字" onChange={(next) => pick(next)} />
              <Field label="姓氏" value={answers.surname ?? ""} placeholder="請輸入姓氏" onChange={(next) => setAnswers((current) => ({ ...current, surname: next }))} />
              <Field label="花名" value={answers.alias ?? ""} placeholder="請輸入花名" onChange={(next) => setAnswers((current) => ({ ...current, alias: next }))} />
            </div>
          ) : step.id === "height" ? (
            <div className="mt-4">
              <input
                value={answers.height ?? ""}
                onChange={(event) => pick(event.target.value.replace(/[^\d尺寸]/g, "").slice(0, 8))}
                placeholder="請輸入厘米或幾尺幾"
                className="h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
              />
              <p className="mt-2 text-xs text-muted">填厘米，或填幾尺幾。5尺3 會變成 177 cm。範圍 145 到 185。</p>
              {answers.height ? (
                <p className={cm != null && cm >= 145 && cm <= 185 ? "mt-1 text-sm" : "mt-1 text-sm text-hp"}>
                  {cm == null ? "請輸入厘米，或像 5尺3 這樣填" : `${cm} cm`}
                </p>
              ) : null}
            </div>
          ) : step.id === "traits" ? (
            <TraitGrid
              choices={choices}
              picked={traitPicks}
              note={answers.traitNote ?? ""}
              onToggle={(label) => toggleLimited("traits", label, 2)}
              onNote={(next) => setAnswers((current) => ({ ...current, traitNote: next }))}
            />
          ) : step.id === "attrs" ? (
            <>
              {rebuild ? <p className="mt-4 text-sm text-muted">舊六項只供參考：{rebuild.priorAttrs}</p> : null}
              <AttributeAssign mage={isMage(answers)} raw={answers.attrs ?? ""} onChange={(next) => setAnswers((current) => ({ ...current, attrs: next }))} />
            </>
          ) : step.id === "skill1" || step.id === "weak" ? (
            <div className="mt-4">
              <p className="text-xs text-muted">{step.id === "skill1" ? "請選擇兩個" : "請選擇一個"}</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {(step.id === "skill1" ? choices : choices).map((item) => {
                  const on = step.id === "skill1" ? skillPicks.includes(item.label) : value === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => (step.id === "skill1" ? toggleLimited("skills", item.label, 2) : pick(item.label))}
                      className={on ? "rounded-[var(--radius-sm)] border border-fg bg-elevated px-2 py-2 text-left text-sm leading-snug" : "rounded-[var(--radius-sm)] border border-border px-2 py-2 text-left text-sm leading-snug"}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {step.id === "skill1" ? <p className="mt-2 text-xs text-muted">已選 {skillPicks.length} / 2</p> : null}
            </div>
          ) : step.id === "bio" ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-muted">請輸入背景。下面三段按階層和系列寫，只是參考。</p>
              {samples.map((sample, sampleIndex) => (
                <button
                  key={sampleIndex}
                  type="button"
                  onClick={() => pick(sample)}
                  className="block w-full rounded-[var(--radius-sm)] border border-border px-3 py-2 text-left text-xs leading-relaxed text-muted"
                >
                  {sample}
                </button>
              ))}
              <textarea
                value={value}
                onChange={(event) => pick(event.target.value)}
                rows={6}
                placeholder="請輸入背景"
                className="w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm outline-none"
              />
            </div>
          ) : step.id === "physique" ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <p className="text-xs text-muted sm:col-span-2">請選擇一個</p>
              {choices.map((item) => (
                <ChoiceButton key={item.label} item={item} on={value === item.label} onPick={() => pick(item.label)} />
              ))}
              {value === "其他" ? (
                <input
                  value={answers.physiqueNote ?? ""}
                  onChange={(event) => setAnswers((current) => ({ ...current, physiqueNote: event.target.value }))}
                  placeholder="請輸入體型"
                  className="col-span-full h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
                />
              ) : null}
            </div>
          ) : step.kind === "text" ? (
            <input
              value={value}
              onChange={(event) => pick(event.target.value)}
              placeholder={`請輸入${step.title}`}
              className="mt-4 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none ring-accent focus:ring-1"
            />
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <p className="text-xs text-muted sm:col-span-2">請選擇一個</p>
              {choices.map((item) => (
                <ChoiceButton key={item.label} item={item} on={value === item.label} onPick={() => pick(item.label)} />
              ))}
            </div>
          )}
          </div>
          <div className="flex shrink-0 gap-2 border-t border-border p-3">
            <button type="button" disabled={index === 0} onClick={() => setAt(Math.max(0, index - 1))} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-40">
              上一題
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                if (index >= shown.length - 1) setReview(true);
                else setAt(index + 1);
              }}
              className="h-11 flex-1 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40"
            >
              {index >= shown.length - 1 ? "看一遍" : "下一題"}
            </button>
          </div>
        </article>
      )}
      {busy ? (
        <div className="mt-3">
          <JobBar label={rebuild ? "更新檔案" : "建立角色卡"} value={progress} />
        </div>
      ) : null}
    </div>
  );
}

export function CitizenRebuild({ character, onDone }: { character: Character; onDone: () => void }) {
  const { user, isPending } = useCurrentUserState();
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccountFn(), enabled: Boolean(user) });
  if (isPending || (user && account.isPending)) return <p className="mt-4 text-sm text-muted">正在確認登入…</p>;
  if (!user) {
    return (
      <div className="mt-2">
        <p className="kicker">市民檔案更新</p>
        <h2 className="mt-1 font-serif text-2xl leading-tight">市民檔案更新</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">要先登入帳號，才能更新這份市民檔案。完成前不能使用角色卡。</p>
        <Link to="/lobby" search={{}} className="mt-4 inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          登入／註冊
        </Link>
      </div>
    );
  }
  const mine = (account.data?.owned ?? []).some((id) => id.toLowerCase() === character.tabId.toLowerCase());
  if (!mine) {
    return (
      <div className="mt-2">
        <p className="kicker">市民檔案更新</p>
        <h2 className="mt-1 font-serif text-2xl leading-tight">這份檔案要更新</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">請用角色主人的帳號登入後完成。完成前不能使用角色卡。</p>
      </div>
    );
  }
  return <CreateCharacter key={character.tabId} rebuild={rebuildBrief(character)} onDone={onDone} />;
}

function CopyFields({
  step,
  saving,
  onStep,
  onChoice,
  onAdd,
  onRemove,
  onSave,
}: {
  step: FlowStep;
  saving: boolean;
  onStep: (part: Partial<FlowStep>) => void;
  onChoice: (index: number, part: Partial<FlowChoice>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onSave: () => void;
}) {
  const box = "mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm text-fg outline-none";
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">GM 修改這頁文字。保存後玩家才會看到。</p>
      <label className="block text-xs text-muted">
        題目
        <input value={step.title} onChange={(event) => onStep({ title: event.target.value })} className={`${box} h-10`} />
      </label>
      <label className="block text-xs text-muted">
        說明
        <textarea value={step.explain} rows={3} onChange={(event) => onStep({ explain: event.target.value })} className={box} />
      </label>
      <label className="block text-xs text-muted">
        提示
        <input value={step.example} onChange={(event) => onStep({ example: event.target.value })} className={`${box} h-10`} />
      </label>
      {step.kind === "choice"
        ? step.choices.map((choice, index) => (
            <div key={`${step.id}-${index}`} className="rounded-[var(--radius-sm)] border border-border p-2">
              <label className="block text-[11px] text-muted">
                選項
                <input value={choice.label} onChange={(event) => onChoice(index, { label: event.target.value })} className={`${box} h-9`} />
              </label>
              <label className="mt-2 block text-[11px] text-muted">
                這個選項是什麼
                <textarea value={choice.explain} rows={2} onChange={(event) => onChoice(index, { explain: event.target.value })} className={box} />
              </label>
              <button type="button" onClick={() => onRemove(index)} className="mt-2 text-xs text-muted">
                移除這個選項
              </button>
            </div>
          ))
        : null}
      {step.kind === "choice" ? (
        <button type="button" onClick={onAdd} className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs">
          加選項
        </button>
      ) : null}
      <button type="button" disabled={saving} onClick={onSave} className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">
        {saving ? "保存中" : "保存這頁文字"}
      </button>
    </div>
  );
}

function Field({
  label,
  required,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  required?: boolean;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-xs text-muted">
      {label}
      {required ? "（必須）" : ""}
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm text-fg outline-none" />
    </label>
  );
}

function ChoiceButton({ item, on, onPick }: { item: FlowChoice; on: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className={on ? "block w-full rounded-[var(--radius-sm)] border border-fg bg-elevated px-3 py-2 text-left" : "block w-full rounded-[var(--radius-sm)] border border-border px-3 py-2 text-left"}>
      <span className="block text-sm">{item.label}</span>
      {item.explain ? <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.explain}</span> : null}
    </button>
  );
}

function TraitGrid({
  choices,
  picked,
  note,
  onToggle,
  onNote,
}: {
  choices: FlowChoice[];
  picked: string[];
  note: string;
  onToggle: (label: string) => void;
  onNote: (value: string) => void;
}) {
  const good = choices.filter((item) => item.explain.startsWith("正面"));
  const bad = choices.filter((item) => item.explain.startsWith("負面"));
  const other = choices.find((item) => item.label === "其他");
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <section>
        <p className="mb-2 text-xs text-muted">正面</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {good.map((item) => (
            <TraitChip key={item.label} label={item.label} on={picked.includes(item.label)} onToggle={() => onToggle(item.label)} />
          ))}
        </div>
      </section>
      <section>
        <p className="mb-2 text-xs text-muted">負面</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {bad.map((item) => (
            <TraitChip key={item.label} label={item.label} on={picked.includes(item.label)} onToggle={() => onToggle(item.label)} />
          ))}
        </div>
      </section>
      {other ? (
        <div className="md:col-span-2">
          <TraitChip label="其他" on={picked.includes("其他")} onToggle={() => onToggle("其他")} />
          {picked.includes("其他") ? (
            <input
              value={note}
              onChange={(event) => onNote(Array.from(event.target.value.replace(/\s/g, "")).slice(0, 2).join(""))}
              placeholder="請輸入兩個字"
              className="mt-2 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
            />
          ) : null}
        </div>
      ) : null}
      <p className="text-xs text-muted md:col-span-2">已選 {picked.length} / 2。正面、負面都可以選。</p>
    </div>
  );
}

function AttributeAssign({ mage, raw, onChange }: { mage: boolean; raw: string; onChange: (next: string) => void }) {
  const scores = parseAssignment(raw);
  const pool = poolFor(mage);
  return (
    <div className="mt-4 space-y-3">
      <p className="text-xs text-muted">這組數字是 {pool.join("、")}。每個數字用一次。</p>
      {ATTR_NAMES.map((name) => {
        const options = remainingValues(mage, scores, name);
        const current = scores[name];
        const picked = options.findIndex((value) => value === current);
        return (
          <div key={name}>
            <p className="text-xs text-muted">{name}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {options.map((value, index) => {
                const on = index === picked;
                return (
                  <button
                    key={`${name}-${value}-${index}`}
                    type="button"
                    onClick={() => onChange(formatAssignment({ ...scores, [name]: value }))}
                    className={on ? "h-10 min-w-10 rounded-[var(--radius-sm)] border border-fg bg-elevated px-3 text-sm" : "h-10 min-w-10 rounded-[var(--radius-sm)] border border-border px-3 text-sm"}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AppearancePicker({ appearance, onPick }: { appearance: Appearance; onPick: (key: keyof Appearance, value: string) => void }) {
  return (
    <div className="mt-5 border-t border-border pt-4">
      <h4 className="font-serif text-lg">生成前請選擇外貌</h4>
      <p className="mt-1 text-sm leading-relaxed text-muted">四項都必須選擇，人物會按你選擇的膚色、臉孔、髮色和眼睛顏色生成。</p>
      {APPEARANCE_GROUPS.map((group) => (
        <div key={group.key} className="mt-4">
          <p className="text-xs text-muted">{group.label}（必須）</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {group.options.map((option) => {
              const on = appearance[group.key] === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(group.key, option)}
                  className={on ? "min-h-11 rounded-[var(--radius-sm)] border border-accent bg-elevated px-3 py-2 text-sm font-semibold ring-1 ring-accent" : "min-h-11 rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm"}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function TraitChip({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className={on ? "min-h-11 rounded-[var(--radius-sm)] border border-fg bg-elevated px-2 py-2 text-center text-sm" : "min-h-11 rounded-[var(--radius-sm)] border border-border px-2 py-2 text-center text-sm"}>
      {label}
    </button>
  );
}

function shownAnswer(id: string, answers: Record<string, string>) {
  if (id === "name") return displayName(answers) || "—";
  if (id === "height") {
    const cm = heightCm(answers.height ?? "");
    return cm == null ? "—" : `${cm}cm`;
  }
  if (id === "physique" && answers.physique === "其他") return answers.physiqueNote?.trim() || "—";
  if (id === "traits") {
    return splitPicks(answers.traits ?? "")
      .map((item) => (item === "其他" ? answers.traitNote?.trim() || "其他" : item))
      .join("，") || "—";
  }
  if (id === "skill1") return [answers.skill1, answers.skill2].filter(Boolean).join("，") || "—";
  if (id === "attrs") {
    const scores = parseAssignment(answers.attrs ?? "");
    return ATTR_NAMES.map((name) => `${name} ${scores[name] ?? "—"}`).join("，");
  }
  return answers[id]?.trim() || "—";
}

function Review({
  steps,
  answers,
  busy,
  nextLabel,
  onBack,
  onNext,
  children,
}: {
  steps: FlowStep[];
  answers: Record<string, string>;
  busy: boolean;
  nextLabel: string;
  onBack: () => void;
  onNext: () => void;
  children?: ReactNode;
}) {
  return (
    <article className="mt-3 rounded-[var(--radius-lg)] border border-border bg-surface p-4">
      <h3 className="font-serif text-xl">確認</h3>
      <ul className="mt-3 space-y-2">
        {steps.map((item) => (
          <li key={item.id} className="text-sm leading-snug">
            <span className="text-muted">{item.title}</span>
            <span className="mt-0.5 block">{shownAnswer(item.id, answers)}</span>
          </li>
        ))}
      </ul>
      {children}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onBack} className="h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">
          返回修改
        </button>
        <button type="button" disabled={busy} onClick={onNext} className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">
          {nextLabel}
        </button>
      </div>
    </article>
  );
}

