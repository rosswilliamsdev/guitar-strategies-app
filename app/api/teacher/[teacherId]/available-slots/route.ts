import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getAvailableSlots } from '@/lib/scheduler';
import { addDays } from 'date-fns';
import { isOwnTeacherProfile } from '@/lib/ownership';
import {
  createSuccessResponse,
  createAuthErrorResponse,
  createForbiddenResponse,
  createBadRequestResponse,
  handleApiError
} from '@/lib/api-responses';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return createAuthErrorResponse();
    }

    const { teacherId } = await params;
    const { searchParams } = new URL(request.url);
    
    // Get query parameters
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const timezone = searchParams.get('timezone') || 'America/New_York';

    // Default to next 21 days if no dates provided
    const startDate = startDateParam 
      ? new Date(startDateParam) 
      : new Date();
    const endDate = endDateParam 
      ? new Date(endDateParam) 
      : addDays(new Date(), 21);

    // Validate date range
    if (endDate <= startDate) {
      return createBadRequestResponse('End date must be after start date');
    }

    // Students can no longer view teacher availability
    if (session.user.role === 'STUDENT') {
      return createForbiddenResponse('Student scheduling disabled. Please contact your teacher to schedule lessons.');
    }

    if (session.user.role !== 'ADMIN' && !isOwnTeacherProfile(session.user, teacherId)) {
      return createForbiddenResponse('You can only view your own availability');
    }

    // Get available slots
    const slots = await getAvailableSlots(
      teacherId,
      startDate,
      endDate,
      timezone
    );

    return createSuccessResponse({
      slots,
      dateRange: {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        timezone: timezone
      }
    });

  } catch (error) {
    return handleApiError(error);
  }
}