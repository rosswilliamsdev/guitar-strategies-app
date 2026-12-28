## ADDED Requirements

### Requirement: Semantic landmark regions
The system SHALL use semantic HTML5 landmark elements to structure page layouts, enabling screen reader users to navigate by landmarks.

#### Scenario: Header landmark
- **WHEN** page loads
- **THEN** top navigation is wrapped in `<header>` element providing banner landmark

#### Scenario: Main content landmark
- **WHEN** page loads
- **THEN** primary content area is wrapped in `<main id="main-content">` element

#### Scenario: Navigation landmark with label
- **WHEN** page contains navigation menu
- **THEN** navigation is wrapped in `<nav aria-label="Main navigation">` element

#### Scenario: Sidebar landmark with label
- **WHEN** dashboard page loads
- **THEN** sidebar is wrapped in `<aside aria-label="Sidebar">` element

#### Scenario: Footer landmark
- **WHEN** page contains footer
- **THEN** footer content is wrapped in `<footer>` element providing contentinfo landmark

### Requirement: Unique landmark labels
The system SHALL provide unique ARIA labels for multiple landmarks of the same type to distinguish them for screen reader users.

#### Scenario: Multiple navigation regions
- **WHEN** page has both main navigation and secondary navigation
- **THEN** each `<nav>` has distinct `aria-label` (e.g., "Main navigation", "Secondary navigation")

#### Scenario: Single landmark types need no label
- **WHEN** page has only one `<header>` or `<footer>`
- **THEN** no `aria-label` is required (implicit landmark role is sufficient)
