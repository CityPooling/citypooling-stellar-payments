"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useDemoStore } from "@/store/demo-store";
import { DemoPanel } from "./demo-panel";

export function DemoShell({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    void Promise.resolve(useDemoStore.persist.rehydrate()).then(() => setHydrated(true));
  }, []);

  return (
    <div className="flex h-full items-center justify-center gap-10 sm:p-6">
      <DemoPanel className="hidden lg:flex" />
      <div className="phone relative flex h-full w-full flex-col overflow-hidden bg-surface sm:h-[min(844px,calc(100vh-48px))] sm:w-[390px] sm:rounded-[44px] sm:border-[10px] sm:border-secondary sm:shadow-card">
        {hydrated ? children : <div className="flex-1" />}
      </div>
      <button
        onClick={() => setPanelOpen(true)}
        aria-label="Abrir controles de demo"
        className="fixed top-2 right-2 z-40 flex h-9 w-9 items-center justify-center rounded-full bg-secondary/80 text-white shadow-soft lg:hidden"
      >
        <SlidersHorizontal size={18} />
      </button>
      {panelOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-end bg-black/40 p-3 lg:hidden" onClick={() => setPanelOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} onClickCapture={(e) => (e.target as HTMLElement).closest("button,a") && setTimeout(() => setPanelOpen(false), 0)}>
            <DemoPanel className="flex" />
          </div>
        </div>
      )}
    </div>
  );
}
