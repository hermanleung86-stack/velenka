// Published visits to / go to the official home. Preview hosts stay in the app.
interface EntranceEvent {
  url: URL;
  req: { method?: string; headers?: Headers };
}

const OFFICIAL = "https://velenka.xyz/home";

function hostName(event: EntranceEvent) {
  const raw =
    event.req.headers?.get("x-forwarded-host") ||
    event.req.headers?.get("host") ||
    event.url.host ||
    "";
  return raw.split(",")[0]?.trim().replace(/:\d+$/, "").toLowerCase() ?? "";
}

function stayHere(host: string) {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host === "grok-sandbox.com" ||
    host.endsWith(".grok-sandbox.com")
  );
}

export default function officialEntrance(event: EntranceEvent, next: () => unknown) {
  const method = (event.req.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return next();
  if (event.url.pathname !== "/") return next();
  if (stayHere(hostName(event))) return next();
  return Response.redirect(OFFICIAL, 307);
}
