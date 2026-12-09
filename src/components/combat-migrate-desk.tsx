import { FoldSection } from "@/components/fold-section";

export function CombatMigrateDesk() {
  return (
    <FoldSection title="戰鬥規則" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        舊角色不再在這裡遷移。玩家第一次打開角色卡會看到「市民檔案更新」，自己按新版建角完成後才換成新規則。完成前不會改掉舊檔。
      </p>
    </FoldSection>
  );
}
