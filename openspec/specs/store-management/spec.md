# store-management Specification

## Purpose
How store owners manage their store's teachers and students, and what they are allowed to see.

## Requirements
### Requirement: Store pages are limited to the store's owner
The system SHALL allow access to `/store` and `/api/store/*` only to the current owner of an active store, checked against the database on every request. Invitation acceptance and a member's own store settings are exempt from the owner check.

#### Scenario: Teacher without store ownership
- **WHEN** a teacher who doesn't own a store opens `/store`
- **THEN** the system redirects them to `/dashboard`

#### Scenario: Record from another store
- **WHEN** a store owner requests a teacher or student who isn't in their store
- **THEN** the system responds with 404

### Requirement: Teachers join by invitation
The system SHALL let store owners invite teachers by email. An invitation MUST expire after 7 days, work once, and be accepted only by a signed-in teacher whose email matches it.

#### Scenario: Invitation accepted
- **WHEN** the invited teacher accepts a valid invitation
- **THEN** they become an active member and their existing students remain private

#### Scenario: Invited person has no account
- **WHEN** someone without an account opens the invitation
- **THEN** they can register as a teacher and then accept it

#### Scenario: Wrong account
- **WHEN** a signed-in teacher with a different email opens the invitation
- **THEN** the system doesn't add them and explains which account to use without showing the full invited email

#### Scenario: Teacher already in a store
- **WHEN** a teacher with a store membership tries to accept an invitation
- **THEN** the system rejects it and explains that they must leave their current store first

### Requirement: Students are store or private
The system SHALL record whether each student belongs to the teacher's store or is private. When an active store member adds a student, the form MUST offer both choices with "store student" preselected.

#### Scenario: Member adds a private student
- **WHEN** a store member adds a student and chooses "private student"
- **THEN** the student doesn't appear anywhere in `/store`

#### Scenario: Teacher without a store
- **WHEN** a teacher who isn't in a store adds a student
- **THEN** the form shows no store choice and the student is private

#### Scenario: Teacher shares an existing private student
- **WHEN** a member confirms changing their private student to a store student
- **THEN** the store owner can see and transfer that student

### Requirement: Store owners see limited information
The system SHALL show store owners each member's name, email, phone number, status and count of store students, and each store student's name, contact details, status, teacher and completed lesson count. Store pages and APIs MUST NOT return lesson notes, homework, student invoices, teacher earnings, or anything about private students.

#### Scenario: Store owner views a teacher
- **WHEN** a store owner opens a member with three store students and two private students
- **THEN** the page lists the three store students and gives no sign of the private ones

#### Scenario: Store owner opens a lesson by its URL
- **WHEN** a store owner opens a lesson taught by another teacher in the store
- **THEN** access is denied, as for any other teacher

### Requirement: Store owners deactivate and delete store students
The system SHALL let store owners deactivate, reactivate and permanently delete store students, under the same record-keeping rules as deletion by a teacher.

#### Scenario: Store student deleted
- **WHEN** a store owner confirms deleting a store student
- **THEN** the student is deleted and the teacher's invoices for them are kept

