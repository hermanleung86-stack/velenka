import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/daily-sheet-push")({
  server: {
    handlers: {
      GET: async () => {
        const { getSessionUser } = await import("@/lib/auth/verify.server");
        const { isConfiguredGm } = await import("@/lib/auth/gm-allowlist");
        const user = await getSessionUser();
        if (!isConfiguredGm(user?.id)) return new Response("not found", { status: 404 });
        const { ensureDailySheetPush } = await import("@/lib/sheet/daily-push");
        ensureDailySheetPush();
        return Response.json({ ok: true });
      },
    },
  },
});
