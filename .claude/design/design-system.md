# Design System (OpenAI-Inspired)

## Color Palette

### Neutral (Primary Palette)

```
--neutral-50:  #fafafa    --neutral-100: #f5f5f5    --neutral-200: #e5e5e5
--neutral-300: #d4d4d4    --neutral-400: #a3a3a3    --neutral-500: #737373
--neutral-600: #525252    --neutral-700: #404040    --neutral-800: #262626
--neutral-900: #171717    --neutral-950: #0a0a0a
```

### Turquoise Accent

```
--turquoise-50:  #f0fdfc   --turquoise-100: #ccfbf7   --turquoise-200: #99f6ef
--turquoise-300: #5eebe4   --turquoise-400: #2dd4cc   --turquoise-500: #14b8b3
--turquoise-600: #0d9289   --turquoise-700: #0f766e   --turquoise-800: #115e59
--turquoise-900: #134e4a
```

### Semantic Tokens

`tailwind.config.js` sets the values that classes such as `bg-accent` use:

```
primary: #14b8b3       accent: #f5f5f5             background: #fafafa
foreground: #000000    muted: #f5f5f5              muted-foreground: #595959
input: #ffffff         border: hsl(0, 0%, 80%)     ring: #14b8b3
```

`app/globals.css` defines CSS variables with the same names, but some values differ (foreground, border). The Tailwind classes don't read those variables, so use the classes.

### Text Contrast

Text meets WCAG AA: 4.5:1, or 3:1 for large text.

- `text-foreground` is for what people came to read. `text-muted-foreground` (6.4:1 or better on our grays) is for labels, dates and hints.
- `text-turquoise-700` is for small turquoise text, such as "Complete" and "Now".

**Accepted exception:** turquoise `#14b8b3` (`primary`) with white is 2.46:1. It stays for button text and links because it is the brand color. Don't report it again, and don't use it for other text.

### Additional Colors

`#4c5b6e` · `#417685` · `#417d8c` · `#e4e9ec` · `#c4d1d6` · `#a5b7bf`

## Typography

**Font Families:**
- `font-sans`: Inter, system-ui, sans-serif (primary)
- `font-serif`: Charter, Georgia, serif
- `font-mono`: Menlo, Monaco, 'Courier New', monospace

**Scale:** `text-xs` (12px) → `text-sm` (14px) → `text-base` (16px) → `text-lg` (18px) → `text-xl` (20px) → `text-2xl` (24px) → `text-3xl` (30px) → `text-4xl` (36px) → `text-5xl` (48px) → `text-6xl` (60px)

## Component Patterns

### Buttons and Cards

Use `Button` and `Card` from `components/ui/`. Button variants are `primary` (turquoise), `secondary`, `outline`, `ghost`, `destructive` and `link`.

### Touch Sizes

Buttons, inputs, selects and menu items are 44px tall on phones and return to their compact size at `md`. The components in `components/ui/` do this already.

- Don't set a plain height such as `h-8` on them, which removes the phone size. If one needs a different desktop size, use `md:h-8`.
- Hand-written controls need the same: `min-h-11 md:min-h-9`.

### Row Lists

Use one `Card` with a `divide-y` list, not a grid of cards, for things people scan or compare. Each row has the name first, muted details below it, and the value or action on the right. On phones the right side moves below or beside the details, and nothing scrolls sideways.

| Content | Component |
| --- | --- |
| Invoices | `components/invoices/invoice-row.tsx` |
| Checklists | `components/student-checklists/checklist-row.tsx` |
| Recommendations | `components/recommendations/recommendation-row.tsx` |
| Students | `components/students/student-list.tsx` |
| Today's lessons | `components/dashboard/todays-lessons.tsx` |

- Show the action people came for as a button. Put the rest, and always Delete, in an `ActionMenu` or a labelled icon button.
- Progress bars are turquoise at every percentage. Finished items say "Complete" once and go last.

### Schedule

- Lesson: turquoise fill. Logged lesson: white with a check and "Logged". Time that can be booked: dashed outline (day) or white (week). Time that can't: plain text (day) or gray (week).
- Status never depends on color alone.

### Status Badges
- Subtle style: `bg-*-50 text-*-700 border border-*-200`.
- Green is paid, blue is sent or viewed, yellow is pending, red is overdue, gray is cancelled.
- An unpaid invoice past its due date shows as overdue, whatever its saved status says. Use `isOverdue` from `lib/invoice-status.ts`.

### Printing

Printed pages lay out at about 720px, so use `sm:` for columns that should appear on paper. Hide controls with `print:hidden`, and never put it on a parent of the page content.

## Design Principles

- **Clean Minimalism**: Neutral grays as primary palette
- **Turquoise Accent**: For CTAs, highlights, and interactive elements
- **Subtle Shadows**: Minimal (`shadow-sm`, `shadow-md`)
- **Focus States**: Clean `focus-visible` rings using turquoise
- **All Roles**: Unified design — no role-specific colors
- **No Icon Underlines**: Icons and icon buttons never have underlines
