## MODIFIED Requirements

### Requirement: WCAG AA color contrast compliance
The system SHALL maintain a minimum 4.5:1 contrast ratio for all normal text and 3:1 for large text (18pt or 14pt bold) against their backgrounds.

#### Scenario: Body text contrast on white background
- **WHEN** page renders with default background
- **THEN** all body text (neutral-950, #0a0a0a) has at least 4.5:1 contrast against white

#### Scenario: Secondary text contrast on white background
- **WHEN** page renders secondary text (labels, captions)
- **THEN** neutral-500 (#6b6b6b adjusted) has at least 4.5:1 contrast against white (#fafafa)

#### Scenario: Muted text contrast on light backgrounds
- **WHEN** page renders muted foreground text
- **THEN** muted-foreground (#595959 adjusted) has at least 4.5:1 contrast against background (#fafafa)

#### Scenario: Button text contrast
- **WHEN** primary button renders
- **THEN** white text on turquoise-500 (#14b8b3) has at least 4.5:1 contrast

#### Scenario: Link text contrast
- **WHEN** links render
- **THEN** turquoise-500 (#14b8b3) has at least 4.5:1 contrast against background

#### Scenario: Placeholder text contrast
- **WHEN** form input shows placeholder
- **THEN** placeholder text (#9ca3af adjusted) has at least 4.5:1 contrast against white input background

## ADDED Requirements

### Requirement: Color is not the only indicator
The system SHALL NOT rely on color alone to convey information, status, or prompt user action.

#### Scenario: Error states use icon and color
- **WHEN** form field shows error state
- **THEN** error is indicated by both red color AND error icon AND text message

#### Scenario: Status badges use text and color
- **WHEN** lesson status badge displays
- **THEN** status uses both color AND text label (e.g., "Completed", "Cancelled")

#### Scenario: Required fields use asterisk and attribute
- **WHEN** required form field renders
- **THEN** requirement is indicated by asterisk, `aria-required` attribute, AND label text
