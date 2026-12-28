# Invoicing and Payments

There is no payment processor. Students pay teachers directly by Venmo, PayPal or Zelle, and the teacher marks the invoice as paid. The teacher's payment details appear on the invoice.

This page covers what students owe teachers. Store invoices, which teachers owe their store, are separate: see the end.

## Pricing

Booked lessons are priced from the teacher's lesson settings: `price30Min` or `price60Min`, in cents. `TeacherProfile.hourlyRate` is not used to calculate invoices.

## Creating invoices

- `lib/invoice-automation.ts` creates invoices automatically, including one for a single booked lesson.
- Teachers can create and edit invoices themselves. An invoice can be for someone who isn't a student in the app, using `customFullName` and `customEmail` instead of `studentId`.
- `/api/invoices/[id]/pdf` provides the PDF version.

## Status

`PENDING` → `SENT` → `VIEWED` → `PAID`, with `OVERDUE` for late invoices and `CANCELLED`.

## When a student moves or is deleted

- Invoices stay with the teacher who sent them after a transfer. The transfer ends the weekly slot and subscription, so nothing more is billed automatically.
- Deleting a student keeps their invoices, with their name and email saved in `customFullName` and `customEmail`.

## Store invoices

`StoreInvoice` and `StoreInvoiceItem` record what a store charges its teachers. They're separate from `Invoice` so that money a teacher owes never counts as earnings.

- The store owner types each amount. The server calculates the total and assigns the number from `Store.lastInvoiceNumber`.
- Paid invoices can't be edited or cancelled.
- Teachers see theirs on `/invoices`, and still can after leaving the store.
