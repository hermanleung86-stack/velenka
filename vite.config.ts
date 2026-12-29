import { readdirSync, readFileSync, statSync, watch } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
// @ts-expect-error JS plugin alongside the TS vite config
import { grokPwaPlugin } from "./scripts/grok-pwa-plugin.mjs";
// @ts-expect-error JS plugin alongside the TS vite config
import { appEnvPlugin } from "./scripts/app-env-plugin.mjs";
import { isMigrationFile } from "./scripts/migration-plan.mjs";

/** The files `src/lib/db.ts` globs — same directory, same non-recursive scope. */
function hasGlobbedMigrations(root: string): boolean {
  try {
    return readdirSync(join(root, "migrations")).some(isMigrationFile);
  } catch {
    return false;
  }
}

/**
 * Finish PGLite bootstrap during dev-server setup (before traffic). Vite awaits
 * async `configureServer` hooks. Production: `src/lib/db` kicks `ensureDbReady`
 * on import.
 *
 * Vite awaiting the hook puts this on time-to-first-render, so an app with no
 * migrations — no schema to apply — skips it entirely rather than paying for a
 * PGLite instance it never queries.
 */
function pgliteBootstrapPlugin(): Plugin {
  return {
    name: "app-builder:pglite-bootstrap",
    apply: "serve",
    async configureServer(server) {
      if (!hasGlobbedMigrations(server.config.root)) return;
      try {
        const mod = (await server.ssrLoadModule("/src/lib/db.ts")) as {
          ensureDbReady?: () => Promise<void>;
        };
        if (typeof mod.ensureDbReady === "function") {
          await mod.ensureDbReady();
        }
      } catch (err) {
        console.error("[app-builder] DB bootstrap failed:", err);
        throw err;
      }
    },
  };
}

/**
 * Live-preview OAuth popup — handled HERE so the agent never has to create a
 * `/auth/popup` route (and cannot break it by scaffolding a React page that
 * paints the full app shell in the popup).
 *
 * `signIn` (client.ts) opens `/auth/popup?providerId=…` in a top-level window.
 * This middleware runs before TanStack Start, calls `handleAuthPopupRequest`,
 * and returns the 302 / completion HTML. Deployed apps do not use the popup
 * (full-page OAuth redirect), so `apply: "serve"` is enough.
 */
const ART_LIBRARY = "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main";

function artLibraryPlugin(): Plugin {
  const redirect = (url: string) => {
    const path = url.split("?", 1)[0] ?? "";
    const folders = ["/cutouts/", "/backgrounds/", "/portraits/", "/city/", "/maps/", "/fx/", "/gacha/", "/rooms/"];
    if (folders.some((prefix) => path.startsWith(prefix))) return ART_LIBRARY + path;
    if (path.startsWith("/spells/") && /\.(png|webp|jpe?g|gif)$/i.test(path)) return ART_LIBRARY + path;
    if (path.startsWith("/items/") && /\.(png|webp|jpe?g|gif|svg)$/i.test(path)) return ART_LIBRARY + path;
    if (/^\/estate-[^/]+\.(png|webp|jpe?g|gif)$/i.test(path)) return ART_LIBRARY + path;
    if (path === "/og.jpg" || path === "/jump-scare.jpg" || path === "/x-banner.jpg") return ART_LIBRARY + path;
    return "";
  };
  const attach = (middlewares: { use: (fn: (req: { url?: string }, res: { writeHead: (code: number, headers: Record<string, string>) => void; end: () => void }, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      const target = redirect(req.url ?? "");
      if (!target) return next();
      res.writeHead(302, { Location: target });
      res.end();
    });
  };
  return {
    name: "app-builder:art-library",
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

function freshPagesPlugin(): Plugin {
  return {
    name: "app-builder:fresh-pages",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?", 1)[0] ?? "";
        if (path === "/" || /\.(html|css|js|mjs)$/.test(path)) {
          const setHeader = res.setHeader.bind(res);
          res.setHeader = ((name, value) => {
            if (String(name).toLowerCase() === "cache-control") {
              return setHeader(name, "no-cache, must-revalidate");
            }
            return setHeader(name, value);
          }) as typeof res.setHeader;
          res.setHeader("cache-control", "no-cache, must-revalidate");
        }
        next();
      });
    },
  };
}

