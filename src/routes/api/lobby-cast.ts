import { createFileRoute } from "@tanstack/react-router";
import { getAccountFn } from "@/lib/sheet/account";
import { loadRoster } from "@/lib/sheet/server";
import { ensureDailyBackup } from "@/lib/sheet/backup";

export const Route = createFileRoute("/api/lobby-cast")({
  server: {
    handlers: {
      GET: async () => {
        ensureDailyBackup();
        const rows = await loadRoster();
        let account: { handle: string; display: string } | null = null;
        try {
          const view = await getAccountFn();
          if (view?.handle) account = { handle: view.handle, display: view.display || view.handle };
        } catch {
          account = null;
        }
        return Response.json({ account, rows });
      },
    },
  },
});
