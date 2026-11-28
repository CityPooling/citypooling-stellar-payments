"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function TopBar({ title, right, backHref }: { title: string; right?: ReactNode; backHref?: string }) {
  const router = useRouter();

  function goBack() {
    if (backHref) router.push(backHref);
    else if (window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-3">
      <button onClick={goBack} aria-label="Volver" className="flex h-11 w-11 items-center justify-center">
        <ArrowLeft size={26} />
      </button>
      <h1 className="flex-1 truncate text-center text-[19px] font-semibold">{title}</h1>
      <div className="flex min-h-11 min-w-11 items-center justify-center">{right}</div>
    </header>
  );
}
