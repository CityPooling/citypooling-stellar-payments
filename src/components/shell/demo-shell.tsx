"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useDemoStore } from "@/store/demo-store";
import { DemoPanel } from "./demo-panel";

export function DemoShell({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    // Clave de antes de separar mock y live: su estado simulado no se reutiliza.
    try {
      localStorage.removeItem("cp-stellar-demo");
    } catch {
      /* sin acceso a localStorage: no hay nada que limpiar */
    }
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
        className="fixed top-1/3 right-0 z-[1100] flex h-10 w-8 items-center justify-center rounded-l-button bg-secondary/80 text-white shadow-soft lg:hidden"
      >
        <SlidersHorizontal size={18} />
      </button>
      {panelOpen && (
        <div className="fixed inset-0 z-[1200] flex items-start justify-end bg-black/40 p-3 lg:hidden" onClick={() => setPanelOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} onClickCapture={(e) => (e.target as HTMLElement).closest("button,a") && setTimeout(() => setPanelOpen(false), 0)}>
            <DemoPanel className="flex" />
          </div>
        </div>
      )}
    </div>
  );
}
