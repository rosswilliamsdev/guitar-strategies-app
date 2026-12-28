import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { Toaster } from '@/components/ui/toaster';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { DashboardLayoutProvider } from './dashboard-layout-provider';
import { MobileNavProvider } from './mobile-nav-provider';
import { getStoreOwnership } from '@/lib/store-access';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  // Redirect unauthenticated users to login
  if (!session) {
    redirect('/login');
  }

  const teacherId = session.user.teacherProfile?.id;
  const ownsStore = teacherId
    ? (await getStoreOwnership(teacherId)) !== null
    : false;

  return (
    <DashboardLayoutProvider user={session.user}>
      {/* Loading indicator with shimmer animation - outside all containers for full width */}
      <LoadingIndicator />

      <div className="min-h-screen bg-muted/20 relative">
        <div className="print:hidden">
          <MobileNavProvider user={session.user} ownsStore={ownsStore}>
            {children}
          </MobileNavProvider>
        </div>

        <Toaster />
      </div>
    </DashboardLayoutProvider>
  );
}