import { redirect } from 'next/navigation';

export default function SchedulingPage() {
  // Students book and cancel through their teacher, so there is no page here
  redirect('/dashboard');
}
