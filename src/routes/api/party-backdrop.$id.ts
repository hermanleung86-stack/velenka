import { createFileRoute } from "@tanstack/react-router";
import { servePartyBackdrop } from "@/lib/sheet/backdrop-db";

export const Route = createFileRoute("/api/party-backdrop/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => servePartyBackdrop(params.id),
    },
  },
});
