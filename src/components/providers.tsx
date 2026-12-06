import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ThemeProvider, TOAST_SURFACE, isLightTheme, useTheme } from "@/lib/theme";
import { RankThemeProvider } from "@/lib/rank-theme";
import { getSyncSettings } from "@/lib/sheet/server";
import { isLiveWebhook } from "@/lib/sheet/types";
import {
  readWebhook,
  setSharedWebhook,
  writeWebhook,
  writeWebhookOk,
} from "@/lib/sheet/overlay";

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 4_000,
            refetchOnWindowFocus: true,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RankThemeProvider>
        <WebhookBoot />
        {children}
        <ThemedToaster />
        </RankThemeProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function WebhookBoot() {
  const { data } = useQuery({
    queryKey: ["sync-settings"],
    queryFn: () => getSyncSettings(),
    staleTime: 60_000,
  });
  useEffect(() => {
    const local = readWebhook();
    if (!local) return;
    setSharedWebhook(local);
    writeWebhookOk(true);
  }, []);
  useEffect(() => {
    const url = data?.webhook?.trim() ?? "";
    if (!isLiveWebhook(url)) return;
    setSharedWebhook(url);
    writeWebhook(url);
    writeWebhookOk(true);
  }, [data]);
  return null;
}

function ThemedToaster() {
  const { theme } = useTheme();
  const surface = TOAST_SURFACE[theme];
  return (
    <Toaster
      theme={isLightTheme(theme) ? "light" : "dark"}
      position="top-center"
      toastOptions={{
        style: {
          background: surface.bg,
          color: surface.fg,
          border: `1px solid color-mix(in oklab, ${surface.fg} 12%, transparent)`,
        },
      }}
    />
  );
}
