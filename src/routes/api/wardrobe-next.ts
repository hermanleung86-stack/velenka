import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/wardrobe-next")({
  server: {
    handlers: {
      POST: async () => new Response("生圖已關閉。請由 GM 上傳 GPT 成品。", { status: 410 }),
    },
  },
});
