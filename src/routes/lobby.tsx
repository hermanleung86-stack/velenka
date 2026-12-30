import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authClient, authEnabled, linkGoogle } from "@/lib/auth/client";
import { startGmail } from "@/components/gmail-qr";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { confirmResetFn, getAccountFn, lookupRecoveryFn, requestResetFn, resetByRecoveryFn, resolveLoginFn, setHandleFn } from "@/lib/sheet/account";
import { GmLine } from "@/components/gm-line";
import { loadRoster } from "@/lib/sheet/server";

export const Route = createFileRoute("/lobby")({
  validateSearch: (search): { auth?: "1"; create?: boolean; gmail?: "1"; googleError?: "1" } => ({
    auth: search.auth === "1" || search.auth === 1 ? "1" : undefined,
    create: search.create === true || search.create === "true" ? true : undefined,
    gmail: search.gmail === "1" || search.gmail === 1 ? "1" : undefined,
    googleError: search.googleError === "1" || search.googleError === 1 ? "1" : undefined,
  }),
  beforeLoad: ({ location }) => {
    const href = location.href ?? "";
    if (href.includes("?")) return;
    throw redirect({ href: "/hall/index.html", reloadDocument: true });
  },
  component: LoginPage,
});

function mediumPassword(value: string) {
  return value.length >= 8 && value.length <= 72 && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
}

const field = "mt-1 h-12 w-full rounded-[var(--radius-lg)] border border-border bg-surface px-3 text-base";

