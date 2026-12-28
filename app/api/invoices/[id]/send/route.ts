import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { sendEmail, createInvoiceEmail } from '@/lib/email';
import { format } from 'date-fns';
import { apiLog } from '@/lib/logger';
import { formatDateInTimezone } from '@/lib/utils';

async function handlePOST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (session.user.role !== 'TEACHER') {
      return NextResponse.json({ error: 'Access denied. Teachers only.' }, { status: 403 });
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        teacher: {
          include: {
            user: true,
          },
        },
        student: {
          include: {
            user: true,
          },
        },
        items: true,
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    if (invoice.teacherId !== session.user.teacherProfile?.id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    if (invoice.status === 'PAID' || invoice.status === 'CANCELLED') {
      return NextResponse.json({
        error: "Paid and cancelled invoices can't be sent"
      }, { status: 409 });
    }

    // Determine recipient email and name
    const recipientEmail = invoice.student ? invoice.student.user.email : invoice.customEmail;
    const recipientName = invoice.student ? invoice.student.user.name : invoice.customFullName;

    if (!recipientEmail || !recipientName) {
      return NextResponse.json({ 
        error: 'No valid recipient email found for this invoice' 
      }, { status: 400 });
    }

    // Prepare payment methods
    const paymentMethods = {
      venmoHandle: invoice.teacher.venmoHandle || undefined,
      paypalEmail: invoice.teacher.paypalEmail || undefined,
      zelleEmail: invoice.teacher.zelleEmail || undefined,
    };

    // Format month for display
    const monthDisplay = format(new Date(invoice.month + '-01'), 'MMMM yyyy');

    // Format due date in teacher's timezone
    const teacherTimezone = invoice.teacher.timezone || 'America/Chicago';
    const formattedDueDate = formatDateInTimezone(invoice.dueDate, teacherTimezone);

    // Create email content
    const emailHtml = createInvoiceEmail(
      recipientName,
      invoice.invoiceNumber,
      invoice.total,
      formattedDueDate,
      invoice.teacher.user.name,
      monthDisplay,
      invoice.items.length,
      paymentMethods
    );

    // Send the email
    const emailSent = await sendEmail({
      to: recipientEmail,
      subject: `Invoice ${invoice.invoiceNumber} from ${invoice.teacher.user.name}`,
      html: emailHtml,
    });

    if (!emailSent) {
      return NextResponse.json({ 
        error: 'Failed to send email. Please try again.' 
      }, { status: 500 });
    }

    // Sending again keeps the status, as does a payment recorded in the meantime
    await prisma.invoice.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'SENT' },
    });

    // Invalidate Next.js router & route caches
    revalidatePath('/invoices');
    revalidatePath('/dashboard');
    revalidatePath(`/invoices/${id}`);

    return NextResponse.json({
      success: true,
      message: `Invoice sent successfully to ${recipientEmail}`,
      recipient: recipientEmail,
    });

  } catch (error) {
    apiLog.error('Error sending invoice:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Export handler directly (middleware temporarily disabled for Next.js 15 compatibility)
export const POST = handlePOST;