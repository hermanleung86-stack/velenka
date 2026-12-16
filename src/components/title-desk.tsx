import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { deleteTitleFn, grantTitlesFn, listTitlesFn, saveTitleFn } from "@/lib/sheet/titles";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

export function TitleDesk() {
  const queryClient = useQueryClient();
  const board = useQuery({ queryKey: ["titles"], queryFn: () => listTitlesFn() });
  const [name, setName] = useState("");
  const [grant, setGrant] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const titles = board.data?.titles ?? [];
  const people = board.data?.people ?? [];
  const chosen = grant || titles[0]?.name || "";
  const needle = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      people.filter((row) => {
        if (!needle) return true;
        return (
          row.name.toLowerCase().includes(needle) ||
          row.tabId.toLowerCase().includes(needle) ||
          row.citizenId.toLowerCase().includes(needle)
        );
      }),
    [people, needle],
  );

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["titles"] });
    void queryClient.invalidateQueries({ queryKey: ["character"] });
  }

  const save = useMutation({
    mutationFn: (input: { id?: string; name: string }) => saveTitleFn({ data: input }),
    onSuccess: () => {
      setName("");
      refresh();
      toast.success("稱號已保存");
    },
    onError: () => toast.error("保存失敗"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteTitleFn({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("已刪除稱號");
    },
  });
  const give = useMutation({
    mutationFn: () => grantTitlesFn({ data: { title: chosen, ids: picked } }),
    onSuccess: (result) => {
      setPicked([]);
      refresh();
      toast.success(result.granted ? `已給 ${result.granted} 人` : "這些人已經有這個稱號");
    },
    onError: () => toast.error("沒有給出"),
  });

  return (
    <FoldSection title="稱號" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        稱號要解鎖才會出現在角色卡。一張卡最多佩戴 3 個。這裡的舊詞不會自動發給任何人。
      </p>
      <FoldSection title="稱號表" compact defaultOpen={false}>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          save.mutate({ name: name.trim() });
        }}
      >
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="新稱號" className={field} />
        <button type="submit" className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          新增
        </button>
      </form>
      <ul className="space-y-2">
        {titles.map((row) => (
          <li key={row.id} className="flex gap-2">
            <input
              defaultValue={row.name}
              aria-label={`稱號 ${row.name}`}
              onBlur={(event) => {
                const next = event.target.value.trim();
                if (!next || next === row.name) return;
                save.mutate({ id: row.id, name: next });
              }}
              className={field}
            />
            <button type="button" onClick={() => remove.mutate(row.id)} className="h-9 shrink-0 px-2 text-xs text-muted">
              刪除
            </button>
          </li>
        ))}
      </ul>
      </FoldSection>
      <FoldSection title="發給角色" compact defaultOpen={false}>
      <div className="space-y-2">
        <p className="text-sm">把一個稱號給勾選的角色，然後按確定。</p>
        <select value={chosen} onChange={(event) => setGrant(event.target.value)} className={field}>
          {titles.map((row) => (
            <option key={row.id} value={row.name}>
              {row.name}
            </option>
          ))}
        </select>
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="搜尋名字、編號或身份證"
          className={field}
        />
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {shown.map((row) => (
            <li key={row.tabId}>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(row.tabId)}
                  onChange={() =>
                    setPicked((current) =>
                      current.includes(row.tabId) ? current.filter((id) => id !== row.tabId) : [...current, row.tabId],
                    )
                  }
                />
                <span className="min-w-0 truncate">
                  {row.name || row.tabId}
                  <span className="ml-2 text-xs text-muted">
                    {row.tabId} · {row.citizenId}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={!chosen || picked.length === 0 || give.isPending}
          onClick={() => give.mutate()}
          className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
        >
          確定
        </button>
      </div>
      </FoldSection>
    </FoldSection>
  );
}
