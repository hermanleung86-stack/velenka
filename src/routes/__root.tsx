import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { AppProviders } from "@/components/providers";
import { CityFrame } from "@/components/city-frame";
import { DeskShell } from "@/components/desk-shell";
import { getRulesFn } from "@/lib/sheet/rules";
import appCss from "../styles.css?url";

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Cormorant+Garamond:wght@500&family=Great+Vibes&family=Liu+Jian+Mao+Cao&family=Ma+Shan+Zheng&family=Noto+Sans+TC:wght@400;500;600;700&family=Noto+Serif+TC:wght@500;600;700&family=Playfair+Display:ital,wght@1,600&family=ZCOOL+KuaiLe&family=ZCOOL+QingKe+HuangYou&display=swap";
const APP_NAME = "VELENKA";

const THEME_BOOT = `(function(){try{var t=localStorage.getItem("velenka-theme-v3");if(t==="bloom"||t==="dusk")t="paper";if(t==="lake")t="sky";var ok=["sky","rose","paper","ink"];document.documentElement.setAttribute("data-theme",ok.indexOf(t)>=0?t:"ink");var m=localStorage.getItem("velenka-rank-mode");if(m==="rank")document.documentElement.setAttribute("data-rank-mode","rank");document.documentElement.removeAttribute("data-mini-talk");}catch(e){document.documentElement.setAttribute("data-theme","ink");}})();`;

export const Route = createRootRoute({
  loader: () => getRulesFn(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1",
      },
      { title: APP_NAME },
      { name: "theme-color", content: "#12100e" },
      {
        name: "description",
        content: "瓦倫卡市民檔案 — 都市的角色卷宗，與 Google Sheet 同步",
      },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="zh-Hant" data-theme="ink" suppressHydrationWarning>
      <head>
        <HeadContent />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONT_HREF} media="print" onLoad={(event) => { event.currentTarget.media = "all"; }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="antialiased">
        <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden>
          <filter id="ink-hairline" x="-3%" y="-3%" width="106%" height="106%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="dilate" radius="0.4" result="edge" />
            <feFlood floodColor="#000" result="ink" />
            <feComposite in="ink" in2="edge" operator="in" result="line" />
            <feComposite in="SourceGraphic" in2="line" operator="over" />
          </filter>
          <filter id="ink-white" x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="dilate" radius="0.7" result="edge" />
            <feFlood floodColor="#fff" result="ink" />
            <feComposite in="ink" in2="edge" operator="in" result="line" />
            <feComposite in="SourceGraphic" in2="line" operator="over" />
          </filter>
        </svg>
        <PreviewHostBridge />
        <AuthProvider>
          <AppProviders>
            <CityFrame />
            <DeskShell>
              <Outlet />
            </DeskShell>
          </AppProviders>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
