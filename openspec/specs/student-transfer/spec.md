# student-transfer Specification

## Purpose
How students move between teachers, by a teacher's offer or a store owner's transfer, and what happens to their schedule and lesson notes.

## Requirements
### Requirement: Teachers hand over a student by offer
The system SHALL let a teacher offer their student to another teacher by email. The student MUST stay with the current teacher until the recipient accepts. An offer MUST expire after 7 days, and a student MUST have at most one pending offer.

#### Scenario: Offer sent
- **WHEN** a teacher enters another teacher's email and confirms the handover
- **THEN** the recipient is emailed a link and the student's assignment and schedule don't change

#### Scenario: Recipient has no account
- **WHEN** the email doesn't belong to a teacher account
- **THEN** the sender sees the same confirmation as for any other email, and the recipient can register as a teacher and then accept

#### Scenario: Student of another teacher
- **WHEN** a teacher tries to offer a student who isn't assigned to them
- **THEN** the system responds with 404 and sends nothing

#### Scenario: Store student offered outside the store
- **WHEN** a teacher tries to offer a store student to someone who isn't an active member of the same store
- **THEN** the system rejects the offer and explains that store students can only move within the store

#### Scenario: Offer withdrawn
- **WHEN** the sender withdraws a pending offer
- **THEN** its link stops working

### Requirement: Recipients accept or decline a handover
The system SHALL let only a signed-in teacher whose email matches the offer accept or decline it. Before acceptance, the recipient MUST see only the sender's name and the student's name and instrument.

#### Scenario: Offer accepted
- **WHEN** the recipient accepts a valid offer
- **THEN** the student is assigned to them, a transfer record is saved, and a private student remains private

#### Scenario: Offer declined
- **WHEN** the recipient declines
- **THEN** the student stays with the sender, who is notified

#### Scenario: Offer no longer valid
- **WHEN** the offer has expired, was withdrawn, or the student has since moved to another teacher
- **THEN** the system rejects acceptance and changes nothing

#### Scenario: Store membership changed
- **WHEN** a store student's offer is accepted by someone who is no longer an active member of that store
- **THEN** the system rejects acceptance and changes nothing

### Requirement: Previous teachers control access to their lesson notes
The system SHALL let the previous teacher choose whether the student's current teacher can read their past lessons with that student. Sharing MUST be off by default, and the previous teacher MUST be able to change it after the transfer.

#### Scenario: Notes shared
- **WHEN** the previous teacher shares notes and the current teacher opens the student
- **THEN** the current teacher can read those past lessons, attachments and links, but can't change them

#### Scenario: Sharing turned off later
- **WHEN** the previous teacher turns sharing off
- **THEN** the current teacher can't open those lessons or download their attachments from the next request

#### Scenario: Student moves again
- **WHEN** the student is transferred to a third teacher
- **THEN** the second teacher loses access to the first teacher's lessons

### Requirement: Store owners transfer store students
The system SHALL let a store owner move one or more store students to another active member of the same store. A request MUST succeed for every selected student or change nothing.

#### Scenario: Several students moved
- **WHEN** a store owner moves four store students to another active member
- **THEN** all four are assigned to the new teacher and a transfer record is saved for each

#### Scenario: Ineligible new teacher
- **WHEN** the chosen teacher is in another store, is leaving, or has a deactivated account
- **THEN** the system rejects the request and moves no students

#### Scenario: Assignment changed in the meantime
- **WHEN** a selected student was moved after the page loaded
- **THEN** the system moves no students and asks the store owner to refresh

### Requirement: A transfer ends the previous schedule
The system MUST cancel the previous teacher's active recurring slots, active subscriptions and future scheduled lessons with the student in the same transaction as the transfer. This applies to accepted handovers and store owner transfers.

#### Scenario: Scheduled jobs run after a transfer
- **WHEN** lesson generation and monthly invoicing run after a student is transferred
- **THEN** neither creates anything for that student under the previous teacher because of the old schedule

#### Scenario: Cancelled lessons were already invoiced
- **WHEN** a teacher or store owner is about to transfer a student whose future lessons are on an invoice
- **THEN** the confirmation step lists the affected lesson dates, without amounts for store owners, and says the teacher must settle any refund

### Requirement: Past records stay with the previous teacher
The system SHALL keep past lessons and existing invoices under the teacher who created them. The student MUST keep access to their own past lessons and invoices.

#### Scenario: New teacher views the student
- **WHEN** the new teacher opens a transferred student whose previous teacher hasn't shared notes
- **THEN** they see the student's profile and checklists, but not lessons taught by the previous teacher

#### Scenario: Previous teacher is owed money
- **WHEN** an invoice was unpaid at the time of transfer
- **THEN** the previous teacher can still view it and mark it as paid

#### Scenario: Previous teacher tries to book
- **WHEN** the previous teacher tries to book time for the transferred student
- **THEN** the system rejects the booking

### Requirement: People affected by a transfer are notified
The system SHALL email the student and both teachers after a transfer, and also the store owner when a store student is handed over by a teacher. A failed email MUST NOT undo the transfer.

#### Scenario: Student notified
- **WHEN** a transfer completes
- **THEN** the student's email names the new teacher and says that previously scheduled lessons were cancelled

### Requirement: Teachers leave a store in two steps
The system SHALL let a member request to leave, or the store owner start their removal. Either MUST mark the member as leaving. Membership MUST end only after no store students remain assigned to them.

#### Scenario: Departure starts
- **WHEN** a member is marked as leaving
- **THEN** they keep teaching their current students, can't receive or add store students, and the store owner sees which students need a new teacher

#### Scenario: Store students remain
- **WHEN** the store owner tries to finish a departure while the teacher still has store students, including inactive ones
- **THEN** the system rejects the request and lists those students

#### Scenario: Departure finished
- **WHEN** no store students remain and the store owner finishes the departure
- **THEN** the membership ends and the teacher keeps their account, private students and past records

#### Scenario: Store owner tries to leave
- **WHEN** a store's owner tries to leave the store
- **THEN** the system explains that the platform owner must first assign a new owner

