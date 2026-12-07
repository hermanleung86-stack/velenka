import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/character-original/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getSessionUser } = await import("@/lib/auth/verify.server");
        const { originalImageResponse } = await import("@/lib/sheet/portrait-db");
        const user = await getSessionUser();
        return originalImageResponse(user?.id, params.id);
      },
    },
  },
});
