import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getAccountFn } from "@/lib/sheet/account";
import { listCutoutsFn } from "@/lib/sheet/cutout";
import { characterCutoutPath } from "@/lib/sheet/portrait-url";
import { loadRoster } from "@/lib/sheet/server";

function avatarSrc(
  id: string,
  roster: { id: string; portrait: string | null }[],
  meta: Record<string, { zoom?: number; wornzoom?: number }> | undefined,
) {
  const entry = roster.find((row) => row.id.trim().toLowerCase() === id);
  if (!entry) return null;
  const row = meta?.[entry.id] ?? meta?.[entry.id.trim().toLowerCase()];
  if (row?.wornzoom) return characterCutoutPath(entry.id, "wornzoom", String(row.wornzoom));
  if (row?.zoom) return characterCutoutPath(entry.id, "zoom", String(row.zoom));
  return entry.portrait;
}

export function AccountButton() {
  const { user, isPending } = useCurrentUserState();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn(),
    enabled: Boolean(user),
  });
  const roster = useQuery({
    queryKey: ["roster"],
    queryFn: () => loadRoster(),
    enabled: Boolean(user && account.data?.ledger.avatar),
  });
  const cutouts = useQuery({
    queryKey: ["cutouts"],
    queryFn: () => listCutoutsFn(),
    enabled: Boolean(user && account.data?.ledger.avatar),
  });
  if (isPending) return <span className="w-16" />;
  if (!user) {
    return (
      <Link to="/login" className="shrink-0 px-3 font-serif text-sm">
        登入
      </Link>
    );
  }
  const label = account.data?.display || account.data?.handle || "帳號";
  const src = account.data?.ledger.avatar ? avatarSrc(account.data.ledger.avatar, roster.data ?? [], cutouts.data) : null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("velenka-open-account"))}
      className="flex shrink-0 items-center gap-1.5 px-2 font-serif text-sm"
    >
      {src ? <img src={src} alt="" className="size-9 rounded-full object-cover object-top" /> : null}
      {label}
    </button>
  );
}