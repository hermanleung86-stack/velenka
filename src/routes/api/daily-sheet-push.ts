import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/daily-sheet-push")({
  server: {
    handlers: {
      GET: async () => {
        const { ensureDailySheetPush } = await import("@/lib/sheet/daily-push");
        ensureDailySheetPush();
        return Response.json({ ok: true });
      },
    },
  },
});
