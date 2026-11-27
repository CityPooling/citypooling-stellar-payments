import type { Services } from "./interfaces";
import { mockServices } from "./mock";
import { stellarServices } from "./stellar";

export type ServicesMode = "mock" | "stellar";

export const servicesMode: ServicesMode =
  process.env.NEXT_PUBLIC_SERVICES === "stellar" ? "stellar" : "mock";

export const services: Services = servicesMode === "stellar" ? stellarServices : mockServices;

export type * from "./interfaces";
