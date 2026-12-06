import { useEffect, useRef, useState, type CSSProperties } from "react";
import { stablePortraitUrl } from "@/lib/sheet/portrait-url";
import { cn } from "@/lib/utils";

export function StickyPortrait({
  id,
  src,
  alt = "",
  className,
  fallback,
  style,
  priority = "auto",
}: {
  id: string;
  src?: string | null;
  alt?: string;
  className?: string;
  fallback?: string;
  style?: CSSProperties;
  priority?: "high" | "low" | "auto";
}) {
  const frozenId = useRef(id);
  const frozen = useRef<string | null>(null);
  const next = stablePortraitUrl(id, src ?? null) ?? src?.trim() ?? null;
  if (frozenId.current !== id) {
    frozenId.current = id;
    frozen.current = next;
  } else if (next && next !== frozen.current) {
    frozen.current = next;
  } else if (frozen.current == null && next) {
    frozen.current = next;
  }
  const url = frozen.current;
  const [failed, setFailed] = useState(0);
  const retrying = useRef(false);

  useEffect(() => {
    setFailed(0);
    retrying.current = false;
  }, [id, url]);

  if (!url || failed > 3) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-elevated font-serif text-subtle",
          className,
        )}
      >
        {(fallback || alt || id).slice(0, 1)}
      </div>
    );
  }

  const shown =
    failed === 0
      ? url
      : url.includes("?")
        ? `${url}&r=${failed}`
        : `${url}?r=${failed}`;

  return (
    <img
      key={`${id}:${shown}`}
      src={shown}
      alt={alt}
      className={className}
      style={style}
      decoding={priority === "high" ? "sync" : "async"}
      fetchPriority={priority === "auto" ? "auto" : priority}
      loading="eager"
      draggable={false}
      onError={() => {
        if (retrying.current) return;
        retrying.current = true;
        window.setTimeout(
          () => {
            retrying.current = false;
            setFailed((n) => n + 1);
          },
          failed === 0 ? 1200 : 2000,
        );
      }}
    />
  );
}
