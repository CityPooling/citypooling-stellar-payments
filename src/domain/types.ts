export type Role = "pasajero" | "conductor" | "admin";

export type StellarAddress = string;

/** Montos en USDC, con hasta 7 decimales como en Stellar. */
export type Usdc = number;

export interface Vehicle {
  model: string;
  color: string;
  plate: string;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  role: Role;
  avatarUrl?: string;
  rating: number;
  tripsCount: number;
  identityValidated: boolean;
  isNewUser: boolean;
  communityIds: string[];
  stellarAddress: StellarAddress;
  vehicle?: Vehicle;
}

export interface Community {
  id: string;
  name: string;
  shortName: string;
}

export interface Place {
  label: string;
  locality: string;
  lat: number;
  lng: number;
}

export type TripType = "unico" | "rutina";
export type TripDirection = "ida" | "vuelta";
export type TripStatus = "publicado" | "en_curso" | "finalizado" | "cancelado";

export interface Trip {
  id: string;
  driverId: string;
  communityId: string;
  type: TripType;
  direction: TripDirection;
  date: string;
  departureTime: string;
  arrivalTime: string;
  origin: Place;
  destination: Place;
  path: [number, number][];
  seatsTotal: number;
  pricePerSeat: Usdc;
  status: TripStatus;
}

export type BookingStatus =
  | "pendiente"
  | "aceptada"
  | "rechazada"
  | "cancelada"
  | "en_curso"
  | "completada";

export interface Booking {
  id: string;
  tripId: string;
  passengerId: string;
  pickup: Place;
  dropoff: Place;
  pickupTime: string;
  dropoffTime: string;
  tripCost: Usdc;
  serviceFee: Usdc;
  serviceFeeDiscountPct: number;
  status: BookingStatus;
  escrowId?: string;
  createdAt: string;
}

export type EscrowStatus =
  | "creado"
  | "fondeado"
  | "completado"
  | "aprobado"
  | "liberado"
  | "en_disputa"
  | "resuelto"
  | "reembolsado";

export type EscrowEventType =
  | "creado"
  | "fondeado"
  | "completado"
  | "aprobado"
  | "liberado"
  | "disputa_abierta"
  | "disputa_resuelta"
  | "reembolsado";

export interface EscrowEvent {
  type: EscrowEventType;
  at: string;
  txHash: string;
  actor: StellarAddress;
}

/**
 * Roles de Trustless Work: el pasajero aprueba, el conductor presta el servicio
 * y recibe, CityPooling resuelve disputas y firma la liberación.
 */
export interface EscrowRoles {
  approver: StellarAddress;
  serviceProvider: StellarAddress;
  receiver: StellarAddress;
  releaseSigner: StellarAddress;
  disputeResolver: StellarAddress;
  platformAddress: StellarAddress;
}

export interface Escrow {
  id: string;
  contractId: string;
  bookingId: string;
  amount: Usdc;
  platformFee: Usdc;
  roles: EscrowRoles;
  status: EscrowStatus;
  events: EscrowEvent[];
  createdAt: string;
}

export type TransactionType =
  | "recarga"
  | "retiro"
  | "escrow_fondeo"
  | "escrow_liberacion"
  | "escrow_reembolso"
  | "resolucion_disputa";

export interface Transaction {
  id: string;
  address: StellarAddress;
  type: TransactionType;
  /** Positivo si entra a la wallet, negativo si sale. */
  amount: Usdc;
  description: string;
  createdAt: string;
  txHash: string;
  bookingId?: string;
  escrowId?: string;
  /**
   * Solo recargas con Cosmos Pay en live: "pendiente" hasta que el pago llega a
   * la red (no suma saldo), "acreditada" cuando Cosmos lo confirma, "fallida" si
   * el link venció o se canceló. Sin status = movimiento ya acreditado.
   */
  status?: "pendiente" | "acreditada" | "fallida";
  /** Link de pago de Cosmos Pay de una recarga (para pagarla desde otra wallet). */
  payment?: { intentId: string; uri?: string; qr?: string };
}

export type DisputeReason =
  | "viaje_no_realizado"
  | "conductor_no_se_presento"
  | "pasajero_no_se_presento"
  | "ruta_distinta"
  | "cobro_incorrecto"
  /** Reembolso de una reserva fondeada que se canceló o rechazó (live: Trustless Work no tiene refund directo). */
  | "cancelacion"
  | "otro";

export type DisputeStatus = "abierta" | "en_revision" | "resuelta";

export interface DisputeResolution {
  passengerAmount: Usdc;
  driverAmount: Usdc;
  note: string;
  resolvedAt: string;
  txHash: string;
}

export interface Dispute {
  id: string;
  escrowId: string;
  bookingId: string;
  openedBy: StellarAddress;
  reason: DisputeReason;
  description: string;
  evidenceUrls: string[];
  status: DisputeStatus;
  createdAt: string;
  resolution?: DisputeResolution;
}

export interface TxResult<T> {
  txHash: string;
  explorerUrl: string;
  data: T;
}
