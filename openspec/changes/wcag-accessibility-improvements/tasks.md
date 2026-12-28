## 1. Color Contrast Updates (P0 - Frontend)

- [ ] 1.1 Update `neutral-500` color in `tailwind.config.js` from `#737373` to `#6b6b6b`
- [ ] 1.2 Update `muted-foreground` color in `tailwind.config.js` from `hsl(0, 0%, 5%)` to `#595959`
- [ ] 1.3 Adjust placeholder text color in `app/globals.css` from `#adb5bd` to `#9ca3af`
- [ ] 1.4 Test color changes visually on dashboard, forms, and settings pages
- [ ] 1.5 Verify contrast ratios using browser DevTools or WebAIM contrast checker

**Acceptance:** All text meets WCAG AA 4.5:1 contrast minimum. No visual regressions.

**Files:** `tailwind.config.js`, `app/globals.css`

## 2. Skip Navigation Link (P0 - Frontend)

- [ ] 2.1 Add skip link component to `app/(dashboard)/layout.tsx`
- [ ] 2.2 Add skip link component to `app/(auth)/layout.tsx`
- [ ] 2.3 Add skip link to marketing page `app/page.tsx`
- [ ] 2.4 Create `sr-only` and `focus:not-sr-only` styles in `globals.css` if not present
- [ ] 2.5 Test skip link appears on Tab press and navigates to main content

**Acceptance:** Skip link visible on first Tab press on all pages. Focus moves to `#main-content` on activation.

**Files:** `app/(dashboard)/layout.tsx`, `app/(auth)/layout.tsx`, `app/page.tsx`, `app/globals.css`

## 3. Semantic Landmark Regions (P0 - Frontend)

- [ ] 3.1 Wrap header in `<header>` element in `components/layout/header.tsx`
- [ ] 3.2 Wrap header in `<header>` element in `components/layout/mobile-header.tsx`
- [ ] 3.3 Add `<main id="main-content">` wrapper to dashboard layout in `app/(dashboard)/layout.tsx`
- [ ] 3.4 Add `<main id="main-content">` wrapper to auth layout in `app/(auth)/layout.tsx`
- [ ] 3.5 Wrap dashboard sidebar in `<nav aria-label="Main navigation">` in `components/layout/dashboard-sidebar.tsx`
- [ ] 3.6 Wrap footer in `<footer>` element in `components/layout/footer.tsx`
- [ ] 3.7 Test landmark navigation with VoiceOver (macOS) or NVDA (Windows)

**Acceptance:** Screen readers announce all landmarks. Users can navigate by landmarks (Ctrl+Opt+U on macOS).

**Files:** `components/layout/header.tsx`, `components/layout/mobile-header.tsx`, `components/layout/dashboard-sidebar.tsx`, `components/layout/footer.tsx`, `app/(dashboard)/layout.tsx`, `app/(auth)/layout.tsx`

## 4. Reduced Motion Support (P1 - Frontend)

- [ ] 4.1 Add `@media (prefers-reduced-motion: reduce)` block to `app/globals.css`
- [ ] 4.2 Disable transition durations (set to `0s`) for buttons, links, inputs in reduced motion
- [ ] 4.3 Disable Radix UI animations (`data-[state=open]:animate-in`) in reduced motion
- [ ] 4.4 Disable custom animations (shimmer, spin) in reduced motion
- [ ] 4.5 Test with reduced motion enabled in OS settings (macOS: Accessibility → Display → Reduce Motion)
- [ ] 4.6 Verify loading spinners show static indicator when motion reduced

**Acceptance:** All animations disabled when `prefers-reduced-motion: reduce` is enabled. Functionality preserved.

**Files:** `app/globals.css`

## 5. Live Region Announcements for Forms (P0 - Frontend)

- [ ] 5.1 Add live region container to `components/auth/login-form.tsx`
- [ ] 5.2 Add live region container to `components/auth/register-form.tsx` (if exists)
- [ ] 5.3 Add live region container to `components/settings/teacher-settings-form.tsx`
- [ ] 5.4 Add live region container to `components/lessons/lesson-form.tsx`
- [ ] 5.5 Add live region container to `components/invoices/invoice-form.tsx` (if exists)
- [ ] 5.6 Add live region container to `components/booking/BookingInterface.tsx`
- [ ] 5.7 Populate live region with error messages on validation failure
- [ ] 5.8 Test with screen reader (errors should be announced without focus change)

**Acceptance:** Form errors announced via `aria-live="polite"`. Success messages also announced.

**Files:** `components/auth/login-form.tsx`, `components/settings/teacher-settings-form.tsx`, `components/lessons/lesson-form.tsx`, `components/booking/BookingInterface.tsx`

## 6. Error Message Association (P1 - Frontend)