function cardPagesPlugin(): Plugin {
  const pages: Record<string, string> = {
    "/abilities": "abilities/index.html",
    "/items": "items/index.html",
    "/spells": "spells/index.html",
    "/spell-library": "spell-library/index.html",
    "/traits": "traits/index.html",
    "/relationships": "relationships/index.html",
    "/other": "other/index.html",
    "/world": "world/index.html",
    "/records": "records/index.html",
    "/gm-rest": "gm-rest/index.html",
    "/home": "home/index.html",
    "/home/scenario": "home/index.html",
  };
  return {
    name: "app-builder:card-pages",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathOnly = (req.url ?? "").split("?", 1)[0] ?? "";
        const key = pathOnly.length > 1 && pathOnly.endsWith("/") ? pathOnly.slice(0, -1) : pathOnly;
        const query = (req.url ?? "").split("?")[1] ?? "";
        const scenes = new Set(["/academy", "/border", "/agency", "/justice", "/noble"]);
        const lobby = scenes.has(key) || (key === "/lobby" && query.length === 0);
        const rel = lobby ? "hall/index.html" : pages[key];
        if (!rel || (req.method ?? "GET").toUpperCase() !== "GET") {
          next();
          return;
        }
        try {
          const html = readFileSync(join(server.config.root, "public", rel));
          res.statusCode = 200;
          res.setHeader("content-type", "text/html; charset=utf-8");
          res.setHeader("cache-control", "no-cache");
          res.end(html);
        } catch {
          next();
        }
      });
    },
  };
}

function publicStamp(root: string): string {
  let max = 0;
  const skip = new Set(["portraits", "cutouts", "downloads", "city"]);
  const walk = (dir: string) => {
    let entries: ReturnType<typeof readdirSync>;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || skip.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(html|css|js|mjs)$/.test(entry.name)) {
        try {
          const time = statSync(path).mtimeMs;
          if (time > max) max = time;
        } catch {
          /* gone */
        }
      }
    }
  };
  walk(root);
  return String(Math.floor(max));
}

