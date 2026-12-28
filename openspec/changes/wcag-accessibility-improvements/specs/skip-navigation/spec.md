## ADDED Requirements

### Requirement: Skip to main content link
The system SHALL provide a keyboard-accessible skip navigation link on all pages that allows users to bypass repetitive navigation elements and jump directly to the main content area.

#### Scenario: Skip link appears on keyboard focus
- **WHEN** user presses Tab key on page load
- **THEN** skip link becomes visible at the top of the page with text "Skip to main content"

#### Scenario: Skip link navigates to main content
- **WHEN** user activates skip link (Enter or Space key)
- **THEN** focus moves to main content area and page scrolls to show content

#### Scenario: Skip link is hidden by default
- **WHEN** user views page without keyboard navigation
- **THEN** skip link is visually hidden but remains in DOM for screen readers

#### Scenario: Skip link works on all authenticated pages
- **WHEN** user navigates to any dashboard, settings, or feature page
- **THEN** skip link is present and functional on every page layout
