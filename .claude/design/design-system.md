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
foreground: #000000    muted: #f5f5f5              muted-foreground: hsl(0, 0%, 5%)
input: #ffffff         border: hsl(0, 0%, 80%)     ring: #14b8b3
```

`app/globals.css` defines CSS variables with the same names, but some values differ (foreground, muted-foreground, border). The Tailwind classes don't read those variables, so use the classes.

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

### Status Badges
- Subtle style: `bg-*-50 text-*-700 border border-*-200`

## Design Principles

- **Clean Minimalism**: Neutral grays as primary palette
- **Turquoise Accent**: For CTAs, highlights, and interactive elements
- **Subtle Shadows**: Minimal (`shadow-sm`, `shadow-md`)
- **Focus States**: Clean `focus-visible` rings using turquoise
- **All Roles**: Unified design — no role-specific colors
- **No Icon Underlines**: Icons and icon buttons never have underlines
