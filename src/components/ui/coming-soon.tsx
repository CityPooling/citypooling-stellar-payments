import type { LucideIcon } from "lucide-react";

export function ComingSoon({ title, message, icon: Icon }: { title: string; message: string; icon: LucideIcon }) {
  return (
    <div className="flex h-full flex-col px-4 pt-6">
      <h1 className="text-[28px] font-semibold">{title}</h1>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <Icon size={56} className="text-selected" strokeWidth={1.5} />
        <p className="max-w-60 text-ink-muted">{message}</p>
      </div>
    </div>
  );
}
