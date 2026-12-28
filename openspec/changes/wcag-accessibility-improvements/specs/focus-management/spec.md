## MODIFIED Requirements

### Requirement: Focus trap in modal dialogs
The system SHALL trap keyboard focus within modal dialogs, preventing focus from moving to background content until dialog is closed.

#### Scenario: Tab cycles within dialog
- **WHEN** modal dialog is open AND user presses Tab
- **THEN** focus moves to next focusable element within dialog, wrapping to first element after last

#### Scenario: Shift+Tab cycles backward within dialog
- **WHEN** modal dialog is open AND user presses Shift+Tab
- **THEN** focus moves to previous focusable element within dialog, wrapping to last element before first

#### Scenario: Focus returns on close
- **WHEN** user closes modal dialog (Escape, close button, or backdrop click)
- **THEN** focus returns to element that triggered the dialog

#### Scenario: Background is not focusable
- **WHEN** modal dialog is open
- **THEN** background overlay has `tabIndex={-1}` preventing accidental focus

## ADDED Requirements

### Requirement: Visible focus indicators
The system SHALL provide clearly visible focus indicators on all interactive elements with minimum 2px outline.

#### Scenario: Keyboard focus shows ring
- **WHEN** user navigates to interactive element via keyboard
- **THEN** element displays turquoise focus ring with 2px width minimum

#### Scenario: Mouse focus uses subtle indicator
- **WHEN** user clicks interactive element
- **THEN** focus indicator is subtle or hidden (using `focus-visible` instead of `focus`)

#### Scenario: Focus indicator high contrast
- **WHEN** user has high contrast mode enabled
- **THEN** focus indicators are at least 3px width with 7:1 contrast

### Requirement: Focus order follows visual layout
The system SHALL ensure keyboard focus order matches the visual reading order (left-to-right, top-to-bottom).

#### Scenario: Form fields follow DOM order
- **WHEN** user tabs through form
- **THEN** focus moves through fields in visual order without jumping

#### Scenario: Modal dialog focus order
- **WHEN** dialog opens
- **THEN** first focusable element is close button or primary action (follows visual hierarchy)

### Requirement: Skip repetitive content focus management
The system SHALL allow keyboard users to skip repetitive interactive elements (e.g., long lists of links).

#### Scenario: Skip link bypasses navigation
- **WHEN** user activates skip link
- **THEN** focus moves to main content, skipping navigation menu items
