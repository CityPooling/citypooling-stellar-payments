"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, Home, MessageSquareText, WalletCards, type LucideIcon } from "lucide-react";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Viajar", icon: Home },
  { href: "/chats", label: "Chats", icon: MessageSquareText },
  { href: "/saldo", label: "Saldo", icon: WalletCards },
  { href: "/perfil", label: "Perfil", icon: CircleUserRound },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="flex shrink-0 border-t border-line bg-surface pt-2 pb-3">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link key={href} href={href} className="flex flex-1 flex-col items-center gap-1">
            <span
              className={`flex h-8 w-16 items-center justify-center rounded-full transition-colors ${
                active ? "bg-bg-green text-action" : "text-secondary"
              }`}
            >
              <Icon size={24} strokeWidth={active ? 2.4 : 2} />
            </span>
            <span className={`text-xs ${active ? "font-medium text-action" : "text-ink-muted"}`}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
