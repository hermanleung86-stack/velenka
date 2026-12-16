import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { listOwnersFn, listPlayersFn, setOwnerFn } from "@/lib/sheet/account";
import {
  canonicalCitizenId,
  formatCitizen,
  markLabel,
  parseCitizen,
  shapeUsesMark,
  stratumFor,
  type CitizenShape,
  type StratumRow,
} from "@/lib/sheet/citizen";
import { getRulesFn, listCitizensFn, setCitizenFn, setStrataFn, setStratumSkillsFn } from "@/lib/sheet/rules";
import { SKILL_TONES, type StratumSkill, type StratumSkillBook } from "@/lib/sheet/stratum-skills";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";
const SHAPES: { id: CitizenShape; label: string }[] = [
  { id: "gen", label: "字母＋世代兩位－四位" },
  { id: "research", label: "字母＋研究三位－三位" },
  { id: "martyr", label: "字母＋烈士兩位－四位" },
  { id: "six", label: "字母＋六位" },
  { id: "plain8", label: "八位、沒有字母" },
];

export function StratumDesk() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn() });
  const citizens = useQuery({ queryKey: ["citizens"], queryFn: () => listCitizensFn() });
  const owners = useQuery({ queryKey: ["owners"], queryFn: () => listOwnersFn() });
  const players = useQuery({ queryKey: ["players"], queryFn: () => listPlayersFn() });
  const [rows, setRows] = useState<StratumRow[]>([]);
  const [books, setBooks] = useState<StratumSkillBook[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [handles, setHandles] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!rules.data) return;
    setRows(rules.data.strata.map((row) => ({ ...row })));
    setBooks(rules.data.stratumSkills.map((book) => ({ id: book.id, skills: book.skills.map((skill) => ({ ...skill })) })));
  }, [rules.data]);

  const saveTable = useMutation({
    mutationFn: () => setStrataFn({ data: { rows } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      void queryClient.invalidateQueries({ queryKey: ["citizens"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      toast.success("階層表已保存，公民號碼已按出身重算");
    },
    onError: () => toast.error("階層表沒有保存"),
  });

  const setOne = useMutation({
    mutationFn: (input: { id: string; citizenId: string }) => setCitizenFn({ data: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["citizens"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      toast.success("公民號碼已改");
    },
    onError: () => toast.error("公民號碼格式不對"),
  });

  const setOwner = useMutation({
    mutationFn: (input: { id: string; handle: string }) => setOwnerFn({ data: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["owners"] });
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("角色歸屬已改");
    },
    onError: () => toast.error("用戶ID沒有改成"),
  });

  const saveSkills = useMutation({
    mutationFn: () =>
      setStratumSkillsFn({
        data: {
          books: rows.map((row) => ({
            id: row.id,
            skills: books.find((book) => book.id === row.id)?.skills ?? [],
          })),
        },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      toast.success("階層技能已保存");
    },
    onError: () => toast.error("階層技能沒有保存"),
  });

  function skillsOf(id: string) {
    return books.find((book) => book.id === id)?.skills ?? [];
  }

  function setSkills(id: string, skills: StratumSkill[]) {
    setBooks((prev) => [...prev.filter((book) => book.id !== id), { id, skills }]);
  }

  function patchSkill(id: string, index: number, part: Partial<StratumSkill>) {
    setSkills(
      id,
      skillsOf(id).map((skill, i) => (i === index ? { ...skill, ...part } : skill)),
    );
  }

  function patch(index: number, key: keyof StratumRow, value: string) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  return (
    <FoldSection title="身份" className="mt-6">
      <div>
        <p className="text-sm leading-relaxed text-muted">
          字母取代以前的 V。貴族 a 是世代兩位加四位編號，精英 e 是研究成果三位加三位，軍隊 m 是烈士兩位加四位。平民 c、山民 b、官員 g、執法隊 j 是六位。貧民沒有字母，八位。保存後按出身重算，後面的編號留著。空白的對應詞是沒對上時的預設。
        </p>
      </div>
      <FoldSection title="階層技能" compact defaultOpen>
        <p className="text-sm leading-relaxed text-muted">每個階層一組。背景是出身說明，正、半、負是那一層的技能。可以改字、加、刪，改完按保存。</p>
        {rows.map((row) => {
          const skills = skillsOf(row.id);
          return (
            <FoldSection key={row.id} title={row.label || "未命名階層"} compact defaultOpen={false}>
              {skills.map((skill, index) => (
                <div key={`${row.id}-${index}`} className="rounded-[var(--radius-sm)] border border-border p-2">
                  <div className="grid grid-cols-[4.5rem_1fr] gap-2">
                    <select
                      value={skill.tone}
                      onChange={(event) => patchSkill(row.id, index, { tone: event.target.value as StratumSkill["tone"] })}
                      className={field}
                    >
                      {SKILL_TONES.map((tone) => (
                        <option key={tone} value={tone}>
                          {tone}
                        </option>
                      ))}
                    </select>
                    <input
                      value={skill.name}
                      onChange={(event) => patchSkill(row.id, index, { name: event.target.value })}
                      className={field}
                    />
                  </div>
                  <textarea
                    value={skill.desc}
                    rows={2}
                    onChange={(event) => patchSkill(row.id, index, { desc: event.target.value })}
                    className="mt-2 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm"
                  />
                  <button type="button" onClick={() => setSkills(row.id, skills.filter((_, i) => i !== index))} className="mt-1 text-xs text-muted">
                    刪除
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={skills.length >= 12}
                onClick={() => setSkills(row.id, [...skills, { name: "新技能", desc: "", tone: "正" }])}
                className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs disabled:opacity-40"
              >
                加技能
              </button>
            </FoldSection>
          );
        })}
        <button
          type="button"
          disabled={saveSkills.isPending || rows.length === 0}
          onClick={() => saveSkills.mutate()}
          className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
        >
          保存階層技能
        </button>
      </FoldSection>
      <FoldSection title="階層表" compact defaultOpen={false}>
      <div className="space-y-3">
        {rows.map((row, index) => (
          <div key={`${row.id}-${index}`} className="space-y-2 rounded-[var(--radius-sm)] border border-border p-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-muted">
                階層
                <input value={row.label} onChange={(event) => patch(index, "label", event.target.value)} className={`${field} mt-1`} />
              </label>
              <label className="block text-xs text-muted">
                字母
                <input
                  value={row.letter}
                  disabled={row.shape === "plain8"}
                  onChange={(event) => patch(index, "letter", event.target.value.toLowerCase().replace(/[^a-z]/g, "").slice(0, 1))}
                  className={`${field} mt-1`}
                />
              </label>
            </div>
            <label className="block text-xs text-muted">
              號碼樣子
              <select
                value={row.shape}
                onChange={(event) => patch(index, "shape", event.target.value)}
                className={`${field} mt-1`}
              >
                {SHAPES.map((shape) => (
                  <option key={shape.id} value={shape.id}>
                    {shape.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted">
              對應詞
              <input
                value={row.match}
                placeholder="出身裡出現的字，空白是預設"
                onChange={(event) => patch(index, "match", event.target.value)}
                className={`${field} mt-1`}
              />
            </label>
            <button
              type="button"
              disabled={rows.length <= 1}
              onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
              className="text-xs text-muted disabled:text-subtle"
            >
              移除
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [...prev, { id: `s${Date.now()}`, label: "新階層", letter: "c", shape: "six", match: "新" }])
            }
            className="h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"
          >
            加一列
          </button>
          <button
            type="button"
            disabled={saveTable.isPending || rows.length === 0}
            onClick={() => saveTable.mutate()}
            className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
          >
            保存階層表
          </button>
        </div>
      </div>
      </FoldSection>
      <FoldSection title="個別公民號碼" compact defaultOpen={false}>
      <div>
        <p className="text-sm text-muted">
          可以改世代、研究成果或烈士，也可以整段改寫。角色歸屬在下面選一個已註冊的帳號；留空就用檔名前面那段，例如 amy-01 歸 amy。
        </p>
        <ul className="mt-3 space-y-3">
          {(citizens.data ?? []).map((row) => {
            const strata = rules.data?.strata ?? [];
            const stratum = stratumFor(row.origin, strata);
            const parsed = parseCitizen(row.citizenId);
            const draft = drafts[row.tabId] ?? row.citizenId;
            const mark = marks[row.tabId] ?? String(parsed?.mark ?? (stratum.shape === "gen" ? 1 : 0));
            const owner = handles[row.tabId] ?? owners.data?.find((item) => item.tabId === row.tabId.toLowerCase())?.handle ?? "";
            return (
              <li key={row.tabId} className="rounded-[var(--radius-sm)] border border-border p-3">
                <p className="truncate font-serif">{row.name || row.tabId}</p>
                <p className="truncate text-[11px] text-subtle">
                  {row.origin || "未寫出身"} · {row.tabId} · {stratum.label}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  {shapeUsesMark(stratum.shape) ? (
                    <label className="text-xs text-muted">
                      {markLabel(stratum.shape)}
                      <input
                        value={mark}
                        inputMode="numeric"
                        onChange={(event) => setMarks((prev) => ({ ...prev, [row.tabId]: event.target.value.replace(/\D/g, "").slice(0, 3) }))}
                        className="mt-1 h-9 w-20 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm tabular-nums"
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      const citizenId = formatCitizen(stratum, Number(mark) || 0, parsed?.serial || "1000");
                      setDrafts((prev) => ({ ...prev, [row.tabId]: citizenId }));
                      setOne.mutate({ id: row.tabId, citizenId });
                    }}
                    className="h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-sm"
                  >
                    套用字頭
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    value={draft}
                    aria-label={`${row.name} 公民號碼`}
                    onChange={(event) => setDrafts((prev) => ({ ...prev, [row.tabId]: event.target.value.toLowerCase() }))}
                    className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const citizenId = canonicalCitizenId(draft);
                      if (!citizenId) {
                        toast.error("公民號碼格式不對");
                        return;
                      }
                      setOne.mutate({ id: row.tabId, citizenId });
                    }}
                    className="h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-sm"
                  >
                    確定
                  </button>
                </div>
                <label className="mt-2 block text-xs text-muted">
                  註冊帳號
                  <select
                    value={owner}
                    onChange={(event) => {
                      const next = event.target.value;
                      setHandles((prev) => ({ ...prev, [row.tabId]: next }));
                      setOwner.mutate({ id: row.tabId, handle: next });
                    }}
                    className={`${field} mt-1`}
                  >
                    <option value="">未分配</option>
                    {(players.data ?? []).map((player) => (
                      <option key={player.handle} value={player.handle}>
                        {player.display} · {player.email}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      </FoldSection>
    </FoldSection>
  );
}
