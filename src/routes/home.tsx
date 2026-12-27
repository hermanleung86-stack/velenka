// VELENKA /home 入口：將訪客送去靜態首頁 public/home/index.html
// 若 Grok 部署會直接 serve public/home/index.html 於 /home，可刪此檔。
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/home")({
  beforeLoad: () => {
    throw redirect({ href: "/home/index.html" });
  },
});
