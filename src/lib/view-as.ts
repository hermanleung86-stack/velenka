import { useEffect, useState } from "react";

export type ViewAs = "off" | "owner" | "guest";

const KEY = "velenka-view-as";

export function readViewAs(): ViewAs {
  if (typeof window === "undefined") return "off";
  const raw = window.localStorage.getItem(KEY);
  return raw === "owner" || raw === "guest" ? raw : "off";
}

export function writeViewAs(next: ViewAs) {
  window.localStorage.setItem(KEY, next);
  window.dispatchEvent(new Event("velenka-view-as"));
}

export function useViewAs() {
  const [value, setValue] = useState<ViewAs>("off");
  useEffect(() => {
    const read = () => setValue(readViewAs());
    read();
    window.addEventListener("velenka-view-as", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("velenka-view-as", read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return value;
}
