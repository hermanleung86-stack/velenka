import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { isAdminUnlocked } from "@/lib/admin-gate";
import { getAccountFn } from "@/lib/sheet/account";
import { NightClock } from "@/components/night-clock";
import { AccountButton } from "@/components/account-button";
import { ThemePicker } from "@/components/theme-picker";
import { RankPicker } from "@/components/rank-picker";
import { ControlClaim, ControlProvider } from "@/components/control-claim";
import { GmFab } from "@/components/gm-fab";
import { cn } from "@/lib/utils";

function characterTabId(pathname: string): string {
  const match = pathname.match(/^\/c\/([^/]+)/);
  if (!match?.[1]) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function CardEditButton({ tabId }: { tabId: string }) {
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccountFn(), staleTime: 60_000 });
  const [clerk, setClerk] = useState(false);
  useEffect(() => {
    const sync = () => setClerk(isAdminUnlocked());
    sync();
    window.addEventListener("velenka-admin", sync);
    return () => window.removeEventListener("velenka-admin", sync);
  }, []);
  const owned = (account.data?.owned ?? []).some((id) => id.trim().toLowerCase() === tabId.trim().toLowerCase());
  if (!clerk && !owned) return null;
  return (
    <button
      type="button"
      aria-label="編輯角色卡"
      title="編輯角色卡"
      onClick={() => window.dispatchEvent(new Event("velenka-edit-character"))}
      className="ml-2 flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-fg hover:bg-elevated"
    >
      <Pencil className="size-4" />
    </button>
  );
}

export function DeskShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/stage") {
    return <div className="min-h-dvh bg-black">{children}</div>;
  }
  const archive = pathname === "/";
  const tabId = characterTabId(pathname);
  const firstPlace = useRef(true);
  useLayoutEffect(() => {
    if (pathname.startsWith("/c/")) {
      window.sessionStorage.setItem("velenka-place", pathname);
      firstPlace.current = false;
      return;
    }
    if (firstPlace.current) {
      firstPlace.current = false;
      return;
    }
    if (pathname === "/") window.sessionStorage.setItem("velenka-place", "/");
  }, [pathname]);
  return (
    <ControlProvider tabId={tabId}>
      <div className={cn("desk-shell", archive && "is-archive")}>
        <div className="desk-rail">
          <div className="flex min-w-0 flex-1 items-center">
            {tabId ? <CardEditButton tabId={tabId} /> : null}
            <ThemePicker rail />
          </div>
          <div className="flex items-center">
            {archive ? null : <RankPicker />}
          </div>
          {tabId ? <ControlClaim /> : archive ? <AccountButton /> : <NightClock />}
        </div>
        <div className="desk-body">
          {children}
          {archive || tabId || pathname === "/dev/layer-closet" || pathname === "/dev/hp-migrate" || pathname === "/dev/gear" || pathname === "/dev/combat" || pathname === "/dev/encounter" ? null : (
            <div className="desk-weather" aria-hidden>
              <div className="city-glass" />
            </div>
          )}
        </div>
        <div className="rank-ornament" aria-hidden>
          <span className="rank-mark" />
          <span className="rank-corner is-tl" />
          <span className="rank-corner is-tr" />
          <span className="rank-corner is-bl" />
          <span className="rank-corner is-br" />
        </div>
      </div>
      <GmFab />
    </ControlProvider>
  );
}
