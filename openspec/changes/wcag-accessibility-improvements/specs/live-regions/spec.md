## ADDED Requirements

### Requirement: Form error announcements
The system SHALL use ARIA live regions to announce form validation errors to screen reader users without moving focus from the input field.

#### Scenario: Polite announcement for validation errors
- **WHEN** user submits form with validation errors
- **THEN** error messages are announced via `aria-live="polite"` region

#### Scenario: Atomic announcements
- **WHEN** live region content updates
- **THEN** entire error message is read as a single unit (using `aria-atomic="true"`)

#### Scenario: Visually hidden live region
- **WHEN** live region is added to form
- **THEN** live region container uses `sr-only` class (screen readers only, not visible)

### Requirement: Critical error announcements
The system SHALL use assertive live regions for urgent errors that require immediate user attention.

#### Scenario: Assertive announcement for session expiry
- **WHEN** user session expires
- **THEN** error is announced via `aria-live="assertive"` region

#### Scenario: Assertive announcement for network errors
- **WHEN** network request fails
- **THEN** error message is announced immediately via assertive live region

### Requirement: Success confirmations
The system SHALL announce successful form submissions and actions to screen reader users.

#### Scenario: Success message announcement
- **WHEN** user successfully submits form (login, booking, invoice)
- **THEN** success message is announced via `aria-live="polite"` region

#### Scenario: Status updates for background actions
- **WHEN** background action completes (file upload, data export)
- **THEN** completion status is announced via live region
