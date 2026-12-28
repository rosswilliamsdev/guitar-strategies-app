# Email

Email is sent through Resend from `Guitar Strategies <noreply@guitarstrategies.com>`.

- `lib/email.ts`: `sendEmail()` retries and returns true or false; it doesn't throw. It can keep retrying for over a minute, so use `sendEmailFast()` when someone is waiting for the response. This file also has the preference checks and some HTML builders.
- `lib/email-templates.ts`: `renderEmailWithFallback()` uses the admin-edited template from the database, or a default.

| Email | Sent from |
| --- | --- |
| Booking confirmation | `/api/lessons/book-for-student` |
| Lesson cancellation, to student and teacher | `/api/lessons/[id]/cancel` |
| Lesson completed | `/api/lessons/[id]/send-email` |
| Checklist completed | `/api/student-checklists/items/[id]` |
| Student invitation | `/api/students/invite`, `/api/students/[id]/send-invite`, `/api/admin/students` |
| Invoice | `/api/invoices/[id]/send`, `lib/invoice-automation.ts` |
| Overdue invoice | `/api/invoices/overdue` |
| Password reset | `/api/auth/forgot-password` |
| Transfer request, store invitation and store invoice | `lib/admin-level-emails.ts` |
| Transfer completed, to the student and teachers | `lib/admin-level-emails.ts`, sent with `after()` once the response is out |

## Rules

- An email failure must not fail the action that triggered it, such as a cancellation. Log it and carry on.
- Send after the database transaction commits, not inside it.
- Escape names and other user text in HTML, as `lib/admin-level-emails.ts` does.
- Call `checkEmailPreference()` before sending optional notifications.

Admins can preview and test templates at `/admin/email-test`.
