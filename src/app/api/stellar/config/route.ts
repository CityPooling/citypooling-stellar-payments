import { getServerConfig, toPublicConfig } from "@/services/stellar/config";
import { handle, ok } from "../_lib/http";

export const dynamic = "force-dynamic";

/** GET /api/stellar/config -> config pública (modo, red, USDC, direcciones). Sin secretos. */
export async function GET() {
  return handle(async () => ok(toPublicConfig(getServerConfig())));
}
