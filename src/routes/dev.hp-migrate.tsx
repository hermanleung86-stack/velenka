import { createFileRoute } from "@tanstack/react-router";
import { HpMigrationDesk } from "@/components/hp-migration-desk";

export const Route = createFileRoute("/dev/hp-migrate")({
  component: HpMigrationPage,
});

function HpMigrationPage() {
  return <HpMigrationDesk />;
}
