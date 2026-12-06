import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { SheetLoading } from "@/components/sheet-loading";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultErrorComponent: AppErrorComponent,
    defaultPendingComponent: () => (
      <SheetLoading title="載入中" detail="正在讀取，請稍候。" />
    ),
    defaultPendingMs: 0,
  });
}