import { createFileRoute } from "@tanstack/react-router";
import { EncounterDesk } from "@/components/encounter-desk";

export const Route = createFileRoute("/dev/encounter")({
  component: EncounterPage,
});

function EncounterPage() {
  return <EncounterDesk />;
}
