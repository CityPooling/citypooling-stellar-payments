"use client";

/**
 * Hook chico para el indicador de modo: en live lee la config pública del
 * servidor y expone qué está configurado (Trustless Work, Cosmos Pay, cuenta de
 * la plataforma). Lo usan el panel de demo y la página /dev/servicios.
 */

import { useEffect, useState } from "react";
import { servicesMode } from "@/services";
import type { PublicStellarConfig } from "./config";
import { getStellarPublicConfig } from "./runtime";

export interface StellarModeInfo {
  /** true en live (NEXT_PUBLIC_SERVICES distinto de "mock"). */
  enabled: boolean;
  config: PublicStellarConfig | null;
  /** "testnet" | "mock" (sin key de Trustless Work) | null (cargando, error o deshabilitado). */
  backend: "testnet" | "mock" | null;
  /** Mensaje si no se pudo leer la config del servidor. */
  error: string | null;
  /** Vuelve a pedir la config (después de un error). */
  retry: () => void;
}

export function useStellarMode(): StellarModeInfo {
  const enabled = servicesMode === "stellar";
  const [config, setConfig] = useState<PublicStellarConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    getStellarPublicConfig()
      .then((c) => {
        if (!active) return;
        setConfig(c);
        setError(null);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [enabled, attempt]);

  return {
    enabled,
    config,
    backend: config?.mode.trustlessWork ?? null,
    error,
    retry: () => setAttempt((n) => n + 1),
  };
}
