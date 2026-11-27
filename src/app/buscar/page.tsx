import { Search } from "lucide-react";
import { ComingSoon } from "@/components/ui/coming-soon";
import { TopBar } from "@/components/ui/top-bar";

export default function BuscarPage() {
  return (
    <>
      <TopBar title="Buscar viaje" />
      <main className="flex-1">
        <ComingSoon title="" icon={Search} message="La búsqueda de viajes llega en la fase 2." />
      </main>
    </>
  );
}
