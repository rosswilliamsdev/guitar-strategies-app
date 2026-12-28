import { redirect } from "next/navigation";
import { StoreInvoices } from "@/components/stores/store-invoices";
import { getStoreOwnership } from "@/lib/store-access";
import { getStoreInvoices, getStoreOverview } from "@/lib/store-data";
import { requireTeacherPage } from "@/lib/teacher-page";

export default async function StoreInvoicesPage() {
  const { teacherId } = await requireTeacherPage();
  const store = await getStoreOwnership(teacherId);
  if (!store) redirect("/dashboard");

  const [invoices, { teachers }] = await Promise.all([
    getStoreInvoices(store.id),
    getStoreOverview(store.id),
  ]);
  return (
    <StoreInvoices
      invoices={invoices}
      teachers={teachers.filter((teacher) => teacher.teacherId !== teacherId)}
    />
  );
}
