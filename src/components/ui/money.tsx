import type { Usdc } from "@/domain/types";
import { formatArs, formatUsdc } from "@/lib/format";

export function Money({
  amount,
  className = "",
  showArs = true,
  signed = false,
}: {
  amount: Usdc;
  className?: string;
  showArs?: boolean;
  signed?: boolean;
}) {
  const sign = signed && amount > 0 ? "+" : signed && amount < 0 ? "−" : "";
  const value = signed ? Math.abs(amount) : amount;
  return (
    <span className={`inline-flex shrink-0 flex-col items-end leading-tight whitespace-nowrap ${className}`}>
      <span>
        {sign}
        {formatUsdc(value)}
      </span>
      {showArs && <span className="text-xs font-normal text-ink-muted">≈ {formatArs(value)}</span>}
    </span>
  );
}
