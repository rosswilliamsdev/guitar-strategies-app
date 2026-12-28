## ADDED Requirements

### Requirement: Respect motion preferences
The system SHALL disable or reduce animations and transitions when user has enabled reduced motion preference at the operating system level.

#### Scenario: Reduced motion disables transitions
- **WHEN** user has `prefers-reduced-motion: reduce` enabled
- **THEN** CSS transitions on buttons, links, and interactive elements are disabled or set to instant (0s duration)

#### Scenario: Reduced motion disables animations
- **WHEN** user has `prefers-reduced-motion: reduce` enabled
- **THEN** CSS animations (spin, shimmer, fade-in) are disabled

#### Scenario: Reduced motion disables dialog animations
- **WHEN** user has `prefers-reduced-motion: reduce` enabled AND opens a dialog/modal
- **THEN** dialog appears instantly without slide-in or fade-in animation

#### Scenario: Reduced motion preserves functionality
- **WHEN** animations are disabled
- **THEN** all functionality remains intact (loading states show static indicators, dialogs still open/close)

#### Scenario: Normal motion preferences preserved
- **WHEN** user has NOT enabled reduced motion
- **THEN** all animations and transitions function normally
