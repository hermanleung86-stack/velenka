import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import { loadAdventureFn, prepPartyFn } from "@/lib/sheet/server";

export function StartDesk({ onOpenDesk }: { onOpenDesk?: (desk: "party") => void }) {
  const queryClient = useQueryClient();
  const adventure = useQuery({
    queryKey: ["adventure"],
    queryFn: () => loadAdventureFn(),
  });
  const [lines, setLines] = useState<string[]>([]);

  const count = adventure.data?.length ?? 0;
  const prep = useMutation({
    mutationFn: (kind: "hp" | "energy" | "stress") => prepPartyFn({ data: { kind } }),
    onSuccess: (result) => {
      setLines(result.lines);
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      void queryClient.invalidateQueries({ queryKey: ["party-live"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      toast.success("已更新這次隊伍");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "沒有更新");
    },
  });

  return (
    <FoldSection title="開始遊戲" className="mt-8">
      <p className="kicker">這次隊伍</p>
      <p className="max-w-xl text-sm leading-relaxed text-muted">
        {count > 0 ? `現在 ${count} 人。` : "還沒有組隊。"}
      </p>
      {count === 0 && onOpenDesk ? (
        <button type="button" onClick={() => onOpenDesk("party")} className="mt-3 min-h-11 rounded-[var(--radius-sm)] bg-accent px-4 text-sm text-accent-fg transition-opacity hover:opacity-85">
          去組隊勾選今晚上場嘅人 ›
        </button>
      ) : null}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Button
          type="button"
          className="h-auto flex-col items-start gap-1 px-4 py-4 text-left"
          disabled={prep.isPending || count === 0}
          onClick={() => prep.mutate("hp")}
        >
          <span>生命回滿</span>
        </Button>
        <Button
          type="button"
          className="h-auto flex-col items-start gap-1 px-4 py-4 text-left"
          disabled={prep.isPending || count === 0}
          onClick={() => prep.mutate("energy")}
        >
          <span>能量回滿</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-auto flex-col items-start gap-1 px-4 py-4 text-left"
          disabled={prep.isPending || count === 0}
          onClick={() => prep.mutate("stress")}
        >
          <span>壓力上限加成</span>
        </Button>
      </div>
      {lines.length > 0 ? (
        <ul className="mt-4 space-y-1 text-sm text-muted">
          {lines.map((line, index) => (
            <li key={`${index}-${line}`}>{line}</li>
          ))}
        </ul>
      ) : null}
    </FoldSection>
  );
}
