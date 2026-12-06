import { useEffect, useState } from "react";

export function useLiveInterval(ms: number, enabled = true): number | false {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  if (!enabled || !visible) return false;
  return ms;
}
