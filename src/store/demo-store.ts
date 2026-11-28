"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Booking, Role, User } from "@/domain/types";
import { createLiveSeed, createSeed, USER_IDS, type DemoData } from "@/mocks/fixtures";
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

// Misma regla que services/index.ts (no se importa de ahí para no armar un ciclo).
const MODE = process.env.NEXT_PUBLIC_SERVICES === "mock" ? "mock" : "live";
const seed = (): DemoData => (MODE === "mock" ? createSeed() : createLiveSeed());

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
      ...seed(),
      ...initialSession,
      setRole: (role) => set({ role }),
      addBooking: (booking) => set((s) => ({ bookings: [...s.bookings, booking] })),
      updateBooking: (id, patch) =>
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
      reset: () => set({ ...seed(), ...initialSession }),
    }),
    {
      // Una clave por modo: el estado simulado del mock (escrows y saldos
      // inventados) nunca se hidrata en live en el mismo navegador, ni al revés.
      name: `cp-stellar-demo-${MODE}`,
      version: 4,
      migrate: (persisted, version) => {
        // v3 -> v4: las recargas de Cosmos Pay pasaron a tener estado y link de
        // pago. Las creadas antes (sin link, "pago pendiente") nunca se pudieron
        // pagar: quedan como no completadas en vez de figurar como saldo sumado.
        if (version === 3 && persisted && typeof persisted === "object") {
          return migrateLegacyTopUps(persisted as DemoState);
        }
        return { ...seed(), ...initialSession } as unknown as DemoState;
      },
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

/** Marca como no completadas las recargas viejas que quedaron "pendientes" sin link de pago. */
export function migrateLegacyTopUps(state: DemoState): DemoState {
  return {
    ...state,
    transactions: (state.transactions ?? []).map((t) =>
      t.type === "recarga" && !t.status && !t.payment && /pago pendiente/i.test(t.description)
        ? { ...t, status: "fallida" as const, description: "Recarga con Cosmos Pay (link anterior, sin pagar)" }
        : t,
    ),
  };
}

export function selectCurrentUser(state: DemoState): User {
  const id = state.activeUserByRole[state.role];
  return state.users.find((u) => u.id === id)!;
}

export function getCurrentUser(): User {
  return selectCurrentUser(useDemoStore.getState());
}

/**
 * Dirección Stellar con la que opera un usuario: la de su wallet conectada si la
 * conectó, o la de los fixtures si no. En modo mock coinciden (la wallet simulada
 * devuelve la dirección del fixture); en testnet la del fixture es inventada y no
 * existe on-chain, así que todo lo que firma, consulta saldo o arma un escrow
 * tiene que pasar por acá.
 */
export function selectWalletAddress(state: Pick<DemoState, "walletByUser">, user: User): string {
  return state.walletByUser[user.id]?.address ?? user.stellarAddress;
}

export function getWalletAddress(user: User): string {
  return selectWalletAddress(useDemoStore.getState(), user);
}

/** Busca el usuario dueño de una dirección, sea la del fixture o la de su wallet conectada. */
export function findUserByAddress(
  state: Pick<DemoState, "users" | "walletByUser">,
  address: string,
): User | undefined {
  return state.users.find((u) => u.stellarAddress === address || state.walletByUser[u.id]?.address === address);
}
