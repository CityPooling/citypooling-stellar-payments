import type { ReactNode } from "react";
import { TopBar } from "./top-bar";

export function Screen({
  title,
  right,
  footer,
  children,
  className = "",
  backHref,
}: {
  title: string;
  right?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  backHref?: string;
}) {
  return (
    <>
      <TopBar title={title} right={right} backHref={backHref} />
      <main className={`flex-1 overflow-y-auto ${className}`}>{children}</main>
      {footer && <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-4">{footer}</footer>}
    </>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-card bg-surface p-4 shadow-soft ${className}`}>{children}</section>;
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="text-selected">{icon}</span>
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="text-ink-muted">{children}</div>}
    </div>
  );
}
