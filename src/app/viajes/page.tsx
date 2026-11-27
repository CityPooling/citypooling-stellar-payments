import { Route } from "lucide-react";
import { ComingSoon } from "@/components/ui/coming-soon";
import { TopBar } from "@/components/ui/top-bar";

export default function ViajesPage() {
  return (
    <>
      <TopBar title="Tus viajes" />
      <main className="flex-1">
        <ComingSoon title="" icon={Route} message="Tus viajes llegan en la fase 3." />
      </main>
    </>
  );
}
