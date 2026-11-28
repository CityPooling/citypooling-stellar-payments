"use client";

import { useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import type { Booking, TxResult } from "@/domain/types";
import { formatUsdc, shortAddress, shortHash, shortName } from "@/lib/format";
import { useWalletAddress, useWalletBalance } from "@/data/hooks";
import { USER_IDS } from "@/mocks/fixtures";
import { services, servicesMode } from "@/services";
import { useStellarMode } from "@/services/stellar/use-stellar-mode";
import { useDemoStore } from "@/store/demo-store";
import { TopBar } from "@/components/ui/top-bar";

const TRIP_ID = "t_manana_martin";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export default function ServiciosPage() {
  const users = useDemoStore((s) => s.users);
  const walletByUser = useDemoStore((s) => s.walletByUser);
  const escrows = useDemoStore((s) => s.escrows);
  const disputes = useDemoStore((s) => s.disputes);
  const trips = useDemoStore((s) => s.trips);
  const addBooking = useDemoStore((s) => s.addBooking);
  const stellar = useStellarMode();

  const [escrowId, setEscrowId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<{ label: string; ok: boolean; detail: string; url?: string }[]>([]);

  const passenger = users.find((u) => u.id === USER_IDS.pasajera)!;
  const driver = users.find((u) => u.id === USER_IDS.conductor)!;
  // En live operan las wallets conectadas de cada rol (la del fixture es inventada).
  const passengerAddress = useWalletAddress(passenger);
  const driverAddress = useWalletAddress(driver);
  // undefined = saldo desconocido (sin wallet en live, o leyendo): se muestra "…", no un 0 falso.
  const passengerBalance = useWalletBalance(passengerAddress).balance;
  const driverBalance = useWalletBalance(driverAddress).balance;
  const live = servicesMode === "stellar";
  const walletsReady = !live || (!!walletByUser[passenger.id] && !!walletByUser[driver.id]);
  const trip = trips.find((t) => t.id === TRIP_ID)!;
  const escrow = escrowId ? escrows[escrowId] : undefined;
  const dispute = escrow ? Object.values(disputes).find((d) => d.escrowId === escrow.id) : undefined;

  async function run<T>(label: string, action: () => Promise<TxResult<T>>, after?: (result: TxResult<T>) => void) {
    setBusy(label);
    try {
      const result = await action();
      after?.(result);
      setLog((l) => [{ label, ok: true, detail: shortHash(result.txHash), url: result.explorerUrl }, ...l]);
    } catch (error) {
      setLog((l) => [{ label, ok: false, detail: (error as Error).message }, ...l]);
    } finally {
      setBusy(null);
    }
  }

  function createBookingAndEscrow() {
    const booking: Booking = {
      id: `b_dev_${Date.now()}`,
      tripId: trip.id,
      passengerId: passenger.id,
      pickup: trip.origin,
      dropoff: trip.destination,
      pickupTime: trip.departureTime,
      dropoffTime: trip.arrivalTime,
      tripCost: trip.pricePerSeat,
      serviceFee: 0.15,
      serviceFeeDiscountPct: 0,
      status: "pendiente",
      createdAt: new Date().toISOString(),
    };
    addBooking(booking);
    return run(
      "escrow.create",
      () => services.escrow.create({ booking, passengerAddress, driverAddress }),
      (r) => setEscrowId(r.data.id),
    );
  }

  const steps: { label: string; op: string; disabled: boolean; onClick: () => void }[] = [
    { label: "1. Crear reserva + escrow", op: "escrow.create", disabled: !!escrow || !walletsReady, onClick: createBookingAndEscrow },
    { label: "2. Fondear (pasajero)", op: "escrow.fund", disabled: escrow?.status !== "creado", onClick: () => run("escrow.fund", () => services.escrow.fund(escrow!.id)) },
    { label: "3. Marcar completado (conductor)", op: "escrow.markCompleted", disabled: escrow?.status !== "fondeado", onClick: () => run("escrow.markCompleted", () => services.escrow.markCompleted(escrow!.id)) },
    { label: "4. Aprobar (pasajero)", op: "escrow.approve", disabled: escrow?.status !== "completado", onClick: () => run("escrow.approve", () => services.escrow.approve(escrow!.id)) },
    { label: "5. Liberar al conductor", op: "escrow.release", disabled: escrow?.status !== "aprobado", onClick: () => run("escrow.release", () => services.escrow.release(escrow!.id)) },
    { label: "Reembolsar al pasajero", op: "escrow.refund", disabled: !escrow || !["creado", "fondeado"].includes(escrow.status), onClick: () => run("escrow.refund", () => services.escrow.refund(escrow!.id)) },
    {
      label: "Abrir disputa (pasajero)", op: "disputes.open",
      disabled: !escrow || !["fondeado", "completado", "aprobado"].includes(escrow.status),
      onClick: () =>
        run("disputes.open", () =>
          services.disputes.open({
            escrowId: escrow!.id,
            openedBy: escrow!.roles.approver,
            reason: "conductor_no_se_presento",
            description: "Prueba desde /dev/servicios",
            evidenceUrls: [],
          }),
        ),
    },
    {
      label: "Resolver 50/50 (admin)", op: "disputes.resolve",
      disabled: !dispute || dispute.status === "resuelta",
      onClick: () => {
        // Live: Trustless Work exige repartir el total del escrow (las comisiones
        // las descuenta el contrato). El resto va al conductor para que sume exacto.
        const distributable = live ? escrow!.amount : round2(escrow!.amount - escrow!.platformFee);
        const passengerAmount = round2(distributable / 2);
        const driverAmount = round2(distributable - passengerAmount);
        return run("disputes.resolve", () =>
          services.disputes.resolve({ disputeId: dispute!.id, passengerAmount, driverAmount, note: "Reparto 50/50 de prueba" }),
        );
      },
    },
    { label: "Recargar 10 USDC (pasajero)", op: "payments.topUp", disabled: !walletsReady, onClick: () => run("payments.topUp", () => services.payments.topUp(passengerAddress, 10)) },
  ];

  return (
    <>
      <TopBar title="Probar servicios" />
      <main className="flex flex-1 flex-col gap-4 overflow-y-auto bg-canvas p-4 text-sm">
        <p className="text-ink-muted">
          Recorre el ciclo de vida del escrow contra <span className="font-mono font-semibold text-ink">services/{servicesMode}</span>.
          Sirve para validar la implementación de Stellar sin pasar por las pantallas.
        </p>

        {stellar.enabled && (
          <div
            className={`rounded-input px-3 py-2 text-xs ${
              stellar.backend === "testnet" ? "bg-bg-green text-ink" : "bg-red-100 text-error"
            }`}
          >
            {stellar.backend === "testnet" ? (
              <>
                Backend <span className="font-mono font-semibold">testnet</span>: las operaciones
                se firman con la wallet y se envían a Stellar testnet vía Trustless Work.
              </>
            ) : stellar.backend === "mock" ? (
              <>
                Falta <span className="font-mono font-semibold">TRUSTLESS_WORK_API_KEY</span> en el
                servidor: las operaciones de escrow van a fallar hasta que se configure.
              </>
            ) : stellar.error ? (
              `No se pudo leer la configuración del servidor: ${stellar.error}`
            ) : (
              "Leyendo configuración del backend…"
            )}
          </div>
        )}

        {!walletsReady && (
          <p className="rounded-input bg-cream px-3 py-2 text-xs text-ink">
            En live cada rol opera con su wallet: conectá la de la pasajera y la del conductor desde Saldo
            (cambiando de rol en el panel de demo) antes de crear el escrow.
          </p>
        )}

        <section className="grid grid-cols-2 gap-2">
          {[
            { u: passenger, address: passengerAddress, balance: passengerBalance },
            { u: driver, address: driverAddress, balance: driverBalance },
          ].map(({ u, address, balance }) => (
            <div key={u.id} className="rounded-button bg-surface p-3 shadow-soft">
              <p className="font-medium">{shortName(u)}</p>
              <p className="font-mono text-xs text-ink-muted">
                {live && !walletByUser[u.id] ? "wallet sin conectar" : shortAddress(address)}
              </p>
              <p className="mt-1 font-semibold text-action">{balance === undefined ? "…" : formatUsdc(balance)}</p>
            </div>
          ))}
        </section>

        <section className="rounded-button bg-surface p-3 shadow-soft">
          <p className="font-medium">Escrow</p>
          {escrow ? (
            <>
              <p className="text-ink-muted">
                {formatUsdc(escrow.amount)} · estado <span className="font-semibold text-ink">{escrow.status}</span>
              </p>
              <ol className="mt-2 flex flex-col gap-1 font-mono text-xs">
                {escrow.events.map((e) => (
                  <li key={e.txHash + e.type}>
                    {e.type} · {shortHash(e.txHash)}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="text-ink-muted">Sin escrow todavía.</p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          {steps.map((s) => (
            <button
              key={s.label}
              disabled={s.disabled || busy !== null}
              onClick={s.onClick}
              className="flex items-center justify-between rounded-button bg-action px-4 py-3 text-left font-medium text-white disabled:bg-action-disabled"
            >
              {s.label}
              {busy === s.op ? <Loader2 size={16} className="animate-spin" /> : null}
            </button>
          ))}
          {escrow && (
            <button onClick={() => setEscrowId(null)} className="rounded-button border border-line px-4 py-2 text-ink-muted">
              Empezar otro ciclo
            </button>
          )}
        </section>

        <section className="flex flex-col gap-1">
          <p className="font-medium">Registro</p>
          {log.length === 0 && <p className="text-ink-muted">Todavía no corriste ninguna operación.</p>}
          {log.map((entry, i) => (
            <div key={i} className={`flex items-center justify-between rounded-input px-3 py-2 ${entry.ok ? "bg-bg-green" : "bg-red-100"}`}>
              <span className="font-mono text-xs">{entry.label}</span>
              {entry.url ? (
                <a href={entry.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-xs text-action">
                  {entry.detail} <ExternalLink size={12} />
                </a>
              ) : (
                <span className="text-xs text-error">{entry.detail}</span>
              )}
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
