export function mailReady() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim());
}

export async function sendResetCode(to: string, code: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (!key || !from) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "瓦倫卡市政廳重設碼",
      text: `你的重設碼是 ${code}。\n30 分鐘內有效。如果不是你申請的，可以不理這封信。`,
    }),
  });
  if (!res.ok) {
    console.error("reset mail failed", res.status);
    return false;
  }
  return true;
}
