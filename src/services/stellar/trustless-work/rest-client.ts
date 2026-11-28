/**
 * Cliente REST real de Trustless Work (solo servidor).
 *
 * Los paths y el header `x-api-key` están verificados contra el SDK compilado de
 * @trustless-work/escrow@3.0.5 (es un wrapper fino de axios). Pegamos a la API
 * REST con fetch para que la API key quede en el servidor y no arrastrar React.
 *
 * Flujo de toda escritura: POST -> { unsignedTransaction } -> el cliente firma ->
 * POST /helper/send-transaction { signedXdr }.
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
import type { ResolveDisputePayload, TrustlessWorkClient } from "./client";

const ESCROW_TYPE = "single-release" as const;

export class TrustlessWorkApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "TrustlessWorkApiError";
  }
}

/**
 * Mensaje legible de un error de Trustless Work. La API es NestJS: `message`
 * puede venir como string o como array (errores de validación), y los errores
 * de negocio del contrato llegan como 500 con el detalle en `message`.
 */
export function twErrorMessage(status: number, body: unknown): string {
  const raw = (body as { message?: unknown } | undefined)?.message;
  const detail = Array.isArray(raw) ? raw.join(" · ") : typeof raw === "string" ? raw : "";
  if (status === 401 || status === 403) {
    return "Trustless Work rechazó la API key (TRUSTLESS_WORK_API_KEY inválida o de otra red).";
  }
  if (status === 429) {
    return "Trustless Work limitó las requests (50 por minuto). Esperá un momento y reintentá.";
  }
  return detail || `Falló la request a Trustless Work (${status})`;
}

export class RestTrustlessWorkClient implements TrustlessWorkClient {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    private readonly apiKey: string,
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    query?: Record<string, string>,
  ): Promise<T> {
    const url = new URL(this.baseUrl + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    }
    const res = await fetch(url.toString(), {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }

    if (!res.ok) {
      throw new TrustlessWorkApiError(twErrorMessage(res.status, parsed), res.status, parsed);
    }
    return parsed as T;
  }

  deploySingleRelease(
    payload: InitializeSingleReleaseEscrowPayload,
  ): Promise<InitializeSingleReleaseEscrowResponse> {
    return this.request("POST", `/deployer/${ESCROW_TYPE}`, payload);
  }

  fundEscrow(payload: FundEscrowPayload): Promise<EscrowRequestResponse> {
    return this.request("POST", `/escrow/${ESCROW_TYPE}/fund-escrow`, payload);
  }

  changeMilestoneStatus(
    payload: ChangeMilestoneStatusPayload,
  ): Promise<EscrowRequestResponse> {
    return this.request(
      "POST",
      `/escrow/${ESCROW_TYPE}/change-milestone-status`,
      payload,
    );
  }

  approveMilestone(
    payload: ApproveMilestonePayload,
  ): Promise<EscrowRequestResponse> {
    return this.request("POST", `/escrow/${ESCROW_TYPE}/approve-milestone`, payload);
  }

  releaseFunds(
    payload: SingleReleaseReleaseFundsPayload,
  ): Promise<EscrowRequestResponse> {
    return this.request("POST", `/escrow/${ESCROW_TYPE}/release-funds`, payload);
  }

  startDispute(
    payload: SingleReleaseStartDisputePayload,
  ): Promise<EscrowRequestResponse> {
    return this.request("POST", `/escrow/${ESCROW_TYPE}/dispute-escrow`, payload);
  }

  resolveDispute(payload: ResolveDisputePayload): Promise<EscrowRequestResponse> {
    return this.request("POST", `/escrow/${ESCROW_TYPE}/resolve-dispute`, payload);
  }

  sendTransaction(
    signedXdr: string,
  ): Promise<SendTransactionResponse & { contractId?: string }> {
    return this.request("POST", `/helper/send-transaction`, { signedXdr });
  }

  async getEscrowByContractId(
    contractId: string,
  ): Promise<GetEscrowsFromIndexerResponse> {
    const result = await this.request<
      GetEscrowsFromIndexerResponse[] | GetEscrowsFromIndexerResponse
    >("GET", `/helper/get-escrow-by-contract-ids`, undefined, {
      // La API espera la lista con corchetes (así la serializa axios en el SDK
      // oficial); `contractIds=` a secas responde 400 "Validation failed".
      "contractIds[]": contractId,
      validateOnChain: "true",
    });
    const escrow = Array.isArray(result) ? result[0] : result;
    if (!escrow) {
      throw new TrustlessWorkApiError(`Escrow ${contractId} no encontrado`, 404, result);
    }
    return escrow;
  }
}
