import { Flag, Play } from "lucide-react";

export function RouteTimes({
  from,
  to,
  fromTime,
  toTime,
  variant = "compact",
}: {
  from: string;
  to: string;
  fromTime: string;
  toTime: string;
  variant?: "compact" | "icons";
}) {
  if (variant === "icons") {
    return (
      <div className="grid grid-cols-[3.5rem_2.5rem_1fr] items-center gap-y-1">
        <span className="text-lg text-ink-muted">{fromTime}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-driver text-driver">
          <Play size={16} className="fill-current" />
        </span>
        <span className="text-[17px] text-ink-muted">{from}</span>
        <span />
        <span className="flex justify-center text-icon">⋮</span>
        <span />
        <span className="text-lg text-ink-muted">{toTime}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-success text-success">
          <Flag size={16} className="fill-current" />
        </span>
        <span className="text-[17px] text-ink-muted">{to}</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[3rem_1rem_1fr] items-center gap-x-2 gap-y-1">
      <span className="text-[17px]">{fromTime}</span>
      <span className="h-3 w-3 rounded-full bg-ink" />
      <span className="truncate text-[17px] font-medium">{from}</span>
      <span className="text-[17px]">{toTime}</span>
      <span className="h-3 w-3 bg-ink" />
      <span className="truncate text-[17px] font-medium">{to}</span>
    </div>
  );
}
