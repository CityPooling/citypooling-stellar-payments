import Image from "next/image";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 bg-secondary px-4 py-2 text-sm text-white">
        <Image src="/brand/Logo_Solo.png" alt="" width={22} height={22} />
        Panel interno de CityPooling
      </div>
      {children}
    </>
  );
}
