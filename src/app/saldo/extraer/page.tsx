"use client";

import { AmountForm } from "@/components/wallet/amount-form";
import { withdrawSteps } from "@/data/actions";

export default function ExtraerPage() {
  return (
    <AmountForm
      title="Extraer saldo"
      intro="Retirá USDC de tu wallet. El monto en escrow no se puede extraer hasta que se libere."
      presets={[5, 10]}
      max={(balance) => balance}
      submitLabel="Extraer"
      flowTitle="Extrayendo saldo"
      successTitle="Extracción enviada"
      buildSteps={withdrawSteps}
    />
  );
}
