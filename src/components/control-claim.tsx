import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getAccountFn } from "@/lib/sheet/account";
import { useGmEdit } from "@/components/gm-line";

type ControlValue = {
  tabId: string;
  mine: boolean;
  held: boolean;
  ready: boolean;
};

const ControlContext = createContext<ControlValue>({
  tabId: "",
  mine: false,
  held: false,
  ready: false,
});

export function useControl() {
  return useContext(ControlContext);
}

export function ControlProvider({ tabId, children }: { tabId: string; children: ReactNode }) {
  const id = tabId.trim();
  const session = useCurrentUserState();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn(),
    enabled: !session.isPending,
  });
  const mine = Boolean(id && account.data?.owned.includes(id.toLowerCase()));
  const value = useMemo<ControlValue>(
    () => ({ tabId: id, mine, held: mine, ready: !session.isPending }),
    [id, mine, session.isPending],
  );
  return <ControlContext.Provider value={value}>{children}</ControlContext.Provider>;
}

export function ControlClaim() {
  const { tabId, mine, ready } = useControl();
  const { user } = useCurrentUserState();
  const { on, clerk } = useGmEdit();
  if (!tabId || !ready) return null;
  if (tabId.startsWith("sheetlab-")) return null;
  if (on) return <span className="mr-3 text-xs text-muted">GM 編輯已開</span>;
  if (clerk) return <span className="mr-3 text-xs text-muted">後台還沒打開編輯</span>;
  if (!user) {
    return (
      <Link to="/login" className="mr-3 font-serif text-sm">
        登入後才能改
      </Link>
    );
  }
  return <span className="mr-3 text-xs text-muted">{mine ? "你的角色" : "不是你的角色"}</span>;
}
