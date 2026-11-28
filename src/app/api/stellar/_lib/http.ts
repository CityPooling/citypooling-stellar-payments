/**
 * Helpers chicos para los route handlers de /api/stellar: respuestas JSON y
 * manejo uniforme de errores. Mantiene cada route finito.
 */

import { NextResponse } from "next/server";

export function ok(data: unknown): NextResponse {
  return NextResponse.json(data);
}

export function fail(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/** Envuelve un handler: los throws se vuelven JSON limpio en vez de stacks HTML. */
export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error inesperado del servidor";
    const status = typeof (err as { status?: number })?.status === "number"
      ? (err as { status: number }).status
      : 500;
    console.error("[api/stellar] error:", message);
    return fail(message, status >= 400 && status < 600 ? status : 500);
  }
}
