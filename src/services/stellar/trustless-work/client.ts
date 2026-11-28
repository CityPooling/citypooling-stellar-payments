/**
 * Interfaz fina sobre el subconjunto de la API de escrow single-release de
 * Trustless Work que usa CityPooling. La implementan:
 *   - RestTrustlessWorkClient (real, pega a https://dev.api.trustlesswork.com) [servidor]
 *   - MockTrustlessWorkClient (simulación en memoria para modo mock) [cliente/servidor]
 *   - HttpTrustlessWorkClient (proxy del navegador a /api/stellar/tw) [cliente]
 *
 * Todas las formas de request/response vienen de `@trustless-work/escrow/types`,
 * verificadas contra el SDK compilado de @trustless-work/escrow@3.0.5.
 */

import type {
  ApproveMilestonePayload,
  ChangeMilestoneStatusPayload,
  EscrowRequestResponse,
  FundEscrowPayload,
  GetEscrowsFromIndexerResponse,
  InitializeSingleReleaseEscrowPayload,
  InitializeSingleReleaseEscrowResponse,
  SendTransactionResponse,
  SingleReleaseReleaseFundsPayload,
  SingleReleaseStartDisputePayload,
} from "@trustless-work/escrow/types";

/**
 * Payload de resolve-dispute. La SDK tipa `distributions` como tupla de un solo
 * elemento, pero el endpoint real reparte entre varios receptores (el comentario
 * del tipo dice "Distributions ... to the receivers"), así que usamos un array.
 */
export interface ResolveDisputePayload {
  contractId: string;
  disputeResolver: string;
  distributions: { address: string; amount: number }[];
}

/** Nombres de método válidos del cliente (allowlist para el proxy HTTP). */
export const TW_METHODS = [
  "deploySingleRelease",
  "fundEscrow",
  "changeMilestoneStatus",
  "approveMilestone",
  "releaseFunds",
  "startDispute",
  "resolveDispute",
  "sendTransaction",
  "getEscrowByContractId",
] as const;

export type TwMethod = (typeof TW_METHODS)[number];

export interface TrustlessWorkClient {
  /** POST /deployer/single-release -> XDR sin firmar + contractId determinístico. */
  deploySingleRelease(
    payload: InitializeSingleReleaseEscrowPayload,
  ): Promise<InitializeSingleReleaseEscrowResponse>;

  /** POST /escrow/single-release/fund-escrow */
  fundEscrow(payload: FundEscrowPayload): Promise<EscrowRequestResponse>;

  /** POST /escrow/single-release/change-milestone-status (solo serviceProvider) */
  changeMilestoneStatus(
    payload: ChangeMilestoneStatusPayload,
  ): Promise<EscrowRequestResponse>;

  /** POST /escrow/single-release/approve-milestone (solo approver) */
  approveMilestone(payload: ApproveMilestonePayload): Promise<EscrowRequestResponse>;

  /** POST /escrow/single-release/release-funds (solo releaseSigner) */
  releaseFunds(
    payload: SingleReleaseReleaseFundsPayload,
  ): Promise<EscrowRequestResponse>;

  /** POST /escrow/single-release/dispute-escrow */
  startDispute(
    payload: SingleReleaseStartDisputePayload,
  ): Promise<EscrowRequestResponse>;

  /** POST /escrow/single-release/resolve-dispute (solo disputeResolver) */
  resolveDispute(payload: ResolveDisputePayload): Promise<EscrowRequestResponse>;

  /** POST /helper/send-transaction -> envía un XDR firmado a la red. */
  sendTransaction(
    signedXdr: string,
  ): Promise<SendTransactionResponse & { contractId?: string }>;

  /** GET /helper/get-escrow-by-contract-ids -> estado indexado del escrow. */
  getEscrowByContractId(
    contractId: string,
  ): Promise<GetEscrowsFromIndexerResponse>;
}
