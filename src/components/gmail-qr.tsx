import { useEffect, useRef } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { signIn } from "@/lib/auth/client";

export async function startGmail(
  callbackURL = "/login",
  errorCallbackURL = "/login?googleError=1",
) {
  await signIn("grok-google", { callbackURL, errorCallbackURL });
}

export function GmailQr() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = `${window.location.origin}/login?gmail=1`;
    void QRCode.toCanvas(canvas, url, {
      margin: 1,
      width: 220,
      color: { dark: "#1c140c", light: "#f6efe2" },
    }).catch(() => toast.error("QR 沒有畫出來"));
  }, []);
  return (
    <section className="rounded-[var(--radius-sm)] border border-border p-3">
      <h3 className="font-serif text-lg">Gmail 登入碼</h3>
      <p className="mt-1 text-sm text-muted">給玩家掃。掃到會用 Gmail 登入，沒有帳號就直接註冊，然後填用戶ID。</p>
      <canvas ref={canvasRef} className="mt-3 rounded-[var(--radius-sm)]" />
    </section>
  );
}
