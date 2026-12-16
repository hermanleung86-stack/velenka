import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { getRulesFn, setPaletteFn } from "@/lib/sheet/rules";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

export function ColorDesk() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn() });
  const [colors, setColors] = useState<string[]>([]);
  const [fonts, setFonts] = useState<string[]>([]);
  useEffect(() => {
    if (!rules.data) return;
    setColors(rules.data.colors);
    setFonts(rules.data.fonts);
  }, [rules.data]);

  const savePalette = useMutation({
    mutationFn: () => setPaletteFn({ data: { colors, fonts } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      toast.success("顏色和字形已保存");
    },
    onError: () => toast.error("保存失敗"),
  });

  return (
    <FoldSection title="顏色" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">十種顏色、十種字形。角色卡的自訂裡各自挑選，這裡只改這一組。</p>
      <FoldSection title="顏色" id="color-swatches" compact defaultOpen={false}>
      <div className="grid grid-cols-2 gap-2">
        {colors.map((color, index) => (
          <label key={`c-${index}`} className="flex items-center gap-2 text-xs text-muted">
            <input
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : "#f6f1e7"}
              onChange={(event) => setColors(colors.map((row, i) => (i === index ? event.target.value : row)))}
              className="size-9 shrink-0 bg-transparent"
            />
            <input
              value={color}
              onChange={(event) => setColors(colors.map((row, i) => (i === index ? event.target.value : row)))}
              className={field}
            />
          </label>
        ))}
      </div>
      </FoldSection>
      <FoldSection title="字形" compact defaultOpen={false}>
      <div className="space-y-2">
        {fonts.map((font, index) => (
          <label key={`f-${index}`} className="block text-xs text-muted">
            字形 {index + 1}
            <input
              value={font}
              onChange={(event) => setFonts(fonts.map((row, i) => (i === index ? event.target.value : row)))}
              className={`${field} mt-1`}
              style={{ fontFamily: font }}
            />
          </label>
        ))}
      </div>
      </FoldSection>
      <button
        type="button"
        disabled={savePalette.isPending || colors.length !== 10}
        onClick={() => savePalette.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        保存十款
      </button>
    </FoldSection>
  );
}
