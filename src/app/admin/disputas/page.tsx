import { Scale } from "lucide-react";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function AdminDisputasPage() {
  return (
    <main className="flex-1">
      <ComingSoon title="Disputas" icon={Scale} message="La cola de disputas para CityPooling llega en la fase 5." />
    </main>
  );
}
