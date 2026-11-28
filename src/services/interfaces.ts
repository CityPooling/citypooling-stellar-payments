import type {
  Booking,
  Dispute,
  DisputeReason,
  Escrow,
  StellarAddress,
  Transaction,
  TxResult,
  Usdc,
} from "@/domain/types";

export interface WalletConnection {
  address: StellarAddress;
  walletName: string;
  /** App de wallet usada (productId del módulo de Stellar Wallets Kit). Solo en live. */
  walletId?: string;
}

export interface WalletService {
  connect(): Promise<WalletConnection>;
  disconnect(): Promise<void>;
  getConnection(): WalletConnection | null;
  getBalance(address: StellarAddress): Promise<Usdc>;
}

export interface CreateEscrowInput {
  booking: Booking;
  passengerAddress: StellarAddress;
  driverAddress: StellarAddress;
}

export interface EscrowService {
  /** Despliega el contrato de escrow para una reserva. No mueve fondos. */
  create(input: CreateEscrowInput): Promise<TxResult<Escrow>>;
  /** El pasajero deposita el total de la reserva en el escrow. */
  fund(escrowId: string): Promise<TxResult<Escrow>>;
  /** El conductor marca el viaje como realizado. */
  markCompleted(escrowId: string): Promise<TxResult<Escrow>>;
  /** El pasajero aprueba el viaje realizado. */
  approve(escrowId: string): Promise<TxResult<Escrow>>;
  /** Libera los fondos al conductor, menos la comisión de la plataforma. */
  release(escrowId: string): Promise<TxResult<Escrow>>;
  /** Devuelve los fondos al pasajero (petición rechazada o cancelada). */
  refund(escrowId: string): Promise<TxResult<Escrow>>;
  get(escrowId: string): Promise<Escrow>;
}

export interface PaymentsService {
  /** Recarga USDC en la wallet del usuario (Cosmos Pay). */
  topUp(address: StellarAddress, amount: Usdc): Promise<TxResult<Transaction>>;
  /**
   * Consulta si una recarga pendiente ya se pagó y actualiza el movimiento
   * (acreditada / fallida). Solo existe donde las recargas son links de pago.
   */
  refreshTopUp?(transactionId: string): Promise<Transaction>;
  withdraw(address: StellarAddress, amount: Usdc): Promise<TxResult<Transaction>>;
  listTransactions(address: StellarAddress): Promise<Transaction[]>;
}

export interface OpenDisputeInput {
  escrowId: string;
  openedBy: StellarAddress;
  reason: DisputeReason;
  description: string;
  evidenceUrls: string[];
}

export interface ResolveDisputeInput {
  disputeId: string;
  passengerAmount: Usdc;
  driverAmount: Usdc;
  note: string;
}

export interface DisputeService {
  /** Congela el escrow y registra la disputa. */
  open(input: OpenDisputeInput): Promise<TxResult<Dispute>>;
  /** Solo el dispute resolver (CityPooling) puede resolver. Reparte los fondos del escrow. */
  resolve(input: ResolveDisputeInput): Promise<TxResult<Dispute>>;
  get(disputeId: string): Promise<Dispute>;
  list(): Promise<Dispute[]>;
}

export interface Services {
  wallet: WalletService;
  escrow: EscrowService;
  payments: PaymentsService;
  disputes: DisputeService;
}
