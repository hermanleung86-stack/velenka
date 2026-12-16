// Pages, styles and scripts are edited in place. Do not let the host
// keep an old copy after a publish.
interface FreshEvent {
  url: URL;
}

export default async function freshStatic(event: FreshEvent, next: () => Promise<Response | undefined>) {
  const response = await next();
  if (!(response instanceof Response)) return response;
  const path = event.url.pathname;
  const fresh = path === "/" || /\.(html|css|js|mjs)$/.test(path);
  if (!fresh) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-cache, must-revalidate");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
