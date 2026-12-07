import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { isAdminUnlocked, unlockAdmin } from "@/lib/admin-gate";

export function AdminLock({
  title = "管理員密碼",
  onUnlock,
  onCancel,
}: {
  title?: string;
  onUnlock: () => void;
  onCancel?: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (unlockAdmin(pin)) {
      onUnlock();
      return;
    }
    setError(true);
    setPin("");
    inputRef.current?.focus();
  }

  return (
    <div className="fixed inset-0 z-[220] flex items-end justify-center bg-bg/70 p-4 sm:items-center">
      <form
        onSubmit={submit}
        className="slip w-full max-w-sm space-y-3"
        role="dialog"
        aria-labelledby="admin-lock-title"
      >
        <p className="slip-index">ADMIN</p>
        <h2 id="admin-lock-title" className="font-serif text-xl leading-tight">
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          共用密碼已停用。請用已登記的 GM 帳號登入。伺服器沒有 GM 名單時，GM 操作會被拒絕。
        </p>
        <label className="block">
          <span className="kicker">密碼</span>
          <input
            ref={inputRef}
            type="password"
            autoComplete="off"
            value={pin}
            maxLength={32}
            onChange={(e) => {
              setPin(e.target.value);
              setError(false);
            }}
            className="mt-1 h-12 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1"
          />
        </label>
        {error ? (
          <p className="text-sm text-weak-fg">這組密碼不能再解鎖。請用 GM 帳號登入。</p>
        ) : null}
        <div className="flex gap-2">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="h-11 flex-1 rounded-[var(--radius-sm)] bg-elevated text-sm"
            >
              取消
            </button>
          ) : null}
          <button
            type="submit"
            className="h-11 flex-1 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg"
          >
            確定
          </button>
        </div>
      </form>
    </div>
  );
}

export function useAdminGate() {
  const [asking, setAsking] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  function requireAdmin(action: () => void) {
    if (isAdminUnlocked()) {
      action();
      return;
    }
    pending.current = action;
    setAsking(true);
  }

  const dialog = asking ? (
    <AdminLock
      onUnlock={() => {
        const next = pending.current;
        pending.current = null;
        setAsking(false);
        next?.();
      }}
      onCancel={() => {
        pending.current = null;
        setAsking(false);
      }}
    />
  ) : null;

  return { requireAdmin, dialog };
}

export function AdminScreen({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    setOk(isAdminUnlocked());
  }, []);

  if (!ok) {
    return (
      <main className="px-5 pb-16 pt-6">
        <p className="kicker">RESTRICTED</p>
        <h1 className="mt-2 font-serif text-3xl leading-tight">{title}</h1>
        <AdminLock
          title={`${title}密碼`}
          onUnlock={() => setOk(true)}
          onCancel={() => void navigate({ to: "/" })}
        />
      </main>
    );
  }

  return <>{children}</>;
}
