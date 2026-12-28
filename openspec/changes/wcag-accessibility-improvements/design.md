## Context

The app uses shadcn/ui components (Radix UI primitives) with TailwindCSS and an OpenAI-inspired design system. Current accessibility foundation includes:
- Radix UI primitives with built-in keyboard navigation and ARIA patterns
- `focus-visible` states on interactive elements
- Proper form label associations
- 44px touch target minimums defined in Tailwind config

Gaps identified: insufficient color contrast, missing skip links, no landmark regions, limited ARIA coverage outside Radix components, and no motion preference support.

Stakeholders: All users (teachers and students), with particular benefit to users with visual impairments, motor disabilities, or who rely on assistive technologies.

## Goals / Non-Goals

**Goals:**
- Achieve WCAG 2.1 AA compliance across all interactive features
- Maintain existing design aesthetic while improving accessibility
- Zero breaking changes to existing component APIs
- Enable keyboard-only navigation throughout the app
- Support screen readers with proper semantic structure and announcements
- Respect user accessibility preferences (motion, contrast)

**Non-Goals:**
- WCAG 2.1 AAA compliance (AA is sufficient for legal requirements)
- Automated CI accessibility testing (manual testing checklist instead)
- Complete redesign of color palette (minimal adjustments only)
- Internationalization or RTL support (separate effort)

## Decisions

### 1. Color Contrast Adjustments

**Decision:** Adjust `neutral-500` from `#737373` to `#6b6b6b` and `muted-foreground` from `hsl(0, 0%, 5%)` to `#595959` to achieve 4.5:1 contrast on white backgrounds.

**Rationale:** Minimal visual impact while meeting WCAG AA standards. Only affects secondary text, not primary content.

**Alternatives Considered:**
- Use darker colors (`#5a5a5a`): Higher contrast but too stark against the neutral palette
- Add background shading: Breaks design system consistency

### 2. Skip Navigation Implementation

**Decision:** Add a visually hidden skip link at the top of every page layout that appears on focus. Position: fixed top-left, styles: `sr-only` class with `focus:not-sr-only` override.

**Rationale:** Standard WCAG pattern. Hidden until keyboard navigation activates it, doesn't affect visual design.

**Alternatives Considered:**
- Always-visible skip link: Clutters UI for majority of users
- Skip link only on landing page: Doesn't help authenticated users navigating dashboard

### 3. Landmark Regions

**Decision:** Wrap layouts with semantic HTML5 landmarks:
- `<header>` with no ARIA label (implicit banner landmark)
- `<nav aria-label="Main navigation">` for navigation menus
- `<main id="main-content">` for page content (target of skip link)
- `<aside aria-label="Sidebar">` for dashboard sidebar
- `<footer>` with no ARIA label (implicit contentinfo landmark)

**Rationale:** Semantic HTML provides free accessibility benefits. ARIA labels only where multiple landmarks of same type exist (e.g., multiple `nav` elements).

**Alternatives Considered:**
- ARIA roles on divs (`role="navigation"`): Less semantic, harder to maintain
- Single main landmark only: Insufficient for complex screen reader navigation

### 4. Reduced Motion Support

**Decision:** Add `@media (prefers-reduced-motion: reduce)` queries in `globals.css` that disable animations on:
- Transitions (buttons, dialogs, toasts)
- Radix UI animations (`data-[state=open]:animate-in`)
- Custom animations (shimmer, spin)

Override with `motion-safe:` and `motion-reduce:` Tailwind utilities where needed.

**Rationale:** Respects user OS-level preferences. No JS required. Maintains functionality while removing motion.

**Alternatives Considered:**
- JavaScript preference detection: Adds complexity, unnecessary when CSS supports it natively
- Disable all animations globally: Removes helpful feedback for users who can handle motion

### 5. Live Region Announcements

**Decision:** Add `<div role="status" aria-live="polite" aria-atomic="true" class="sr-only">` container to form components. Populate with error messages on validation failure.

Use `aria-live="polite"` for form errors (non-urgent) and `aria-live="assertive"` for critical errors (session expiry, network failures).

**Rationale:** Screen readers announce errors without moving focus. `aria-atomic="true"` ensures entire message is read.

**Alternatives Considered:**
- Focus first error field: Disruptive, doesn't work for multi-field errors
- Toast notifications only: Not accessible without live regions
- `role="alert"` everywhere: Too aggressive, interrupts users

### 6. Focus Trap Enhancement

**Decision:** Verify Radix UI Dialog's built-in focus trap behavior. Add explicit `tabIndex={-1}` on background overlay to prevent focus escape. Document expected behavior in `.claude/design/accessibility.md`.

**Rationale:** Radix UI already implements focus trapping. Our role is to verify and document, not re-implement.

**Alternatives Considered:**
- Custom focus trap implementation: Unnecessary, Radix UI handles this
- focus-trap-react library: Redundant with Radix UI primitives

### 7. High Contrast Mode

**Decision:** Add `@media (prefers-contrast: high)` queries to increase border widths, add explicit borders to borderless elements, and boost text contrast to 7:1 ratio.

**Rationale:** Modern browsers support this preference. Layered on top of existing styles, no default impact.

**Alternatives Considered:**
- Manual toggle in settings: Adds UI complexity, ignores OS preference
- Skip high contrast entirely: Excludes users with severe visual impairments

## Risks / Trade-offs

**[Risk]** Color adjustments might subtly alter brand perception
→ **Mitigation:** Changes are minimal (1-2 shades darker). Test with stakeholders before deploying.

**[Risk]** Motion preferences might hide important animations (loading states, transitions)
→ **Mitigation:** Use opacity changes and static visual indicators as alternatives. Test motion-reduced experience.

**[Risk]** Live regions might over-announce in complex forms
→ **Mitigation:** Use `aria-live="polite"` and debounce announcements. Only announce final validation state, not intermediate changes.

**[Risk]** Skip link might confuse users unfamiliar with keyboard navigation
→ **Mitigation:** Only visible on focus (when Tab is pressed). Include help text: "Press Tab to skip to main content."

**[Trade-off]** Adding semantic landmarks requires restructuring some layouts
→ **Impact:** Minimal. Most layouts already use `<header>`, `<main>`, etc. Only sidebar needs refactor.

**[Trade-off]** High contrast mode may look less polished
→ **Acceptance:** High contrast is opt-in for users who need it. Functionality over aesthetics in this mode.

## Migration Plan

**Phase 1: Non-breaking visual updates**
1. Update Tailwind config color values
2. Add motion preference media queries to globals.css
3. Deploy and monitor for visual regressions

**Phase 2: Structural changes**
4. Add skip link to layout components
5. Wrap layouts with semantic landmarks
6. Deploy to staging, test with keyboard navigation

**Phase 3: Interactive enhancements**
7. Add live regions to form components
8. Verify focus trap behavior in dialogs
9. Add high contrast mode styles

**Rollback Strategy:**
- Color changes: Revert Tailwind config and redeploy
- Landmark regions: Backward compatible, no rollback needed
- Live regions: Can be disabled via feature flag if over-announcement occurs

**Testing:**
- Manual keyboard navigation (Tab, Enter, Escape, Arrow keys)
- Screen reader testing (VoiceOver on macOS, NVDA on Windows)
- Automated checks with Playwright + axe-core
- Visual regression testing with motion reduced preference enabled
