# store-billing Specification

## Purpose
How stores bill their teachers, kept separate from the invoices teachers send to students.

## Requirements
### Requirement: Store owners invoice their teachers
The system SHALL let a store owner create an invoice to a member of their store, with a month, a due date and one or more line items. Amounts MUST be stored in cents, and the server MUST calculate the total.

#### Scenario: Invoice created
- **WHEN** a store owner creates an invoice with items of $150.00 and $25.00
- **THEN** the invoice is saved with a total of 17500 cents and emailed to the teacher

#### Scenario: Teacher outside the store
- **WHEN** a store owner tries to invoice a teacher who isn't a member
- **THEN** the system responds with 404 and creates no invoice

### Requirement: Invoice numbers are unique within a store
The system MUST give each store invoice a number that is unique within its store.

#### Scenario: Two invoices created at once
- **WHEN** two invoices are created for the same store at the same time
- **THEN** both are saved with different numbers

### Requirement: Store owners track payment
The system SHALL let the store owner mark an invoice as paid, with a payment method and optional note, or cancel an unpaid one. A paid invoice MUST NOT be editable.

#### Scenario: Marked as paid
- **WHEN** a store owner marks an invoice as paid
- **THEN** the payment date is saved and the teacher sees it as paid

### Requirement: Teachers see what they owe
The system SHALL show teachers the store invoices addressed to them, read-only and separate from the invoices they send to students. Store invoices MUST NOT count towards a teacher's earnings.

#### Scenario: Teacher views invoices
- **WHEN** a teacher with store invoices opens the invoices page
- **THEN** store invoices appear in their own section and the earnings totals are unchanged

#### Scenario: Another teacher's store invoice
- **WHEN** a teacher requests a store invoice addressed to someone else
- **THEN** the system responds with 404

### Requirement: Store invoices outlast membership
The system MUST keep store invoices available to the store owner and the teacher after the teacher leaves.

#### Scenario: Former member pays
- **WHEN** a former member pays an outstanding store invoice
- **THEN** the store owner can still mark it as paid

