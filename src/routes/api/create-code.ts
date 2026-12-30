import { createFileRoute } from "@tanstack/react-router";
import { redeemCreationCode } from "@/lib/sheet/admin-desks";

export const Route = createFileRoute("/api/create-code")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { code?: string } | null;
        try {
          await redeemCreationCode(String(body?.code ?? ""));
          return Response.json({ ok: true });
        } catch (error) {
          return Response.json(
            { ok: false, error: error instanceof Error ? error.message : "開卡密碼不正確" },
            { status: 400 },
          );
        }
      },
    },
  },
});
