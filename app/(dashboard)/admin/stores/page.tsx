import { redirect } from "next/navigation";
import { ManageStores } from "@/components/stores/manage-stores";
import { hasAdminAccess } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "Manage stores" };

export default async function AdminStoresPage() {
  if (!(await hasAdminAccess())) redirect("/dashboard");

  const stores = await prisma.store.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      isActive: true,
      _count: { select: { students: true } },
      memberships: {
        orderBy: { teacher: { user: { name: "asc" } } },
        select: {
          teacherId: true,
          role: true,
          status: true,
          teacher: {
            select: { isActive: true, user: { select: { name: true, email: true } } },
          },
        },
      },
    },
  });

  return (
    <div className="container mx-auto py-6">
      <ManageStores
        stores={stores.map(({ _count, memberships, ...store }) => ({
          ...store,
          studentCount: _count.students,
          members: memberships.map(({ teacher, ...member }) => ({
            ...member,
            ...teacher.user,
            isActive: teacher.isActive,
          })),
        }))}
      />
    </div>
  );
}
