"use client";

import { Lock, ShieldCheck, Scale, X } from "lucide-react";

const POINTS = [
  {
    icon: Lock,
    title: "Tu pago queda en un escrow",
    text: "Al enviar la petición, el total se deposita en un contrato en la red Stellar. Ni el conductor ni CityPooling pueden tocarlo.",
  },
  {
    icon: ShieldCheck,
    title: "Se libera cuando confirmás el viaje",
    text: "Cuando el viaje termina, lo aprobás y el contrato le paga al conductor. Si te rechazan o cancelás a tiempo, vuelve a tu wallet.",
  },
  {
    icon: Scale,
    title: "Si algo sale mal, abrís una disputa",
    text: "Los fondos quedan congelados y CityPooling decide cómo repartirlos. Todo queda registrado en la blockchain.",
  },
];

export function HowPaymentWorks({ onClose }: { onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-[1000] flex items-end bg-black/40" onClick={onClose}>
      <div className="w-full rounded-t-sheet bg-surface px-5 pt-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-[22px] font-bold">¿Cómo funciona el pago?</h2>
          <button onClick={onClose} aria-label="Cerrar" className="p-2">
            <X size={24} />
          </button>
        </div>
        <ul className="mt-4 flex flex-col gap-5">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bg-green text-action">
                <Icon size={22} />
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-ink-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