function LoginPage() {
  const { create } = Route.useSearch();
  const googleReturn = create ? "/lobby?create=true" : "/lobby";
  const googleErrorReturn = create ? "/lobby?create=true&googleError=1" : "/lobby?googleError=1";
  const queryClient = useQueryClient();
  const { user, isPending } = useCurrentUserState();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn(),
    enabled: !isPending && Boolean(user),
  });
  const cast = useQuery({
    queryKey: ["roster"],
    queryFn: () => loadRoster(),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [birthday, setBirthday] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signupRecovery, setSignupRecovery] = useState<"" | "phone" | "question">("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [resetLogin, setResetLogin] = useState("");
  const [phoneTry, setPhoneTry] = useState("");
  const [recovery, setRecovery] = useState<{ email: string; method: "phone" | "question" | "admin"; question: string } | null>(null);
  const gmailOnce = useRef(false);
  const gmail = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("gmail") === "1";

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("googleError")) return;
    toast.error("Google 登入或連結失敗。請先登入原有帳號再連結 Google；無法登入時請聯絡 GM。");
  }, []);

  useEffect(() => {
    if (!gmail || gmailOnce.current || isPending || user) return;
    gmailOnce.current = true;
    void startGmail(googleReturn, googleErrorReturn).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "Gmail 沒有打開");
    });
  }, [gmail, googleErrorReturn, googleReturn, isPending, user]);

  useEffect(() => {
    if (isPending || !user || !account.data?.handle) return;
    window.location.replace("/lobby");
  }, [account.data?.handle, isPending, user]);

  function recoveryData() {
    return { recovery: signupRecovery, question, answer };
  }

  async function signInNow(address: string) {
    const result = await authClient.signIn.email({ email: address, password, rememberMe: true, callbackURL: "/lobby" });
    if (result.error) throw new Error(result.error.message || "登入失敗");
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (mode !== "in" && !mediumPassword(password)) {
      toast.error("密碼至少 8 位，要有英文字和數字");
      return;
    }
    if (mode === "up" && signupRecovery !== "phone" && signupRecovery !== "question") {
      toast.error("請選一種忘記密碼的方式");
      return;
    }
    if (mode === "up" && signupRecovery === "question" && (question.trim().length < 2 || answer.trim().length < 2)) {
      toast.error("請填安全問題和答案，至少 2 個字");
      return;
    }
    setBusy(true);
    try {
      if (mode === "up") {
        const address = email.trim().toLowerCase();
        const created = await authClient.signUp.email({
          email: address,
          password,
          name: handle.trim() || address.split("@")[0] || "市民",
          callbackURL: "/roster",
        });
        if (created.error) throw new Error(created.error.message || "註冊失敗");
        try {
          await setHandleFn({
            data: { handle: handle.trim(), email: address, whatsapp: whatsapp.trim(), birthday: birthday.trim(), ...recoveryData() },
          });
        } catch {
          await signInNow(address);
          await setHandleFn({
            data: { handle: handle.trim(), email: address, whatsapp: whatsapp.trim(), birthday: birthday.trim(), ...recoveryData() },
          });
        }
        await queryClient.invalidateQueries({ queryKey: ["account"] });
        toast.success("註冊了");
        window.location.replace("/lobby");
      } else {
        const resolved = await resolveLoginFn({ data: { login: login.trim() } });
        await signInNow(resolved.email);
        await queryClient.invalidateQueries({ queryKey: ["account"] });
        toast.success("已登入");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有成功");
    } finally {
      setBusy(false);
    }
  }

  const saveHandle = async (event: React.FormEvent) => {
    event.preventDefault();
    const address = account.data?.email || user?.primaryEmail || email.trim().toLowerCase();
    if (!address) {
      toast.error("還不知道這個帳號的電郵");
      return;
    }
    if (handle.trim().length < 2) {
      toast.error("請填用戶ID");
      return;
    }
    setBusy(true);
    try {
      await setHandleFn({
        data: { handle: handle.trim(), email: address, whatsapp: "", birthday: birthday.trim(), recovery: "" },
      });
      await queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("用戶ID已定");
      window.location.replace("/lobby");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "用戶ID沒有定下來");
    } finally {
      setBusy(false);
    }
  };

  async function lookUp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const found = await lookupRecoveryFn({ data: { login: resetLogin.trim() } });
      setRecovery(found);
      setEmail(found.email);
      setSent(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "找不到這個帳號");
    } finally {
      setBusy(false);
    }
  }

  async function finishRecovery(event: React.FormEvent) {
    event.preventDefault();
    if (!recovery) return;
    setBusy(true);
    try {
      await resetByRecoveryFn({
        data: {
          email: recovery.email,
          password,
          phone: recovery.method === "phone" ? phoneTry.trim() : undefined,
          answer: recovery.method === "question" ? answer.trim() : undefined,
        },
      });
      toast.success("密碼已重設，請用新密碼登入");
      setMode("in");
      setLogin(recovery.email);
      setPassword("");
      setRecovery(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "重設失敗");
    } finally {
      setBusy(false);
    }
  }
  async function askReset() {
    if (!recovery) return;
    setBusy(true);
    try {
      const result = await requestResetFn({ data: { email: recovery.email } });
      setSent(true);
      toast.success(result.mailed ? "安全碼已寄到這個電郵，30 分鐘內有效。" : "安全碼已記下。請向 GM 領取，30 分鐘內有效。");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有送出");
    } finally {
      setBusy(false);
    }
  }

  async function finishReset(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await confirmResetFn({
        data: { email: email.trim().toLowerCase(), code: code.trim(), password },
      });
      toast.success("密碼已重設，請用新密碼登入");
      setMode("in");
      setLogin(email.trim().toLowerCase());
      setPassword("");
      setSent(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "重設失敗");
    } finally {
      setBusy(false);
    }
  }

  const needsHandle = Boolean(user) && account.data && !account.data.handle;

  return (
    <main className="mx-auto max-w-sm px-5 py-10">
      <GmLine id="login.kicker" fallback="瓦倫卡市政廳" className="kicker" />
      <h1 className="mt-2 font-serif text-3xl">{needsHandle ? "補上市民資料" : mode === "up" ? "註冊" : mode === "reset" ? "忘記密碼" : "登入"}</h1>
      <CastList rows={cast.data} pending={cast.isPending} />
      <GmLine
        id="login.note"
        fallback="用戶ID要跟角色檔名前面一樣，例如 amy 對上 amy-01。電話讓 GM 找得到你，不用填區號。生日只填月和日，可以不填。登入後會保持登入。忘記密碼可以自選自動找回，GM 安全碼永遠可用。"
        as="p"
        className="mt-2 text-sm leading-relaxed text-muted"
      />
      {gmail && !user ? <p className="mt-4 text-sm text-muted">正在打開 Gmail…</p> : null}
      {needsHandle ? (
        <>
          <form className="mt-6 space-y-3" onSubmit={(event) => void saveHandle(event)}>
            <Field label="用戶ID">
              <input required value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="例如 amy" autoCapitalize="none" className={field} />
            </Field>
            <p className="text-xs leading-relaxed text-muted">其他玩家會看到這個用戶ID。要跟角色檔名前面一樣，例如 amy 對上 amy-01。</p>
            <BirthdayFields value={birthday} onChange={setBirthday} />
            <p className="text-xs text-subtle">生日只填月和日，可以不填。不用年份。</p>
            <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
              確定
            </button>
          </form>
          <button type="button" className="mt-3 text-sm underline" onClick={() => {
            void linkGoogle().catch((error: Error) => toast.error(error.message));
          }}>
            連結 Google 帳號
          </button>
        </>
      ) : mode === "reset" ? (
        <div className="mt-6 space-y-4">
          <form className="space-y-3" onSubmit={(event) => void lookUp(event)}>
            <Field label="電郵或用戶ID">
              <input required value={resetLogin} onChange={(event) => setResetLogin(event.target.value)} autoCapitalize="none" className={field} />
            </Field>
            <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
              查看找回方式
            </button>
          </form>
          {recovery?.method === "phone" ? (
            <form className="space-y-3" onSubmit={(event) => void finishRecovery(event)}>
              <p className="text-sm text-amber-200">安全性比較低。WhatsApp 群組裡大家看得到電話，知道你電郵的人可能可以重設你的密碼。</p>
              <Field label="註冊電話">
                <input required value={phoneTry} onChange={(event) => setPhoneTry(event.target.value)} inputMode="tel" className={field} />
              </Field>
              <Field label="新密碼">
                <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={field} />
              </Field>
              <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
                用電話重設
              </button>
            </form>
          ) : null}
          {recovery?.method === "question" ? (
            <form className="space-y-3" onSubmit={(event) => void finishRecovery(event)}>
              <p className="text-sm text-fg">{recovery.question}</p>
              <Field label="答案">
                <input required value={answer} onChange={(event) => setAnswer(event.target.value)} className={field} />
              </Field>
              <Field label="新密碼">
                <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={field} />
              </Field>
              <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
                用答案重設
              </button>
            </form>
          ) : null}
          {recovery?.method === "admin" ? <p className="text-sm text-muted">這個帳號沒有選自動找回，請向 GM 領取安全碼。</p> : null}
          {recovery ? (
            <div className="space-y-3">
              <button type="button" disabled={busy} onClick={() => void askReset()} className="h-12 w-full rounded-[var(--radius-lg)] border border-border">
                向 GM 索取安全碼
              </button>
              {sent ? (
                <form className="space-y-3" onSubmit={(event) => void finishReset(event)}>
                  <Field label="六位安全碼">
                    <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" className={field} />
                  </Field>
                  <Field label="新密碼">
                    <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={field} />
                  </Field>
                  <p className="text-[11px] text-subtle">至少 8 位，要有英文字和數字。安全碼 30 分鐘內有效。</p>
                  <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
                    用安全碼重設
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
          <button type="button" onClick={() => setMode("in")} className="text-sm text-muted">
            返回登入
          </button>
        </div>
      ) : (
        <form className="mt-6 space-y-3" onSubmit={(event) => void onSubmit(event)}>
          <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-border p-1">
            <button type="button" onClick={() => setMode("in")} className={mode === "in" ? "h-10 bg-elevated font-serif" : "h-10 text-muted"}>
              登入
            </button>
            <button type="button" onClick={() => setMode("up")} className={mode === "up" ? "h-10 bg-elevated font-serif" : "h-10 text-muted"}>
              註冊
            </button>
          </div>
          {mode === "up" ? (
            <>
              <Field label="電郵">
                <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoCapitalize="none" className={field} />
              </Field>
              <Field label="用戶ID">
                <input required value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="例如 Amy" autoCapitalize="none" className={field} />
              </Field>
              <Field label="電話號碼">
                <input required value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="電話號碼，不用區號" inputMode="tel" className={field} />
              </Field>
              <BirthdayFields value={birthday} onChange={setBirthday} />
              <RecoveryChoice value={signupRecovery} question={question} answer={answer} onValue={setSignupRecovery} onQuestion={setQuestion} onAnswer={setAnswer} />
            </>
          ) : (
            <Field label="電郵或用戶ID（例如 amy）">
              <input required value={login} onChange={(event) => setLogin(event.target.value)} autoCapitalize="none" className={field} />
            </Field>
          )}
          <Field label="密碼">
            <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={field} />
          </Field>
          <p className="text-[11px] text-subtle">至少 8 位，要有英文字和數字。</p>
          <button type="submit" disabled={busy} className="h-12 w-full rounded-[var(--radius-lg)] bg-fg text-bg disabled:opacity-50">
            {busy ? "處理中" : mode === "up" ? "註冊" : "登入"}
          </button>
          {mode === "in" ? (
            <button type="button" onClick={() => setMode("reset")} className="w-full text-sm text-muted">
              忘記密碼
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void startGmail(googleReturn, googleErrorReturn).catch((error: unknown) => {
                toast.error(error instanceof Error ? error.message : "Gmail 沒有打開");
                setBusy(false);
              });
            }}
            className="h-12 w-full rounded-[var(--radius-lg)] border border-border"
          >
            用 Gmail 登入
          </button>
          <p className="text-[11px] leading-relaxed text-subtle">已有帳號可先用原有方式登入，然後在市民證連結同一電郵的 Google 帳號。新帳號需要填寫用戶ID。</p>
        </form>
      )}
      <Link to="/roster" className="mt-6 inline-block text-sm text-muted">
        返回名冊
      </Link>
    </main>
  );
}

function CastList({ rows, pending }: { rows: { id: string; name: string; occupation?: string }[] | undefined; pending: boolean }) {
  const people = [...(rows ?? [])].sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, "zh-Hant"));
  return (
    <section className="mt-6">
      <p className="kicker">角色</p>
      {pending && people.length === 0 ? <p className="mt-2 text-sm text-muted">正在讀取角色…</p> : null}
      {!pending && people.length === 0 ? <p className="mt-2 text-sm text-muted">還沒有角色。</p> : null}
      <ul className="mt-2 space-y-1">
        {people.map((entry) => (
          <li key={entry.id}>
            <a
              href={`/card.html?v=66&id=${encodeURIComponent(entry.id)}`}
              className="flex items-baseline justify-between gap-3 rounded-[var(--radius-sm)] px-1 py-2 hover:bg-elevated"
            >
              <span className="truncate font-serif">{entry.name || entry.id}</span>
              <span className="shrink-0 text-xs text-muted">{entry.occupation || entry.id}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-muted">
      {label}
      {children}
    </label>
  );
}

function BirthdayFields({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const match = value.match(/^(\d{2})-(\d{2})$/);
  const month = match?.[1] ?? "";
  const day = match?.[2] ?? "";
  const days = month ? [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(month) - 1] || 31 : 31;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="生日月份，可不填">
        <select
          value={month}
          onChange={(event) => {
            const nextMonth = event.target.value;
            if (!nextMonth) onChange("");
            else onChange(`${nextMonth}-${day || "01"}`);
          }}
          className={field}
        >
          <option value="">月</option>
          {Array.from({ length: 12 }, (_, index) => {
            const text = String(index + 1).padStart(2, "0");
            return (
              <option key={text} value={text}>
                {index + 1}月
              </option>
            );
          })}
        </select>
      </Field>
      <Field label="生日日期">
        <select
          value={day}
          onChange={(event) => onChange(month && event.target.value ? `${month}-${event.target.value}` : "")}
          className={field}
        >
          <option value="">日</option>
          {Array.from({ length: days }, (_, index) => {
            const text = String(index + 1).padStart(2, "0");
            return (
              <option key={text} value={text}>
                {index + 1}日
              </option>
            );
          })}
        </select>
      </Field>
    </div>
  );
}

function RecoveryChoice({
  value,
  question,
  answer,
  onValue,
  onQuestion,
  onAnswer,
}: {
  value: "" | "phone" | "question";
  question: string;
  answer: string;
  onValue: (value: "phone" | "question") => void;
  onQuestion: (value: string) => void;
  onAnswer: (value: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs text-muted">忘記密碼時</legend>
      <button type="button" onClick={() => onValue("phone")} className={value === "phone" ? "w-full rounded-[var(--radius-sm)] border border-fg px-3 py-2 text-left text-sm" : "w-full rounded-[var(--radius-sm)] border border-border px-3 py-2 text-left text-sm text-muted"}>
        輸入電話號碼
      </button>
      {value === "phone" ? <p className="text-[11px] leading-relaxed text-amber-200">安全性比較低。WhatsApp 群組裡大家看得到電話，知道你電郵的人可能可以重設你的密碼。</p> : null}
      <button type="button" onClick={() => onValue("question")} className={value === "question" ? "w-full rounded-[var(--radius-sm)] border border-fg px-3 py-2 text-left text-sm" : "w-full rounded-[var(--radius-sm)] border border-border px-3 py-2 text-left text-sm text-muted"}>
        解答自設安全問題
      </button>
      {value === "question" ? (
        <>
          <Field label="安全問題">
            <input required value={question} onChange={(event) => onQuestion(event.target.value)} placeholder="例如 我第一隻貓的名字" className={field} />
          </Field>
          <Field label="答案">
            <input required value={answer} onChange={(event) => onAnswer(event.target.value)} className={field} />
          </Field>
        </>
      ) : null}
      <p className="text-[11px] text-subtle">GM 安全碼永遠可以用。上面只是你自己也能完成的方式。</p>
    </fieldset>
  );
}
