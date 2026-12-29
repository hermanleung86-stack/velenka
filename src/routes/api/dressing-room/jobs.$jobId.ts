import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/dressing-room/jobs/$jobId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (params.jobId === "looks") {
          const id = new URL(request.url).searchParams.get("id") || "";
          if (!id) return Response.json({ error: "缺少角色" }, { status: 400 });
          const { wardrobeSnapshot } = await import("@/lib/sheet/dressing-room.server");
          return Response.json(await wardrobeSnapshot(id));
        }
        const { readDressingJob } = await import("@/lib/sheet/dressing-room.server");
        const job = await readDressingJob(params.jobId);
        if (!job) return new Response("找不到這次生成", { status: 404 });
        return Response.json(job);
      },
      POST: async ({ params, request }) => {
        try {
          const { getSessionUser } = await import("@/lib/auth/verify.server");
          const user = await getSessionUser().catch(() => null);
          if (params.jobId === "start") {
            const body = (await request.json()) as {
              id?: string;
              pick?: {
                top: string;
                bottom: string;
                shoes: string;
                accessory: string;
                hair: string;
                expression: string;
                pose: string;
              };
              clerkPin?: string;
            };
            if (!body.id || !body.pick) return Response.json({ error: "缺少角色或配件" }, { status: 400 });
            const { enqueueDressingJob } = await import("@/lib/sheet/dressing-room.server");
            const started = await enqueueDressingJob(body.id, body.pick, body.clerkPin, user?.id ?? "");
            return Response.json(started);
          }
          if (params.jobId === "drop") {
            const body = (await request.json()) as { id?: string; lookId?: string };
            if (!body.id || !body.lookId) return Response.json({ error: "缺少造型" }, { status: 400 });
            const { deleteDressingLook } = await import("@/lib/sheet/dressing-room.server");
            return Response.json(await deleteDressingLook(body.id, body.lookId));
          }
          if (params.jobId === "wear") {
            const body = (await request.json()) as { id?: string; lookId?: string; asset?: string };
            if (!body.id || (!body.lookId && !body.asset)) return Response.json({ error: "缺少造型" }, { status: 400 });
            const { wearWardrobe } = await import("@/lib/sheet/dressing-room.server");
            return Response.json(await wearWardrobe(body.id, { lookId: body.lookId, asset: body.asset }, undefined, user?.id ?? ""));
          }
          const { retryDressingJob } = await import("@/lib/sheet/dressing-room.server");
          const job = await retryDressingJob(params.jobId, user?.id ?? "");
          return Response.json(job);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "重試失敗" }, { status: 400 });
        }
      },
    },
  },
});
