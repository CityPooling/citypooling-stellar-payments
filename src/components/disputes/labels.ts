import type { DisputeReason, DisputeStatus } from "@/domain/types";

export const REASON_LABEL: Record<DisputeReason, string> = {
  viaje_no_realizado: "El viaje no se realizó",
  conductor_no_se_presento: "El conductor no se presentó",
  pasajero_no_se_presento: "El pasajero no se presentó",
  ruta_distinta: "El recorrido no fue el acordado",
  cobro_incorrecto: "El monto no es correcto",
  cancelacion: "Reembolso por reserva cancelada o rechazada",
  otro: "Otro motivo",
};

export const PASSENGER_REASONS: DisputeReason[] = [
  "conductor_no_se_presento",
  "viaje_no_realizado",
  "ruta_distinta",
  "cobro_incorrecto",
  "otro",
];

export const DRIVER_REASONS: DisputeReason[] = ["pasajero_no_se_presento", "cobro_incorrecto", "otro"];

export const STATUS_LABEL: Record<DisputeStatus, { label: string; className: string }> = {
  abierta: { label: "Abierta", className: "bg-red-100 text-error" },
  en_revision: { label: "En revisión", className: "bg-cream text-selected" },
  resuelta: { label: "Resuelta", className: "bg-bg-green text-action" },
};
