"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Booking, Role, User } from "@/domain/types";
import { createSeed, USER_IDS, type DemoData } from "@/mocks/fixtures";
import type { WalletConnection } from "@/services/interfaces";

interface DemoState extends DemoData {
  role: Role;
  activeUserByRole: Record<Role, string>;
  walletByUser: Record<string, WalletConnection | null>;
  setRole: (role: Role) => void;
  addBooking: (booking: Booking) => void;
  updateBooking: (id: string, patch: Partial<Booking>) => void;
  reset: () => void;
}

const initialSession = {
  role: "pasajero" as Role,
  activeUserByRole: {
    pasajero: USER_IDS.pasajera,
    conductor: USER_IDS.conductor,
    admin: USER_IDS.admin,
  } satisfies Record<Role, string>,
  walletByUser: {} as Record<string, WalletConnection | null>,
};

export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      ...createSeed(),
      ...initialSession,
      setRole: (role) => set({ role }),
      addBooking: (booking) => set((s) => ({ bookings: [...s.bookings, booking] })),
      updateBooking: (id, patch) =>
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
      reset: () => set({ ...createSeed(), ...initialSession }),
    }),
    {
      name: "cp-stellar-demo",
      version: 2,
      migrate: () => ({ ...createSeed(), ...initialSession }) as unknown as DemoState,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

export function selectCurrentUser(state: DemoState): User {
  const id = state.activeUserByRole[state.role];
  return state.users.find((u) => u.id === id)!;
}

export function getCurrentUser(): User {
  return selectCurrentUser(useDemoStore.getState());
}
