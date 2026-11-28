"use client";

/**
 * Hook chico para el indicador de modo: cuando NEXT_PUBLIC_SERVICES=stellar, lee
 * la config pública del servidor y expone si el backend corre contra testnet
 * (real) o en mock. Lo usan el panel de demo y la página /dev/servicios.
 */

import { useEffect, useState } from "react";
import { servicesMode } from "@/services";
import type { PublicStellarConfig } from "./config";
import { getStellarPublicConfig } from "./runtime";

export interface StellarModeInfo {
  /** true cuando NEXT_PUBLIC_SERVICES=stellar. */
  enabled: boolean;
  config: PublicStellarConfig | null;
  /** "testnet" | "mock" | null (mientras carga o si no está habilitado). */
  backend: "testnet" | "mock" | null;
}

export function useStellarMode(): StellarModeInfo {
  const enabled = servicesMode === "stellar";
  const [config, setConfig] = useState<PublicStellarConfig | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    getStellarPublicConfig()
      .then((c) => {
        if (active) setConfig(c);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  return { enabled, config, backend: config?.mode.trustlessWork ?? null };
}
