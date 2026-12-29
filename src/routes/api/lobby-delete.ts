import { createFileRoute } from "@tanstack/react-router";
import { ensureHubLoaded, removeHubCharacter } from "@/lib/sheet/hub";

const DELETE_PASSWORD = "0309";

export const Route = createFileRoute("/api/lobby-delete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { id?: string; password?: string } | null;
        if (!body || body.password !== DELETE_PASSWORD) return new Response("密碼不對", { status: 403 });
        const id = String(body.id ?? "").trim();
        if (!id || id.length > 80) return new Response("找不到角色", { status: 400 });
        await ensureHubLoaded();
        await removeHubCharacter(id, true);
        return Response.json({ ok: true });
      },
    },
  },
});