function bustPublicAssets(html: string, root: string): string {
  return html.replace(
    /((?:href|src|srcset|imagesrcset|data-dark-src|data-dark-srcset|data-light-src|content)=["'][^"']*?|,\s*)(\/[^"'?#\s,]+\.(?:css|js|mjs|webp|png|jpe?g|gif|svg))(?:\?[^"'#\s,]*)?/gi,
    (match: string, pre: string, path: string) => {
      let version = "0";
      try {
        version = String(Math.floor(statSync(join(root, path.slice(1))).mtimeMs));
      } catch {
        return match;
      }
      return `${pre}${path}?v=${version}`;
    },
  );
}

function devHtmlReloadPlugin(): Plugin {
  const viteClient = '<script type="module" src="/@vite/client"></script>';
  return {
    name: "app-builder:dev-html-reload",
    apply: "serve",
    configureServer(server) {
      const root = join(server.config.root, "public");
      server.middlewares.use((req, res, next) => {
        const pathOnly = (req.url ?? "").split("?", 1)[0] ?? "";
        if (pathOnly !== "/__dev-stamp") {
          next();
          return;
        }
        res.statusCode = 200;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.end(publicStamp(root));
      });
      return () => {
        server.middlewares.stack.unshift({
          route: "",
          handle(req, res, next) {
            const pathOnly = (req.url ?? "").split("?", 1)[0] ?? "";
            const method = (req.method ?? "GET").toUpperCase();
            if (method !== "GET" && method !== "HEAD") {
              next();
              return;
            }
            if (
              pathOnly === "/__dev-stamp" ||
              pathOnly.startsWith("/@") ||
              pathOnly.startsWith("/src/") ||
              pathOnly.startsWith("/node_modules") ||
              /\.(png|jpe?g|webp|gif|svg|mp4|woff2?|map|ico|txt|json|wasm)$/i.test(pathOnly)
            ) {
              next();
              return;
            }
            let mode: "html" | "raw" = pathOnly.endsWith(".html") ? "html" : "raw";
            delete req.headers["if-none-match"];
            delete req.headers["if-modified-since"];
            const chunks: Buffer[] = [];
            const origSetHeader = res.setHeader.bind(res);
            const origWriteHead = res.writeHead.bind(res);
            const origWrite = res.write.bind(res);
            const origEnd = res.end.bind(res);
            const push = (chunk: unknown, encoding?: unknown) => {
              if (chunk == null || typeof chunk === "function") return;
              if (Buffer.isBuffer(chunk)) chunks.push(chunk);
              else if (typeof chunk === "string") chunks.push(Buffer.from(chunk, typeof encoding === "string" ? encoding : "utf8"));
              else if (chunk instanceof Uint8Array) chunks.push(Buffer.from(chunk));
            };
            res.setHeader = ((name: string, value: unknown) => {
              const key = String(name).toLowerCase();
              if (key === "content-type" && String(value).includes("text/html")) {
                mode = "html";
                try {
                  res.removeHeader("etag");
                  res.removeHeader("last-modified");
                } catch {
                  /* already sent */
                }
                origSetHeader("Cache-Control", "no-store");
              }
              if (mode === "html" && (key === "content-length" || key === "etag" || key === "last-modified")) return res;
              if (mode === "html" && key === "cache-control") return origSetHeader("Cache-Control", "no-store");
              return origSetHeader(name, value as never);
            }) as typeof res.setHeader;
            res.writeHead = ((status: number, reason?: unknown, headers?: unknown) => {
              const strip = (h: unknown) => {
                if (mode !== "html" || !h || typeof h !== "object" || Array.isArray(h)) return h;
                const copy = { ...(h as Record<string, unknown>) };
                for (const key of Object.keys(copy)) {
                  const lower = key.toLowerCase();
                  if (lower === "content-length" || lower === "etag" || lower === "last-modified") delete copy[key];
                }
                copy["Cache-Control"] = "no-store";
                return copy;
              };
              const code = mode === "html" && status === 304 ? 200 : status;
              if (typeof reason === "string") return origWriteHead(code, reason, strip(headers) as never);
              return origWriteHead(code, strip(reason) as never);
            }) as typeof res.writeHead;
            res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
              const done = typeof encoding === "function" ? encoding : cb;
              const enc = typeof encoding === "string" ? encoding : undefined;
              if (mode !== "html") {
                if (typeof done === "function") return origWrite(chunk as never, enc as never, done as never);
                if (enc) return origWrite(chunk as never, enc as never);
                return origWrite(chunk as never);
              }
              push(chunk, enc);
              if (typeof done === "function") (done as () => void)();
              return true;
            }) as typeof res.write;
            res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
              const done = typeof encoding === "function" ? encoding : cb;
              const enc = typeof encoding === "string" ? encoding : undefined;
              if (mode !== "html") {
                if (typeof done === "function") return origEnd(chunk as never, done as never);
                if (enc) return origEnd(chunk as never, enc as never);
                return origEnd(chunk as never);
              }
              push(chunk, enc);
              let html = Buffer.concat(chunks).toString("utf8");
              if (html.includes("</body>")) {
                html = bustPublicAssets(html, root);
                if (!html.includes("data-dev-reload")) {
                  const stamp = publicStamp(root);
                  const client = html.includes("/@vite/client") ? "" : viteClient;
                  const guard =
                    `<script data-dev-reload>(function(){var s=${JSON.stringify(stamp)};function t(){fetch("/__dev-stamp",{cache:"no-store"}).then(function(r){return r.text()}).then(function(n){if(n&&n!==s)location.reload()}).catch(function(){})}setInterval(t,1200)})();</script>`;
                  html = html.replace("</body>", `${guard}${client}</body>`);
                }
              }
              const body = Buffer.from(html);
              if (!res.headersSent) {
                origSetHeader("cache-control", "no-store");
                origSetHeader("Content-Length", body.length);
              }
              if (typeof done === "function") return origEnd(body, done as () => void);
              return origEnd(body);
            }) as typeof res.end;
            next();
          },
        });
      };
    },
  };
}

