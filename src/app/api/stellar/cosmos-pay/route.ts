/**
 * POST /api/stellar/cosmos-pay
 * Proxy del lado del servidor hacia Cosmos Pay. El navegador manda { method, args }
 * y acá se usa el proveedor real (con el Bearer del env) o el mock. La API key
 * nunca llega al browser.
 */

import { getServerConfig } from "@/services/stellar/config";
import { getPaymentProvider } from "@/services/stellar/payments/factory";
import {
  COSMOS_METHODS,
  type CosmosMethod,
  type CreatePaymentIntentInput,
} from "@/services/stellar/payments/provider";
import { fail, handle, ok } from "../_lib/http";

export const dynamic = "force-dynamic";

interface Body {
  method: CosmosMethod;
  args: unknown;
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body || !COSMOS_METHODS.includes(body.method)) {
      return fail(`Método de Cosmos Pay inválido: ${body?.method}`, 400);
    }
    const provider = getPaymentProvider(getServerConfig());
    const { method, args } = body;

    switch (method) {
      case "createPaymentIntent":
        return ok(await provider.createPaymentIntent(args as CreatePaymentIntentInput));
      case "getPaymentIntent":
        return ok(await provider.getPaymentIntent(args as string));
      case "createOnRampSession":
        return ok(
          await provider.createOnRampSession(
            args as { amount: string; fiatCurrency?: string; destination?: string },
          ),
        );
      default: {
        const _exhaustive: never = method;
        return fail(`Método no soportado: ${_exhaustive}`, 400);
      }
    }
  });
}
