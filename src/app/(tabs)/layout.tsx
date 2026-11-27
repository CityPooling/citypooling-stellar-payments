import { BottomNav } from "@/components/shell/bottom-nav";

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="flex-1 overflow-y-auto bg-surface">{children}</main>
      <BottomNav />
    </>
  );
}
