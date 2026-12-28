## Why

The app currently achieves partial WCAG 2.1 AA compliance (~60-70%) with accessibility gaps that prevent some users from effectively using the platform. Color contrast issues, missing navigation aids, and incomplete ARIA coverage create barriers for users with disabilities. Improving accessibility is both a legal requirement and expands the app's reach to all guitar students and teachers.

## What Changes

- Fix color contrast ratios to meet WCAG AA 4.5:1 minimum for normal text
- Add skip navigation link for keyboard users to bypass header/nav
- Implement semantic landmark regions (`<main>`, `<nav>`, `<aside>`) with proper labels
- Add descriptive alt text for all images
- Support reduced motion preferences using `prefers-reduced-motion`
- Add live region announcements for form errors and dynamic content
- Implement comprehensive focus trap management in modals/dialogs
- Document heading hierarchy and ensure proper semantic structure
- Add high contrast mode support for visual accessibility
- Create accessibility testing documentation and checklist

## Capabilities

### New Capabilities
- `skip-navigation`: Skip to main content link for keyboard navigation
- `landmark-regions`: Semantic HTML5 landmark regions with ARIA labels
- `reduced-motion`: Respect user motion preferences for animations
- `live-regions`: ARIA live regions for dynamic content announcements
- `high-contrast-mode`: Enhanced visual contrast mode support

### Modified Capabilities
- `form-validation`: Add ARIA live region error announcements to existing forms
- `color-contrast`: Update color palette values to meet WCAG AA standards
- `focus-management`: Enhanced focus trap in existing modals and dialogs

## Impact

**Components Affected:**
- All form components (login, registration, settings, booking, lessons, invoices)
- Navigation components (Header, MobileHeader, DashboardSidebar)
- UI primitives (Button, Input, Select, Dialog, Alert, Toast)
- Layout components (all page layouts with new landmark regions)

**Configuration:**
- `tailwind.config.js`: Color contrast adjustments for neutral-500, muted-foreground
- `app/globals.css`: New motion preference media queries, high contrast styles
- `.claude/design/accessibility.md`: Updated accessibility standards documentation

**Testing:**
- New Playwright accessibility tests with axe-core
- Manual keyboard navigation testing checklist
- Screen reader testing protocol documentation

**Non-goals:**
- Complete WCAG 2.1 AAA compliance (targeting AA level only)
- Automated accessibility testing in CI (manual testing for now)
- Internationalization/translations (separate future effort)
