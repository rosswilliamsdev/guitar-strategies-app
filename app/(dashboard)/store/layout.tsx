import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { StoreNav } from "@/components/stores/store-nav";
import { getStoreOwnership } from "@/lib/store-access";
import { requireTeacherPage } from "@/lib/teacher-page";

export const metadata = { title: "Store" };

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const { teacherId } = await requireTeacherPage();
  const store = await getStoreOwnership(teacherId);
  if (!store) redirect("/dashboard");

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold">{store.name}</h1>
      <StoreNav />
      {children}
    </div>
  );
}
