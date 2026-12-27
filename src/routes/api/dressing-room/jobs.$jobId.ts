import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/dressing-room/jobs/$jobId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { readDressingJob } = await import("@/lib/sheet/dressing-room.server");
        const job = await readDressingJob(params.jobId);
        if (!job) return new Response("找不到這次生成", { status: 404 });
        return Response.json(job);
      },
      POST: async ({ params }) => {
        try {
          const { getSessionUser } = await import("@/lib/auth/verify.server");
          const { retryDressingJob } = await import("@/lib/sheet/dressing-room.server");
          const user = await getSessionUser();
          const job = await retryDressingJob(params.jobId, user?.id ?? "");
          return Response.json(job);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "重試失敗" }, { status: 400 });
        }
      },
    },
  },
});
