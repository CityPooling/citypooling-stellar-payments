"use client";

import { useParams } from "next/navigation";
import { Scale } from "lucide-react";
import { DisputeDetails, DisputeSteps } from "@/components/disputes/dispute-summary";
import { useDisputeContext } from "@/components/disputes/use-dispute";
import { EscrowTimeline } from "@/components/escrow/escrow-status";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Screen } from "@/components/ui/screen";
import { useCurrentUser } from "@/data/hooks";

export default function DisputaPage() {
  const { disputeId } = useParams<{ disputeId: string }>();
  const ctx = useDisputeContext(disputeId);
  const me = useCurrentUser();

  if (!ctx) {
    return (
      <Screen title="Disputa">
        <EmptyState icon={<Scale size={48} />} title="No encontramos esta disputa" />
      </Screen>
    );
  }

  const backHref = me.id === ctx.driver.id ? `/viajes/${ctx.trip.id}` : `/reservas/${ctx.booking.id}`;

  return (
    <Screen
      title="Disputa"
      backHref={backHref}
      className="flex flex-col gap-4 bg-canvas px-4 py-5"
      footer={
        <ButtonLink href={backHref} variant="ghost">
          Volver al viaje
        </ButtonLink>
      }
    >
      <Card>
        <DisputeSteps dispute={ctx.dispute} />
        <p className="mt-3 text-ink-muted">
          {ctx.dispute.status === "resuelta"
            ? "CityPooling resolvió la disputa y el escrow repartió los fondos."
            : "CityPooling está revisando el caso. Los fondos siguen congelados en el escrow."}
        </p>
      </Card>
      <DisputeDetails {...ctx} />
      <Card>
        <p className="mb-3 font-semibold">Movimientos del escrow</p>
        <EscrowTimeline escrow={ctx.escrow} />
      </Card>
    </Screen>
  );
}
