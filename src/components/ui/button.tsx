import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "outline" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-action text-white shadow-soft hover:bg-action-hover disabled:bg-action-disabled disabled:shadow-none",
  outline: "border-2 border-action bg-surface text-action hover:bg-bg-green disabled:opacity-50",
  ghost: "bg-surface text-ink shadow-soft hover:bg-canvas disabled:opacity-50",
  danger: "border-2 border-error bg-surface text-error hover:bg-red-50 disabled:opacity-50",
};

const BASE =
  "flex min-h-[52px] w-full items-center justify-center gap-2 rounded-button px-5 text-[17px] font-medium transition-colors disabled:cursor-not-allowed";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button {...props} className={`${BASE} ${VARIANTS[variant]} ${className}`} />;
}

export function ButtonLink({
  href,
  variant = "primary",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {children}
    </Link>
  );
}
