"use client";

import { useDemoStore } from "@/store/demo-store";

export function useDisputeContext(disputeId: string) {
  const dispute = useDemoStore((s) => s.disputes[disputeId]);
  const escrow = useDemoStore((s) => (dispute ? s.escrows[dispute.escrowId] : undefined));
  const booking = useDemoStore((s) => (dispute ? s.bookings.find((b) => b.id === dispute.bookingId) : undefined));
  const trip = useDemoStore((s) => (booking ? s.trips.find((t) => t.id === booking.tripId) : undefined));
  const users = useDemoStore((s) => s.users);

  if (!dispute || !escrow || !booking || !trip) return null;

  return {
    dispute,
    escrow,
    booking,
    trip,
    passenger: users.find((u) => u.id === booking.passengerId)!,
    driver: users.find((u) => u.id === trip.driverId)!,
    openedBy: users.find((u) => u.stellarAddress === dispute.openedBy),
  };
}