- [ ] 6.1 Add `aria-describedby` to input fields in `components/ui/input.tsx` when error prop is present
- [ ] 6.2 Add `aria-describedby` to textarea fields in `components/ui/textarea.tsx` when error prop is present
- [ ] 6.3 Add `aria-describedby` to select fields in `components/ui/select.tsx` when error prop is present
- [ ] 6.4 Ensure error message containers have unique IDs matching `aria-describedby` value
- [ ] 6.5 Test with screen reader (field label + value + error should all be read together)

**Acceptance:** Screen readers announce error messages when focusing invalid fields.

**Files:** `components/ui/input.tsx`, `components/ui/textarea.tsx`, `components/ui/select.tsx`

## 7. Required Field Indicators (P1 - Frontend)

- [ ] 7.1 Add `aria-required="true"` to required input fields in `components/ui/input.tsx`
- [ ] 7.2 Add `aria-required="true"` to required textarea fields in `components/ui/textarea.tsx`
- [ ] 7.3 Add `aria-required="true"` to required select fields in `components/ui/select.tsx`
- [ ] 7.4 Update `components/ui/label.tsx` to show visual asterisk for required fields (if not present)
- [ ] 7.5 Test with screen reader (required state should be announced)

**Acceptance:** Required fields announced by screen readers. Visual asterisk visible.

**Files:** `components/ui/input.tsx`, `components/ui/textarea.tsx`, `components/ui/select.tsx`, `components/ui/label.tsx`

## 8. Focus Management Enhancements (P1 - Frontend)

- [ ] 8.1 Verify Radix UI Dialog focus trap in `components/ui/dialog.tsx`
- [ ] 8.2 Add `tabIndex={-1}` to dialog overlay if not present
- [ ] 8.3 Test focus trap with keyboard (Tab should cycle within dialog)
- [ ] 8.4 Test focus return on dialog close (focus returns to trigger element)
- [ ] 8.5 Increase focus ring width to 2px minimum in Tailwind config
- [ ] 8.6 Test focus order matches visual layout on all major pages

**Acceptance:** Focus trapped in dialogs. Focus indicators clearly visible. Focus order logical.

**Files:** `components/ui/dialog.tsx`, `tailwind.config.js`

## 9. High Contrast Mode Support (P2 - Frontend)

- [ ] 9.1 Add `@media (prefers-contrast: high)` block to `app/globals.css`
- [ ] 9.2 Increase border widths to 2px in high contrast mode
- [ ] 9.3 Add explicit borders to borderless elements (buttons, cards)
- [ ] 9.4 Boost text contrast to 7:1 minimum (adjust color values)
- [ ] 9.5 Increase focus ring width to 3px in high contrast mode
- [ ] 9.6 Test with high contrast mode enabled in OS settings

**Acceptance:** All interactive elements have enhanced borders and contrast in high contrast mode.

**Files:** `app/globals.css`

## 10. Alt Text and Image Accessibility (P1 - Frontend)

- [ ] 10.1 Update logo alt text in `components/layout/header.tsx` to be more descriptive
- [ ] 10.2 Audit all `<img>` tags in marketing pages for alt text
- [ ] 10.3 Ensure decorative images use `alt=""` (empty alt)
- [ ] 10.4 Add alt text to any image uploads in library/lessons (if applicable)

**Acceptance:** All meaningful images have descriptive alt text. Decorative images have empty alt.

**Files:** `components/layout/header.tsx`, `app/page.tsx`, marketing components

## 11. Documentation Updates (P1 - Documentation)

- [ ] 11.1 Update `.claude/design/accessibility.md` with new WCAG AA compliance details
- [ ] 11.2 Document focus trap behavior in `.claude/design/accessibility.md`
- [ ] 11.3 Document color contrast ratios and adjusted values
- [ ] 11.4 Create keyboard navigation testing checklist
- [ ] 11.5 Create screen reader testing protocol (VoiceOver, NVDA)
- [ ] 11.6 Document motion preference and high contrast mode support

**Acceptance:** All accessibility improvements documented. Testing checklists created.

**Files:** `.claude/design/accessibility.md`, `.claude/testing/` (new directory)

## 12. Testing and Validation (P0 - QA)

- [ ] 12.1 Manual keyboard navigation test on dashboard, forms, modals
- [ ] 12.2 Screen reader test with VoiceOver (macOS) on all major flows
- [ ] 12.3 Test reduced motion preference enabled (verify animations disabled)
- [ ] 12.4 Test high contrast mode enabled (verify enhanced borders/contrast)
- [ ] 12.5 Run automated accessibility check with axe DevTools browser extension
- [ ] 12.6 Test skip link on all page layouts
- [ ] 12.7 Test form validation announcements with screen reader
- [ ] 12.8 Verify focus trap in all modal dialogs

**Acceptance:** All WCAG AA criteria passing. No critical accessibility violations.

**Dependencies:** Requires all previous tasks completed.
