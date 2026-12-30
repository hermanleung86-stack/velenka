import { createFileRoute } from "@tanstack/react-router";
import { listApprovedKaidan, submitKaidan } from "@/lib/sheet/admin-desks";

export const Route = createFileRoute("/api/kaidan")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json({ ok: true, rows: await listApprovedKaidan() });
        } catch {
          return Response.json({ ok: true, rows: [] });
        }
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as {
          title?: string;
          place?: string;
          content?: string;
          nickname?: string;
        } | null;
        if (!body) return Response.json({ ok: false, error: "投稿格式不對" }, { status: 400 });
        try {
          const result = await submitKaidan({
            title: String(body.title ?? ""),
            place: String(body.place ?? ""),
            content: String(body.content ?? ""),
            nickname: String(body.nickname ?? ""),
          });
          return Response.json({ ok: true, id: result.id });
        } catch (error) {
          return Response.json(
            { ok: false, error: error instanceof Error ? error.message : "投稿失敗" },
            { status: 400 },
          );
        }
      },
    },
  },
});
