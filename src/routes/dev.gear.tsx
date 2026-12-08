import { createFileRoute } from "@tanstack/react-router";
import { GearDesk } from "@/components/gear-desk";

export const Route = createFileRoute("/dev/gear")({
  component: GearPage,
});

function GearPage() {
  return <GearDesk />;
}
