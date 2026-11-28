/**
 * Cliente de Trustless Work para el NAVEGADOR: implementa la misma interfaz
 * reenviando cada llamada a `POST /api/stellar/tw`, que del lado del servidor usa
 * el cliente REST real con la API key. Así el secreto nunca llega al browser.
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
import type { ResolveDisputePayload, TrustlessWorkClient, TwMethod } from "./client";

export class HttpTrustlessWorkClient implements TrustlessWorkClient {
  constructor(private readonly apiBase: string = "") {}

  private async call<T>(method: TwMethod, args: unknown): Promise<T> {
    const res = await fetch(`${this.apiBase}/api/stellar/tw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, args }),
    });
    const data = await res.json().catch(() => undefined);
    if (!res.ok) {
      throw new Error((data as { error?: string })?.error ?? `Falló /api/stellar/tw (${res.status})`);
    }
    return data as T;
  }

  deploySingleRelease(
    payload: InitializeSingleReleaseEscrowPayload,
  ): Promise<InitializeSingleReleaseEscrowResponse> {
    return this.call("deploySingleRelease", payload);
  }
  fundEscrow(payload: FundEscrowPayload): Promise<EscrowRequestResponse> {
    return this.call("fundEscrow", payload);
  }
  changeMilestoneStatus(
    payload: ChangeMilestoneStatusPayload,
  ): Promise<EscrowRequestResponse> {
    return this.call("changeMilestoneStatus", payload);
  }
  approveMilestone(payload: ApproveMilestonePayload): Promise<EscrowRequestResponse> {
    return this.call("approveMilestone", payload);
  }
  releaseFunds(
    payload: SingleReleaseReleaseFundsPayload,
  ): Promise<EscrowRequestResponse> {
    return this.call("releaseFunds", payload);
  }
  startDispute(
    payload: SingleReleaseStartDisputePayload,
  ): Promise<EscrowRequestResponse> {
    return this.call("startDispute", payload);
  }
  resolveDispute(payload: ResolveDisputePayload): Promise<EscrowRequestResponse> {
    return this.call("resolveDispute", payload);
  }
  sendTransaction(
    signedXdr: string,
  ): Promise<SendTransactionResponse & { contractId?: string }> {
    return this.call("sendTransaction", signedXdr);
  }
  getEscrowByContractId(
    contractId: string,
  ): Promise<GetEscrowsFromIndexerResponse> {
    return this.call("getEscrowByContractId", contractId);
  }
}
