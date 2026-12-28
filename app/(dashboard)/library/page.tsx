import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { LibraryBrowser } from '@/components/library/library-browser';
import { MissingFolder } from '@/components/library/missing-folder';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { getLibraryFiles, getLibraryFolders } from '@/lib/library-folders';

export const metadata = {
  title: 'Library - Guitar Strategies',
  description: 'Manage and access lesson materials, sheet music, and resources',
};

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string | string[] }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/login');
  }

  const isTeacher = session.user.role === 'TEACHER';
  const isStudent = session.user.role === 'STUDENT';

  // Get the appropriate teacherId based on role
  let teacherId: string | null = null;

  if (isTeacher) {
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: session.user.id }
    });

    if (!teacherProfile) {
      return (
        <div className="container mx-auto px-4 py-8">
          <Card className="p-6">
            <h1 className="text-2xl font-semibold text-foreground mb-4">Teacher Profile Not Found</h1>
            <p className="text-muted-foreground">
              Unable to access library without a teacher profile.
            </p>
          </Card>
        </div>
      );
    }

    teacherId = teacherProfile.id;
  } else if (isStudent) {
    const studentProfile = await prisma.studentProfile.findUnique({
      where: { userId: session.user.id }
    });

    if (!studentProfile) {
      return (
        <div className="container mx-auto px-4 py-8">
          <Card className="p-6">
            <h1 className="text-2xl font-semibold text-foreground mb-4">Student Profile Not Found</h1>
            <p className="text-muted-foreground">
              Unable to access library without a student profile.
            </p>
          </Card>
        </div>
      );
    }

    teacherId = studentProfile.teacherId;
  } else {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="p-6">
          <h1 className="text-2xl font-semibold text-foreground mb-4">Access Restricted</h1>
          <p className="text-muted-foreground">
            This page is only available to teachers and students.
          </p>
          <div className="mt-4">
            <Link href="/dashboard">
              <Button>Return to Dashboard</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const { folder } = await searchParams;
  const folderId = [folder].flat()[0] || null;
  const [folders, files] = await Promise.all([
    getLibraryFolders(teacherId),
    getLibraryFiles(teacherId, folderId),
  ]);

  // Only this teacher's folders are listed, so this also covers other teachers'
  if (folderId && !folders.some(({ id }) => id === folderId)) {
    return (
      <MissingFolder
        folderId={folderId}
        existingIds={folders.map(({ id }) => id)}
      />
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-semibold text-foreground">
          Resource Library
        </h1>
        <p className="text-muted-foreground mt-2">
          {isTeacher
            ? "Manage lesson materials, sheet music, and educational resources"
            : "Resources from your teacher"
          }
        </p>
      </div>

      <LibraryBrowser
        folders={folders}
        files={files}
        currentFolderId={folderId}
        canManage={isTeacher}
      />
    </div>
  );
}
