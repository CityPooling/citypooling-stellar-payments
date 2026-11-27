import type { User, Usdc } from "@/domain/types";

export const ARS_PER_USDC = Number(process.env.NEXT_PUBLIC_ARS_PER_USDC ?? 1400);

const usdcFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const arsFormatter = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function formatUsdc(amount: Usdc): string {
  return `${usdcFormatter.format(amount)} USDC`;
}

export function formatArs(amount: Usdc): string {
  return `$${arsFormatter.format(amount * ARS_PER_USDC)}`;
}

export function shortName(user: Pick<User, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName.charAt(0)}.`;
}

export function fullName(user: Pick<User, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName}`;
}

export function initials(user: Pick<User, "firstName" | "lastName">): string {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 6)}…${hash.slice(-6)}`;
}
