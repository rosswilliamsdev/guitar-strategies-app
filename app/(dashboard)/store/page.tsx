import { redirect } from "next/navigation";
import { StoreDashboard } from "@/components/stores/store-dashboard";
import { getStoreOwnership } from "@/lib/store-access";
import { getStoreOverview } from "@/lib/store-data";
import { requireTeacherPage } from "@/lib/teacher-page";

export default async function StorePage() {
  // Checked here too: layouts don't re-run on every navigation
  const store = await getStoreOwnership((await requireTeacherPage()).teacherId);
  if (!store) redirect("/dashboard");
  return <StoreDashboard {...await getStoreOverview(store.id)} />;
}
