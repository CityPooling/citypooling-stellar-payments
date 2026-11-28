"use client";

import { useRef } from "react";
import { AmountForm } from "@/components/wallet/amount-form";
import { topUpSteps } from "@/data/actions";
import { servicesMode } from "@/services";

const live = servicesMode === "stellar";

export default function CargarPage() {
  // Id del movimiento de la recarga, para ir a pagarla al terminar.
  const created = useRef<string | null>(null);

  return (
    <AmountForm
      title="Cargar saldo"
      intro={
        live
          ? "Tu saldo es el USDC de tu wallet Stellar. Generamos un link de pago de Cosmos Pay por ese monto, con destino tu wallet, para pagarlo desde otra wallet, el celular o un exchange."
          : "Cargá USDC en tu wallet Stellar con Cosmos Pay. Podés pagar con transferencia o tarjeta y recibís USDC al instante."
      }
      presets={[5, 10, 20]}
      submitLabel="Cargar con Cosmos Pay"
      flowTitle="Cargando saldo"
      successTitle={live ? "Link de pago listo" : "¡Saldo cargado!"}
      buildSteps={(user, amount) => topUpSteps(user, amount, (id) => (created.current = id))}
      successHref={() => (live && created.current ? `/saldo/movimientos/${created.current}` : "/saldo")}
      continueLabel={live ? "Ver cómo pagarlo" : "Volver a Saldo"}
      footnote={
        <p className="text-center text-xs text-ink-muted">
          {live
            ? "En el paso siguiente tenés el QR y el link. La recarga queda pendiente y se acredita sola cuando el pago llega a la red."
            : "En la demo la carga es simulada: no se mueve dinero real."}
        </p>
      }
    />
  );
}
