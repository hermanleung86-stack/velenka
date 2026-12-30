import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GmailQr } from "@/components/gmail-qr";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { listWardrobeFn } from "@/lib/sheet/wardrobe";
import { folderKey, grantTokensFn, listAccountCastFn, listOwnersFn, listPlayersFn, matchAccountSheetsFn, sendMailFn, setCatMissionFn, setOwnerFn, deleteAccountFn, seedOldPlayerAccountsFn, updateAccountPhoneFn, showBirthday } from "@/lib/sheet/account";
import { listMissionsFn, setMissionDoneFn } from "@/lib/sheet/missions";
import { generateCreationCodesFn, listAdminAccountsFn, listCreationCodesFn, resetAccountPasswordFn, setAccountDisabledFn } from "@/lib/sheet/admin-desks";
import {
  grantUpgradeFn,
  listUpgradeBoardFn,
  revertUpgradeFn,
  setPlayerUnlockFn,
  type PlayerRow,
} from "@/lib/sheet/progress";
import { FoldSection } from "@/components/fold-section";
import { cn } from "@/lib/utils";

function when(level: number, at: number) {
  if (level === 0) return "基礎角色";
  if (!at) return "升級";
  try {
    return new Date(at).toLocaleString("zh-HK", {
      hour12: false,
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "升級";
  }
}

export function PlayerDesk() {
  const queryClient = useQueryClient();
  const board = useQuery({ queryKey: ["upgrade-board"], queryFn: () => listUpgradeBoardFn() });
  const wardrobe = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const [picked, setPicked] = useState<string[]>([]);
  const [openId, setOpenId] = useState("");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const rows = (board.data ?? []).filter((row) => {
    if (!needle) return true;
    return (
      row.name.toLowerCase().includes(needle) ||
      row.tabId.toLowerCase().includes(needle) ||
      row.citizenId.toLowerCase().includes(needle)
    );
  });

  function refresh(next: PlayerRow[]) {
    queryClient.setQueryData(["upgrade-board"], next);
    void queryClient.invalidateQueries({ queryKey: ["character"] });
  }

  const grant = useMutation({
    mutationFn: () => grantUpgradeFn({ data: { ids: picked } }),
    onSuccess: (next) => {
      refresh(next);
      setPicked([]);
      toast.success("已解鎖升級行動");
    },
    onError: () => toast.error("沒有寫入"),
  });

  const revert = useMutation({
    mutationFn: (input: { id: string; level: number }) => revertUpgradeFn({ data: input }),
    onSuccess: (next) => {
      refresh(next);
      toast.success("已回到這一級");
    },
    onError: () => toast.error("回不去"),
  });

  const unlock = useMutation({
    mutationFn: (input: { id: string; unlocked: string[] }) => setPlayerUnlockFn({ data: input }),
    onSuccess: (next) => refresh(next),
    onError: () => toast.error("解鎖沒有寫入"),
  });

  function toggle(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((row) => row !== id) : [...current, id]));
  }

  return (
    <FoldSection title="升級" className="mt-6">
      <FoldSection title="升級行動" compact >
      <div className="flex items-center justify-between gap-2">
        <span className="flex-1" />
        <button
          type="button"
          disabled={picked.length === 0 || grant.isPending}
          onClick={() => grant.mutate()}
          className="h-11 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
        >
          確定
        </button>
      </div>
      <input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="搜尋名字、編號或身份證"
        className="h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
      />
      {board.isLoading ? <p className="text-sm text-muted">讀取玩家…</p> : null}
      <ul className="grid items-start gap-2 xl:grid-cols-2">
        {rows.map((row) => {
          const open = openId === row.tabId;
          return (
            <li key={row.tabId} className="rounded-[var(--radius-sm)] border border-border p-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={picked.includes(row.tabId)}
                  onChange={() => toggle(row.tabId)}
                  aria-label={`選擇 ${row.name}`}
                  className="size-4"
                />
                <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? "" : row.tabId)} className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-left transition-colors hover:bg-elevated">
                  <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-lg leading-tight">{row.name || row.tabId}</span>
                  <span className="text-xs text-muted">
                    {row.tabId} · {row.citizenId} · 升級行動 {row.charges} · 現在等級 {row.level}
                  </span>
                  </span>
                  <span className="shrink-0 text-xs text-subtle underline underline-offset-2">{open ? "收起 ⌃" : "展開 ⌄"}</span>
                </button>
              </div>
              {open ? (
                <div className="mt-3 space-y-3">
                  <div>
                    <p className="kicker">存檔</p>
                    <ul className="mt-2 space-y-1">
                      {row.saves.length === 0 ? <li className="text-xs text-muted">還沒有存檔。</li> : null}
                      {row.saves.map((save) => (
                        <li key={save.level} className="flex items-center justify-between gap-2 text-sm">
                          <span>
                            {save.level} · {when(save.level, save.at)}
                          </span>
                          <button
                            type="button"
                            disabled={revert.isPending || save.level === row.level}
                            onClick={() => revert.mutate({ id: row.tabId, level: save.level })}
                            className="h-8 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs disabled:opacity-40"
                          >
                            回到這一級
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="kicker">更衣室</p>
                    <ul className="mt-2 grid grid-cols-2 gap-1">
                      {(wardrobe.data ?? []).filter((card) => card.listed !== false).map((card) => {
                        const on = row.unlocked.includes(card.id);
                        return (
                          <li key={card.id}>
                            <button
                              type="button"
                              onClick={() => {
                                const unlocked = on
                                  ? row.unlocked.filter((id) => id !== card.id)
                                  : [...row.unlocked, card.id];
                                unlock.mutate({ id: row.tabId, unlocked });
                              }}
                              className={cn(
                                "h-9 w-full truncate rounded-[var(--radius-xs)] border px-2 text-left text-xs",
                                on ? "border-fg bg-elevated" : "border-border text-muted",
                              )}
                            >
                              {card.kind} · {card.name}
                              {card.unlock ? "" : " · 原本可用"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      </FoldSection>
    </FoldSection>
  );
}

export function AccountDesk() {
  const queryClient = useQueryClient();
  const players = useQuery({ queryKey: ["players"], queryFn: () => listPlayersFn() });
  const owners = useQuery({ queryKey: ["owners"], queryFn: () => listOwnersFn() });
  const cast = useQuery({ queryKey: ["account-cast"], queryFn: () => listAccountCastFn() });
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const board = useQuery({ queryKey: ["upgrade-board"], queryFn: () => listUpgradeBoardFn() });
  const [open, setOpen] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [find, setFind] = useState("");
  const [attach, setAttach] = useState("");
  const [phone, setPhone] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mailTo, setMailTo] = useState("*");
  const [mailTitle, setMailTitle] = useState("");
  const [mailBody, setMailBody] = useState("");
  const adminAccounts = useQuery({
    queryKey: ["admin-accounts"],
    queryFn: () => listAdminAccountsFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const creationCodes = useQuery({
    queryKey: ["creation-codes"],
    queryFn: () => listCreationCodesFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const genCodes = useMutation({
    mutationFn: () => generateCreationCodesFn({ data: { clerkPin: ADMIN_PIN } }),
    onSuccess: (rows) => {
      queryClient.setQueryData(["creation-codes"], rows);
      toast.success("已生成 6 組開卡密碼，舊未用密碼已作廢");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "生成不到"),
  });
  const [resetFor, setResetFor] = useState("");
  const [newPassword, setNewPassword] = useState("");

  function refreshAccounts() {
    void queryClient.invalidateQueries({ queryKey: ["players"] });
    void queryClient.invalidateQueries({ queryKey: ["owners"] });
    void queryClient.invalidateQueries({ queryKey: ["account"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
  }
  const resetPassword = useMutation({
    mutationFn: (handle: string) =>
      resetAccountPasswordFn({ data: { clerkPin: ADMIN_PIN, handle, password: newPassword } }),
    onSuccess: () => {
      setResetFor("");
      setNewPassword("");
      refreshAccounts();
      toast.success("密碼已重設，舊登入已踢走");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "重設不到"),
  });
  const toggleDisabled = useMutation({
    mutationFn: (input: { handle: string; disabled: boolean }) =>
      setAccountDisabledFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: (result) => {
      refreshAccounts();
      toast.success(result.disabled ? "帳號已停用" : "帳號已啟用");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "改不到"),
  });

  const grant = useMutation({
    mutationFn: (input: { handle: string; amount: number }) => grantTokensFn({ data: input }),
    onSuccess: () => {
      refreshAccounts();
      toast.success("抽獎幣已改");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒發出"),
  });
  const cat = useMutation({
    mutationFn: (input: { handle: string; done: boolean; unlocked: boolean; goodwill: number }) => setCatMissionFn({ data: input }),
    onSuccess: () => refreshAccounts(),
    onError: () => toast.error("模組狀態沒寫入"),
  });
  const done = useMutation({
    mutationFn: (input: { missionId: string; tabId: string; done: boolean }) => setMissionDoneFn({ data: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["missions"] });
      toast.success("完成度已改");
    },
    onError: () => toast.error("完成度沒寫入"),
  });
  const owner = useMutation({
    mutationFn: (input: { id: string; handle: string }) => setOwnerFn({ data: input }),
    onSuccess: () => {
      refreshAccounts();
      toast.success("角色歸屬已改");
    },
    onError: () => toast.error("沒有對上"),
  });
  const match = useMutation({
    mutationFn: (handle: string) => matchAccountSheetsFn({ data: { handle } }),
    onSuccess: (result) => {
      refreshAccounts();
      toast.success(result.matched ? `對上了 ${result.matched} 個角色` : "沒有新的同編號角色");
    },
    onError: () => toast.error("沒有對上"),
  });
  const savePhone = useMutation({
    mutationFn: (input: { handle: string; whatsapp: string }) => updateAccountPhoneFn({ data: input }),
    onSuccess: () => {
      refreshAccounts();
      toast.success("電話已改");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "電話沒有改"),
  });
  const remove = useMutation({
    mutationFn: (handle: string) => deleteAccountFn({ data: { handle } }),
    onSuccess: () => {
      setConfirm("");
      setOpen("");
      refreshAccounts();
      toast.success("帳號已刪除，角色卡還在");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒有刪除"),
  });
  const seed = useMutation({
    mutationFn: () => seedOldPlayerAccountsFn({ data: { clerkPin: ADMIN_PIN } }),
    onSuccess: (result) => {
      refreshAccounts();
      toast.success(`開了 ${result.created.length} 個舊玩家帳號${result.existing.length ? `，${result.existing.length} 個已有帳號沒有動` : ""}${result.skipped.length ? `，跳過 ${result.skipped.join("、")}` : ""}`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "開不到帳號"),
  });
  const mail = useMutation({
    mutationFn: () => sendMailFn({ data: { clerkPin: ADMIN_PIN, handle: mailTo, title: mailTitle.trim(), body: mailBody.trim() } }),
    onSuccess: (result) => {
      setMailTitle("");
      setMailBody("");
      toast.success(`已送到 ${result.sent} 個信息箱`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒有送出"),
  });

  const needle = find.trim().toLowerCase();
  const rows = (players.data ?? []).filter((player) => {
    if (!needle) return true;
    return player.display.toLowerCase().includes(needle) || player.handle.includes(needle) || player.email.toLowerCase().includes(needle) || player.whatsapp.includes(needle);
  });
  const sheets = cast.data ?? [];

  return (
    <div className="mt-6 space-y-4">
      <GmailQr />
      <section className="rounded-[var(--radius-sm)] border border-border p-3">
        <h3 className="font-serif text-lg">舊玩家帳號</h3>
        <button type="button" disabled={seed.isPending} onClick={() => seed.mutate()} className="mt-3 h-11 lg:h-9 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg disabled:opacity-40">
          {seed.isPending ? "開帳號中" : "開舊玩家帳號"}
        </button>
      </section>
      <section className="rounded-[var(--radius-sm)] border border-border p-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-serif text-lg">開卡密碼</h3>
          <button type="button" disabled={genCodes.isPending} onClick={() => { if (window.confirm("生成新 6 組？未用舊密碼會作廢。")) genCodes.mutate(); }} className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg disabled:opacity-40">
            {genCodes.isPending ? "生成中…" : "自動生成 6 組"}
          </button>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(creationCodes.data ?? []).map((row) => (
            <li key={row.code} className="rounded-[var(--radius-sm)] border border-border p-2 text-center">
              <button type="button" title="複製" onClick={() => { void navigator.clipboard?.writeText(row.code).then(() => toast.success("已複製")).catch(() => toast.error("複製不到")); }} className={row.usedAt ? "font-mono text-base line-through opacity-40" : "font-mono text-base"}>
                {row.code}
              </button>
              <div className="text-xs text-muted">{row.usedAt ? "已用" : "未用"}</div>
            </li>
          ))}
        </ul>
        {creationCodes.isLoading ? <p className="mt-2 text-sm text-muted">讀取中…</p> : null}
        {creationCodes.isError ? <p className="mt-2 text-sm text-hp">開卡密碼載入失敗，唔好重新生成住。</p> : null}
        {!creationCodes.isLoading && !creationCodes.isError && !(creationCodes.data ?? []).length ? <p className="mt-2 text-sm text-muted">未有開卡密碼</p> : null}
      </section>
      <section className="rounded-[var(--radius-sm)] border border-border p-3">
        <h3 className="font-serif text-lg">帳號管理</h3>
        {adminAccounts.isLoading ? <p className="mt-2 text-sm text-muted">讀取帳號…</p> : null}
        {adminAccounts.isError ? <p className="mt-2 text-sm text-hp">帳號載入失敗。</p> : null}
        <ul className="mt-2 grid gap-1.5 lg:grid-cols-3 2xl:grid-cols-4">
          {(adminAccounts.data ?? []).map((account) => (
            <li key={account.handle} className="rounded-[var(--radius-sm)] border border-border p-3">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-serif text-base">{account.display}</span>
                <span className="text-xs text-muted">{account.handle}</span>
                {account.disabled ? <span className="text-xs text-hp">已停用</span> : null}
                <span className="text-xs text-muted">
                  上次登入 {account.lastLogin ? new Date(account.lastLogin).toLocaleString("zh-HK", { hour12: false }) : "未登入過"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetFor(resetFor === account.handle ? "" : account.handle);
                    setNewPassword("");
                  }}
                  className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm"
                >
                  重設密碼
                </button>
                <button
                  type="button"
                  disabled={toggleDisabled.isPending}
                  onClick={() => toggleDisabled.mutate({ handle: account.handle, disabled: !account.disabled })}
                  className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm disabled:opacity-40"
                >
                  {account.disabled ? "啟用帳號" : "停用帳號"}
                </button>
              </div>
              {resetFor === account.handle ? (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="新密碼"
                    autoComplete="new-password"
                    className="h-11 lg:h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={resetPassword.isPending || newPassword.length < 8}
                    onClick={() => resetPassword.mutate(account.handle)}
                    className="h-11 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg disabled:opacity-40"
                  >
                    {resetPassword.isPending ? "重設中…" : "確定重設"}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-[var(--radius-sm)] border border-border p-3">
        <h3 className="font-serif text-lg">發信息</h3>
        <select value={mailTo} onChange={(event) => setMailTo(event.target.value)} className="mt-3 h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm">
          <option value="*">所有玩家</option>
          {(players.data ?? []).map((player) => (
            <option key={player.handle} value={player.handle}>
              {player.display || player.handle}
            </option>
          ))}
        </select>
        <input value={mailTitle} onChange={(event) => setMailTitle(event.target.value)} placeholder="標題" className="mt-2 h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
        <textarea value={mailBody} onChange={(event) => setMailBody(event.target.value)} placeholder="內容" rows={3} className="mt-2 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-2 text-sm" />
        <button type="button" disabled={mail.isPending || !mailTitle.trim() || !mailBody.trim()} onClick={() => mail.mutate()} className="mt-2 h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg disabled:opacity-40">
          {mail.isPending ? "送出中" : "送出"}
        </button>
      </section>
      <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="搜尋編號、電郵或電話" className="h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
      {players.isLoading ? <p className="text-sm text-muted">讀取帳號…</p> : null}
      {rows.map((player) => {
        const linked = sheets.filter((row) => {
          const id = row.tabId.toLowerCase();
          const assigned = (owners.data ?? []).find((item) => item.tabId === id);
          const who = assigned ? assigned.handle : folderKey(row.tabId);
          return who === player.handle;
        });
        const free = sheets.filter((row) => !linked.some((item) => item.tabId.toLowerCase() === row.tabId.toLowerCase()));
        const mine = linked.map((row) => row.tabId.toLowerCase());
        const progress = (board.data ?? []).filter((row) => mine.includes(row.tabId.trim().toLowerCase()));
        const picked = characterId && mine.includes(characterId.toLowerCase()) ? characterId : progress[0]?.tabId || "";
        return (
          <article key={player.handle} className="rounded-[var(--radius-sm)] border border-border p-3">
            <button
              type="button"
              onClick={() => {
                const next = open === player.handle ? "" : player.handle;
                setOpen(next);
                setPhone(player.whatsapp || "");
                setAttach("");
                setConfirm("");
              }}
              className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 text-left transition-colors hover:bg-elevated"
              aria-expanded={open === player.handle}
            >
              <span className="min-w-0 flex-1">
              <span className="block font-serif text-lg">{player.display}</span>
              <span className="text-xs text-muted">
                {player.email} · 電話 {player.whatsapp || "未填"}
                {player.birthday ? ` · 生日 ${showBirthday(player.birthday)}` : ""} · Token {player.tokens} · 角色 {linked.length}
              </span>
              </span>
              <span className="shrink-0 text-xs text-subtle underline underline-offset-2">{open === player.handle ? "收起 ⌃" : "展開 ⌄"}</span>
            </button>
            {open === player.handle ? (
              <div className="mt-3 space-y-3">
                {player.resetCode ? <p className="text-sm">安全碼 {player.resetCode}</p> : null}
                <p className="text-xs text-muted">{player.recovery === "phone" ? "找回：電話（安全性較低）" : player.recovery === "question" ? "找回：安全問題" : "找回：只限 GM 安全碼"}</p>
                <div className="flex gap-2">
                  <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="電話，不用區號" inputMode="tel" className="h-10 lg:h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                  <button type="button" onClick={() => savePhone.mutate({ handle: player.handle, whatsapp: phone })} className="h-10 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-bg px-3 text-sm">
                    改電話
                  </button>
                </div>
                <div>
                  <p className="text-xs text-muted">已對上的角色</p>
                  {linked.length === 0 ? <p className="mt-1 text-sm text-muted">還沒有角色</p> : null}
                  <ul className="mt-1 space-y-1">
                    {linked.map((row) => (
                      <li key={row.tabId} className="flex items-center justify-between gap-2 text-sm">
                        <span>
                          {row.name || row.tabId} · {row.tabId}
                        </span>
                        <button type="button" onClick={() => owner.mutate({ id: row.tabId, handle: "" })} className="h-8 rounded-[var(--radius-sm)] bg-bg px-2 text-xs">
                          拿掉
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex gap-2">
                  <select value={attach} onChange={(event) => setAttach(event.target.value)} className="h-10 lg:h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm">
                    <option value="">選一個角色對上</option>
                    {free.map((row) => (
                      <option key={row.tabId} value={row.tabId}>
                        {row.name || row.tabId} · {row.tabId}
                      </option>
                    ))}
                  </select>
                  <button type="button" disabled={!attach} onClick={() => owner.mutate({ id: attach, handle: player.handle })} className="h-10 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-bg px-3 text-sm disabled:opacity-40">
                    對上
                  </button>
                </div>
                <button type="button" onClick={() => match.mutate(player.handle)} className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm">
                  對上同編號
                </button>
                <div className="flex flex-wrap gap-2">
                  {[-1, 1, 5].map((amount) => (
                    <button key={amount} type="button" onClick={() => grant.mutate({ handle: player.handle, amount })} className="h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm">
                      Token {amount > 0 ? `+${amount}` : amount}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={player.catUnlocked}
                      onChange={(event) => cat.mutate({ handle: player.handle, done: player.catDone, unlocked: event.target.checked, goodwill: player.goodwill })}
                    />
                    解開逗貓任務
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={player.catDone}
                      onChange={(event) => cat.mutate({ handle: player.handle, done: event.target.checked, unlocked: player.catUnlocked, goodwill: player.goodwill })}
                    />
                    已完成
                  </label>
                  <span className="tabular-nums text-muted">善意 {player.goodwill}/5</span>
                </div>
                <label className="block text-xs text-muted">
                  模組完成度
                  <select value={picked} onChange={(event) => setCharacterId(event.target.value)} className="mt-1 h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm">
                    {progress.length === 0 ? <option value="">還沒有角色</option> : null}
                    {progress.map((row) => (
                      <option key={row.tabId} value={row.tabId}>
                        {row.name || row.tabId}
                      </option>
                    ))}
                  </select>
                </label>
                {picked ? (
                  <ul className="max-h-64 space-y-1 overflow-y-auto">
                    {(missions.data ?? []).map((mission) => {
                      const on = mission.done.some((row) => row.trim().toLowerCase() === picked.trim().toLowerCase());
                      return (
                        <li key={mission.id}>
                          <label className="flex items-start gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(event) => done.mutate({ missionId: mission.id, tabId: picked, done: event.target.checked })}
                              className="mt-1"
                            />
                            <span>{mission.title || mission.id}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {confirm === player.handle ? (
                  <div className="rounded-[var(--radius-sm)] border border-border p-3">
                    <p className="text-sm">刪掉 {player.display} 的登入？</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => setConfirm("")} className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm">
                        取消
                      </button>
                      <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(player.handle)} className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">
                        確定刪除
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirm(player.handle)} className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-bg px-3 text-sm text-hp">
                    刪除帳號
                  </button>
                )}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