function publicReloadPlugin(): Plugin {
  return {
    name: "app-builder:public-reload",
    apply: "serve",
    configureServer(server) {
      const root = join(server.config.root, "public");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const watcher = watch(root, { recursive: true }, (_event, filename) => {
        if (!filename || !/\.(html|css|js|mjs)$/.test(String(filename))) return;
        clearTimeout(timer);
        timer = setTimeout(() => server.ws.send({ type: "full-reload" }), 80);
      });
      server.httpServer?.once("close", () => watcher.close());
    },
  };
}

function authPopupPlugin(): Plugin {
  return {
    name: "app-builder:auth-popup",
    apply: "serve",
    configureServer(server) {
      // Register immediately (not in a returned post-hook) so we run BEFORE
      // TanStack Start / the SPA HTML fallback. A model-authored
      // `src/routes/auth/popup.tsx` React page must never win this path.
      server.middlewares.use(async (req, res, next) => {
        try {
          const rawUrl = req.url ?? "";
          const pathOnly = rawUrl.split("?", 1)[0] ?? "";
          if (pathOnly !== "/auth/popup") {
            next();
            return;
          }
          if ((req.method ?? "GET").toUpperCase() !== "GET") {
            res.statusCode = 405;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("Method Not Allowed");
            return;
          }

          const host = String(
            req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost:8080",
          );
          const proto = String(
            req.headers["x-forwarded-proto"] ??
              ((req.socket as { encrypted?: boolean } | undefined)?.encrypted ? "https" : "http"),
          );
          const requestHeaders = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (value === undefined) continue;
            if (Array.isArray(value)) {
              for (const v of value) requestHeaders.append(key, v);
            } else {
              requestHeaders.set(key, value);
            }
          }
          // Ensure Host is the public preview host so Better Auth's dynamic
          // baseURL / redirect_uri match the popup origin.
          if (!requestHeaders.has("host")) requestHeaders.set("host", host);

          const request = new Request(`${proto}://${host}${rawUrl}`, {
            method: "GET",
            headers: requestHeaders,
          });

          const mod = (await server.ssrLoadModule("/src/lib/auth/popup.server.ts")) as {
            handleAuthPopupRequest: (req: Request) => Promise<Response>;
          };
          const response = await mod.handleAuthPopupRequest(request);

          res.statusCode = response.status;
          // Preserve multiple Set-Cookie headers (OAuth state + session).
          const setCookies =
            typeof response.headers.getSetCookie === "function"
              ? response.headers.getSetCookie()
              : [];
          response.headers.forEach((value, key) => {
            if (key.toLowerCase() === "set-cookie") return;
            res.setHeader(key, value);
          });
          for (const cookie of setCookies) {
            res.appendHeader("set-cookie", cookie);
          }
          const body = Buffer.from(await response.arrayBuffer());
          res.end(body);
        } catch (err) {
          console.error("[app-builder] /auth/popup handler failed:", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("auth popup failed");
          }
        }
      });
    },
  };
}

// `0.0.0.0:8080` is the live-preview contract — don't change host/port.
// The dev server starts once `src/router.tsx` and `src/routes/` exist — see
// AGENTS.md § "First scaffold".
export default defineConfig(({ command, isPreview }) => ({
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
    watch: {
      ignored: ["**/.data/**", "**/artifacts/**", "**/src/data/hub/**", "**/public/portraits/**"],
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 8081,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  optimizeDeps: {
    exclude: ["@imgly/background-removal", "onnxruntime-web"],
  },
  plugins: [
    pgliteBootstrapPlugin(),
    // Before tanstackStart so /auth/popup never falls through to the SPA.
    authPopupPlugin(),
    freshPagesPlugin(),
    artLibraryPlugin(),
    cardPagesPlugin(),
    publicReloadPlugin(),
    devHtmlReloadPlugin(),
    // Dev-only /__app-env, read by scripts/check-auth-invariant.mjs.
    appEnvPlugin(),
    // PWA head + ?install=1 tutorial page; runs before Start/Nitro.
    grokPwaPlugin(),
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            preset: "vercel",
            // Auto-registers server/middleware/* (the PWA install page +
            // manifest + head-tag middleware). Nitro v3 defaults serverDir to
            // false, so removing this silently unwires /?install=1 on deploys.
            serverDir: "./server",
          }),
        ]
      : []),
    viteReact(),
  ],
}));
