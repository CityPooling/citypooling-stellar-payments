"use client";

import { AmountForm } from "@/components/wallet/amount-form";
import { topUpSteps } from "@/data/actions";

export default function CargarPage() {
  return (
    <AmountForm
      title="Cargar saldo"
      intro="Cargá USDC en tu wallet Stellar con Cosmos Pay. Podés pagar con transferencia o tarjeta y recibís USDC al instante."
      presets={[5, 10, 20]}
      submitLabel="Cargar con Cosmos Pay"
      flowTitle="Cargando saldo"
      successTitle="¡Saldo cargado!"
      buildSteps={topUpSteps}
      footnote={<p className="text-center text-xs text-ink-muted">En la demo la carga es simulada: no se mueve dinero real.</p>}
    />
  );
}
