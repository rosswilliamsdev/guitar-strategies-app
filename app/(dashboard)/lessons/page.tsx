import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { LessonList } from '@/components/lessons/lesson-list';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export const metadata = {
  title: 'Lessons',
  description: 'Manage your guitar lessons',
};

export default async function LessonsPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/login');
  }

  // For the student filter: everyone this teacher has logged a lesson with
  const teacherId = session.user.teacherProfile?.id;
  const students =
    session.user.role === 'TEACHER' && teacherId
      ? await prisma.studentProfile.findMany({
          where: { lessons: { some: { teacherId, status: 'COMPLETED' } } },
          select: { id: true, user: { select: { name: true } } },
          orderBy: { user: { name: 'asc' } },
        })
      : [];

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">
            Lessons
          </h1>
          <p className="text-muted-foreground mt-2">
            {session.user.role === 'TEACHER'
              ? 'Manage all your student lessons'
              : 'View your lesson history and progress'
            }
          </p>
        </div>
        {session.user.role === 'TEACHER' && (
          <Link href="/lessons/new" className="w-full md:w-auto">
            <Button className="w-full md:w-auto">New Lesson</Button>
          </Link>
        )}
      </div>

      <LessonList 
        userRole={session.user.role}
        students={students}
      />
    </div>
  );
}