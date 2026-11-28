import type { Services } from "./interfaces";
import { mockServices } from "./mock";
import { stellarServices } from "./stellar";

export type ServicesMode = "mock" | "stellar";

/**
 * Live (Stellar testnet con Trustless Work y Cosmos Pay reales) por defecto. El
 * mock en memoria queda solo para quien lo pide explícito con NEXT_PUBLIC_SERVICES=mock
 * (y para los tests, ver vitest.config.mts).
 */
export const servicesMode: ServicesMode =
  process.env.NEXT_PUBLIC_SERVICES === "mock" ? "mock" : "stellar";

export const services: Services = servicesMode === "stellar" ? stellarServices : mockServices;

export type * from "./interfaces";
