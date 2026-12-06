import { LoaderCircle } from "lucide-react";

export function SheetLoading({
  title = "正在開啟卷宗",
  detail = "從 Google Sheet 載入中，請稍候。",
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <main className="mx-auto flex min-h-full w-full flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="kicker">CITY OF VELENKA</p>
      <div className="rule-double w-12" />
      <LoaderCircle className="size-7 animate-spin text-accent" aria-hidden />
      <div>
        <p className="font-serif text-2xl">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">{detail}</p>
      </div>
    </main>
  );
}

export function LoadingBanner({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="mt-3 flex items-center gap-2 rounded-[var(--radius-md)] bg-elevated px-3 py-2.5 text-sm text-muted"
    >
      <LoaderCircle className="size-4 shrink-0 animate-spin text-accent" aria-hidden />
      {children}
    </p>
  );
}
