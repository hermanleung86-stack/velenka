import { createFileRoute } from "@tanstack/react-router";
import { CombatDesk } from "@/components/combat-desk";

export const Route = createFileRoute("/dev/combat")({
  component: CombatPage,
});

function CombatPage() {
  return <CombatDesk />;
}
