import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function ExportOverlay({
  kicker,
  title,
  onClose,
  children,
}: {
  kicker: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-bg/78 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[min(92dvh,920px)] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-2xl)] bg-surface shadow-[var(--shadow-card)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-3">
          <div className="min-w-0">
            <p className="kicker">{kicker}</p>
            <h2 className="font-serif text-xl leading-tight">{title}</h2>
          </div>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] hover:bg-elevated"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
