import { Car } from "lucide-react";
import type { User } from "@/domain/types";
import { initials } from "@/lib/format";

const PALETTE = ["#269E85", "#EE8B60", "#3A87C5", "#8B5CF6", "#D9744C", "#059669"];

function colorFor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function Avatar({ user, size = 56, driverBadge = false }: { user: User; size?: number; driverBadge?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span
        className="flex h-full w-full items-center justify-center rounded-full border-[3px] border-driver font-semibold text-white"
        style={{ backgroundColor: colorFor(user.id), fontSize: size * 0.36 }}
      >
        {initials(user)}
      </span>
      {driverBadge && (
        <span
          className="absolute -right-1 -bottom-1 flex items-center justify-center rounded-full border-2 border-white bg-driver text-white"
          style={{ width: size * 0.42, height: size * 0.42 }}
        >
          <Car size={size * 0.24} />
        </span>
      )}
    </span>
  );
}
