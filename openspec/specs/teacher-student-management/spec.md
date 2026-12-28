# teacher-student-management Specification

## Purpose
How teachers delete their own students, and the limits that protect store students and existing records.

## Requirements
### Requirement: Teachers delete their own private students
The system SHALL let a teacher permanently delete a private student assigned to them, after a confirmation that names the student and states what will be deleted.

#### Scenario: Private student deleted
- **WHEN** a teacher confirms deleting their own private student
- **THEN** the student's account, lessons, schedule and progress are deleted

#### Scenario: Another teacher's student
- **WHEN** a teacher requests deletion of a student who isn't assigned to them
- **THEN** the system responds with 404 and deletes nothing

#### Scenario: Store student
- **WHEN** a teacher requests deletion of a store student
- **THEN** the system rejects the request and explains that the store owner manages this student

### Requirement: Deleting a student keeps financial records
The system MUST keep a deleted student's invoices, with the student's name and email saved on each one.

#### Scenario: Teacher opens an old invoice
- **WHEN** a teacher opens an invoice for a student they deleted
- **THEN** the invoice shows its original amounts and the student's name

### Requirement: Deleting a teacher never deletes students
The system MUST reject deletion of a teacher who has any assigned student, active or inactive.

#### Scenario: Teacher has only inactive students
- **WHEN** an admin requests deletion of a teacher whose students are all inactive
- **THEN** the system rejects the request and states how many students must be moved or deleted first

