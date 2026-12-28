## MODIFIED Requirements

### Requirement: Error announcements for screen readers
The system SHALL announce form validation errors to screen reader users using ARIA live regions in addition to visual error display.

#### Scenario: Screen reader error announcement on submit
- **WHEN** user submits form with validation errors
- **THEN** errors are both visually displayed AND announced via `aria-live="polite"` region

#### Scenario: Individual field validation announcements
- **WHEN** user leaves invalid field (onBlur)
- **THEN** field-specific error is announced via live region

#### Scenario: Error clearing announcement
- **WHEN** user corrects invalid field
- **THEN** live region announces field is now valid or clears previous error message

#### Scenario: Multi-field error summary
- **WHEN** form has multiple validation errors on submit
- **THEN** live region announces total error count and list of fields with errors

## ADDED Requirements

### Requirement: Error message association
The system SHALL associate error messages with form fields using `aria-describedby` attribute for screen reader context.

#### Scenario: Input field with error described by ID
- **WHEN** validation error appears for field
- **THEN** input has `aria-describedby` pointing to error message ID

#### Scenario: Screen reader reads field and error together
- **WHEN** screen reader focuses on invalid field
- **THEN** field label, current value, AND error message are all read

### Requirement: Required field indicators
The system SHALL indicate required form fields using both visual markers and `aria-required` attribute.

#### Scenario: Required field marked visually and semantically
- **WHEN** form renders with required fields
- **THEN** fields have visual asterisk AND `aria-required="true"` attribute

#### Scenario: Required field validation message
- **WHEN** user submits form with empty required field
- **THEN** error message explicitly states field is required
