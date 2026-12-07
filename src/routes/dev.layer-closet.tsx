import { createFileRoute } from "@tanstack/react-router";
import { LayerClosetDesk } from "@/components/layer-closet-desk";

export const Route = createFileRoute("/dev/layer-closet")({
  component: LayerClosetPage,
});

function LayerClosetPage() {
  return <LayerClosetDesk />;
}
