# UI audit, stage 1: daily teacher and student screens

Audited 2026-12-29 at 390x844 (phone) and 1440x900 (desktop), on branch
`feature/ui-audit-stage-1`. The before screenshots are of `main` at 02ce96c.

The biggest problems are about the task, not the styling. Pages drop
information the app already has, such as which student a lesson is for, and
dashboards don't show today. The look needs refinement rather than replacement:
clearer secondary text, consistent page headers, and less repetition.

Findings are ranked by effect on the user and how often the task is done.
The findings below describe the app before any changes. See [Results](#results)
for what was done.

## Summary

| # | Finding | Task | Effort | Scope |
| --- | --- | --- | --- | --- |
| 1 | New Lesson forgets which student you chose | Log a lesson | S | One screen, two links |
| 2 | The day schedule gives empty time as much space as lessons | Check the day | M | One screen |
| 3 | The teacher dashboard doesn't show who is coming today | Check the day | M | One screen |
| 4 | The student dashboard shows lessons months away as "recent" | Find notes | M | One screen |
| 5 | The lessons list silently stops at 20 | Find notes | M | One component, both roles |
| 6 | Creating an invoice lists every lesson twice | Create an invoice | M | One screen |
| 7 | Secondary text is nearly black, so everything looks equally important | All | S | Shared token |
| 8 | The invoice list doesn't show what is owed, and Delete is always visible | Chase payment | M | One screen |
| 9 | The lesson dialog is cut off on phones | Check the day | S | One dialog |
| 10 | Printing an invoice gives a blank page | Send an invoice | S | Shared layout, one screen |
| 11 | Buttons and fields are small for phone use | All | M | Shared components |
| 12 | The students list uses tall cards with little information | Find a student | M | One screen |
| 13 | The new lesson form buries the notes on phones | Log a lesson | M | One screen |
| 14 | Icon-only buttons have no name for screen readers | Several | S | Several screens |
| 15 | Student page: wrong invoice month, unfiltered links, misleading button | Look up a student | S | One screen |
| 16 | Lesson titles name the wrong person | Find notes | S | Two components |
| 17 | Page headers, spacing and status badges differ by screen | All | M | Shared pattern |
| 18 | Checklists change colour by percentage and repeat "Complete!" | Track practice | M | Two components |
| 19 | Empty states are inconsistent, and one is untrue | First use | S | Shared component |
| 20 | Native browser alerts and off-centre select labels | Several | S | Shared components |

Effort: S is about one file, M is a rework of one screen or component, L is
several screens.

## Results

Findings 1 to 12 are done, plus two requests made after the audit. Findings 13
to 17, 19 and 20 were not approved and are unchanged, except that the schedule
arrows and the lesson list's Delete buttons now have names (14).

| # | What changed | Screenshots |
| --- | --- | --- |
| 1 | New Lesson keeps the student you came from. A student who isn't yours is ignored. | Before: [phone](screenshots/stage-1/phone/teacher-lesson-new-from-student.png), [desktop](screenshots/stage-1/desktop/teacher-lesson-new-from-student.png) · After: [phone](screenshots/stage-1-after/phone/teacher-lesson-new-from-student.png), [desktop](screenshots/stage-1-after/desktop/teacher-lesson-new-from-student.png) |
| 2 | The day is a list where longer lessons are taller and free time is one line. The week shows open, booked and unavailable time at a glance. | Before: [phone](screenshots/stage-1/phone/teacher-schedule-day.png), [desktop](screenshots/stage-1/desktop/teacher-schedule-day.png) · After: [phone](screenshots/stage-1-after/phone/teacher-schedule-day.png), [desktop](screenshots/stage-1-after/desktop/teacher-schedule-day.png) |
| 3 | Today's lessons come first, each with Log Lesson once it is about to start. | Before: [phone](screenshots/stage-1/phone/teacher-dashboard.png), [desktop](screenshots/stage-1/desktop/teacher-dashboard.png) · After: [phone](screenshots/stage-1-after/phone/teacher-dashboard.png), [desktop](screenshots/stage-1-after/desktop/teacher-dashboard.png) |
| 4 | The latest notes come first, then the next lesson. Only logged lessons are listed. | Before: [phone](screenshots/stage-1/phone/student-dashboard.png), [desktop](screenshots/stage-1/desktop/student-dashboard.png) · After: [phone](screenshots/stage-1-after/phone/student-dashboard.png), [desktop](screenshots/stage-1-after/desktop/student-dashboard.png) |
| 5 | Filters and Load More cover every lesson, with the true total. | Before: [phone](screenshots/stage-1/phone/teacher-lessons.png), [desktop](screenshots/stage-1/desktop/teacher-lessons.png) · After: [phone](screenshots/stage-1-after/phone/teacher-lessons.png), [desktop](screenshots/stage-1-after/desktop/teacher-lessons.png) |
| 6 | One list of lessons with checkboxes. Price edits open in place, and the total stays in view on phones. | Before: [phone](screenshots/stage-1/phone/teacher-invoice-new-filled.png), [desktop](screenshots/stage-1/desktop/teacher-invoice-new-filled.png) · After: [phone](screenshots/stage-1-after/phone/teacher-invoice-new-filled.png), [desktop](screenshots/stage-1-after/desktop/teacher-invoice-new-filled.png) |
| 7 | Secondary text is #595959, 7:1 on white. | Before: [phone](screenshots/stage-1/phone/teacher-later-settings.png), [desktop](screenshots/stage-1/desktop/teacher-later-settings.png) · After: [phone](screenshots/stage-1-after/phone/teacher-later-settings.png), [desktop](screenshots/stage-1-after/desktop/teacher-later-settings.png) |
| 8 | Unpaid and overdue totals, overdue first, Mark Paid on each row, Edit and Delete in a menu. | Before: [phone](screenshots/stage-1/phone/teacher-invoices.png), [desktop](screenshots/stage-1/desktop/teacher-invoices.png) · After: [phone](screenshots/stage-1-after/phone/teacher-invoices.png), [desktop](screenshots/stage-1-after/desktop/teacher-invoices.png) |
| 9 | The dialog fits, and its main button matches what logging will do. | Before: [phone](screenshots/stage-1/phone/teacher-schedule-lesson.png), [desktop](screenshots/stage-1/desktop/teacher-schedule-lesson.png) · After: [phone](screenshots/stage-1-after/phone/teacher-schedule-lesson.png), [desktop](screenshots/stage-1-after/desktop/teacher-schedule-lesson.png) |
| 10 | Invoices print. The sample invoice fits one Letter page. | Before: [phone](screenshots/stage-1/phone/teacher-invoice-print.png), [desktop](screenshots/stage-1/desktop/teacher-invoice-print.png) · After: [phone](screenshots/stage-1-after/phone/teacher-invoice-print.png), [desktop](screenshots/stage-1-after/desktop/teacher-invoice-print.png) |
| 11 | Shared buttons, fields and menu items are 44px tall on phones. | Before: [phone](screenshots/stage-1/phone/teacher-lesson-new.png), [desktop](screenshots/stage-1/desktop/teacher-lesson-new.png) · After: [phone](screenshots/stage-1-after/phone/teacher-lesson-new.png), [desktop](screenshots/stage-1-after/desktop/teacher-lesson-new.png) |
| 12 | One searchable row per student, with their next lesson. The row opens the student. | Before: [phone](screenshots/stage-1/phone/teacher-students.png), [desktop](screenshots/stage-1/desktop/teacher-students.png) · After: [phone](screenshots/stage-1-after/phone/teacher-students.png), [desktop](screenshots/stage-1-after/desktop/teacher-students.png) |
| Added | Checklists are rows, with one progress color and finished ones last. This also covers finding 18. | Before: [phone](screenshots/stage-1/phone/student-checklists.png), [desktop](screenshots/stage-1/desktop/student-checklists.png) · After: [phone](screenshots/stage-1-after/phone/student-checklists.png), [desktop](screenshots/stage-1-after/desktop/student-checklists.png) |
| Added | Recommendations look like a shop's search results: picture, details, price and link. | Before: [phone](screenshots/stage-1/phone/student-recommendations.png), [desktop](screenshots/stage-1/desktop/student-recommendations.png) · After: [phone](screenshots/stage-1-after/phone/student-recommendations.png), [desktop](screenshots/stage-1-after/desktop/student-recommendations.png) |

Still open after review:

- Logging a lesson before the day it is booked for still creates a separate
  lesson. That is how the API works, so the button says New Lesson there.
- Nothing sets an invoice's saved status to overdue. The list works it out from
  the due date, but other screens show the saved status.

## Findings

### 1. New Lesson forgets which student you chose

![New lesson opened from a student](screenshots/stage-1/phone/teacher-lesson-new-from-student.png)

- **Problem:** The student cards and student page link to
  `/lessons/new?studentId=…`, but the page ignores the ID and shows "Select a
  student". The schedule dialog's New Lesson link doesn't send an ID at all. The
  teacher chooses the same student twice, for every lesson, and could choose the
  wrong one.
- **Change:** Select the student from the link, and send the ID from the
  schedule dialog. Ignore an ID that isn't in the teacher's own student list.
- **Files:** `app/(dashboard)/lessons/new/page.tsx`,
  `components/lessons/lesson-form.tsx`,
  `components/schedule/lesson-management-modal.tsx`
- **Effort and scope:** S, one screen
- **Basis:** Observed bug. Supporting standard: [WCAG 3.3.7 Redundant Entry][redundant].

### 2. The day schedule gives empty time as much space as lessons

![Day schedule on a phone](screenshots/stage-1/phone/teacher-schedule-day.png)

- **Problem:** The day is 22 equal half-hour rows, so six lessons are spread
  among rows showing only "—". A 60-minute lesson appears as two separate
  blocks. Student names are 12px and centred. Nothing marks the current time or
  shows which lessons are already logged. On desktop, green "Open" cells
  dominate the week view.
- **Change:** Make each lesson one block sized to its length, with the time and
  student name left-aligned at normal text size. Collapse unavailable time, make
  open time quiet, and mark logged lessons and the current time.
- **Files:** `components/schedule/teacher-schedule-view.tsx`
- **Effort and scope:** M, one screen
- **WCAG tasks:** The "—" is 2.43:1. Tasks 1.1 and 1.2 change the shared tokens,
  not this `gray-400`.
- **Basis:** Standard: [WCAG 1.4.3 Contrast][contrast]. Trend:
  [Google Calendar's Schedule view][gcal] lists events by day.

### 3. The teacher dashboard doesn't show who is coming today

![Teacher dashboard on a phone](screenshots/stage-1/phone/teacher-dashboard.png)

- **Problem:** The page says "Here's what's happening today" but doesn't show
  who is coming. Recent Lessons lists only lessons already logged, so the demo
  teacher sees two of today's six. Quick Actions repeats the navigation.
- **Change:** Lead with today's lessons: time, student, and either Log lesson or
  Logged. Keep New Lesson as the one main action, remove the duplicate links,
  and move totals below. The page already loads these lessons, so no API or data
  access changes.
- **Files:** `app/(dashboard)/dashboard/page.tsx`,
  `components/dashboard/teacher-dashboard.tsx`
- **Effort and scope:** M, one screen. Best done after finding 1, which it links to.
- **Basis:** Research: [NN/g, visibility of system status][status]. Trend:
  [My Music Staff][mms] takes attendance from its calendar.

### 4. The student dashboard shows lessons months away as "recent"

![Student dashboard on a phone](screenshots/stage-1/phone/student-dashboard.png)

- **Problem:** Recent Lessons takes the latest dates first and excludes only
  cancelled lessons, so weekly bookings fill it with lessons in 2027. The
  student's last notes, the main reason to open the app, don't appear. The quick
  actions have no link to the library.
- **Change:** Show the next lesson, then the latest completed lesson with a
  notes preview and a link to it. Add a link to the library.
- **Files:** `app/(dashboard)/dashboard/page.tsx`,
  `components/dashboard/student-dashboard.tsx`
- **Effort and scope:** M, one screen
- **Basis:** Observed bug

### 5. The lessons list silently stops at 20

![Teacher lessons on desktop](screenshots/stage-1/desktop/teacher-lessons.png)

- **Problem:** The API returns 20 lessons by default and the list never asks for
  more. The heading says "20 Lessons" for This Month, when the demo teacher has
  49. Search and filters check only those 20, so an older note looks as if it
  doesn't exist. Students are affected after about five months of weekly lessons.
- **Change:** Send the date and student filters the API already supports, add
  Load more, and show the true total. Text search can only cover loaded lessons
  without an API change, so load every page for the chosen dates before
  searching, or label the search honestly.
- **Files:** `components/lessons/lesson-list.tsx`
- **Effort and scope:** M, one component used by both roles
- **Basis:** Observed bug

### 6. Creating an invoice lists every lesson twice

![Create invoice on a phone](screenshots/stage-1/phone/teacher-invoice-new-filled.png)

- **Problem:** Each lesson appears as a checkbox, then again as an editable item
  with its own fields. On a phone the filled form is 2755px, over three screens,
  with the total and Create button at the end. "Create New Invoice" appears
  twice.
- **Change:** Use one list. Selected lessons show date, length and price, with
  editing on request; custom items keep their fields. Keep the total and Create
  Invoice visible at the bottom on phones. Remove the second title.
- **Files:** `components/invoices/invoice-form.tsx`,
  `app/(dashboard)/invoices/new/page.tsx`
- **Effort and scope:** M, one screen
- **WCAG tasks:** 5.5 (error announcements) touches the same form
- **Basis:** Research: [Baymard, number of form fields][baymard]

### 7. Secondary text is nearly black

![Students on desktop](screenshots/stage-1/desktop/teacher-students.png)

- **Problem:** `muted-foreground` is `hsl(0, 0%, 5%)` in the Tailwind config and
  #737373 in the CSS variables. The classes use the first, so dates, hints and
  descriptions look the same as main text. This affects every screen.
- **Change:** Set both to #595959, as task 1.2 proposes. It is 7:1 on white.
- **Files:** `tailwind.config.js`, `app/globals.css`,
  `.claude/design/design-system.md`
- **Effort and scope:** S, shared token. It changes the later stages' screens
  too, so those need a check.
- **WCAG tasks:** 1.1, 1.2 and 1.3. **Task 1.3 is wrong:** it proposes #9ca3af for
  placeholders, which is about 2.5:1 and fails AA. Use #6b6b6b or darker.
- **Basis:** Standard: [WCAG 1.4.3 Contrast][contrast]. The hierarchy problem
  itself is a design judgement.

### 8. The invoice list doesn't show what is owed

![Invoices on a phone](screenshots/stage-1/phone/teacher-invoices.png)

- **Problem:** There is no total for unpaid or overdue invoices, and overdue
  ones aren't placed first. View, Edit, Mark Paid and Delete sit side by side on
  each unpaid card and wrap on phones, where about three invoices fit per
  screen. If filters match nothing, the page offers "Create Your First Invoice".
- **Change:** Show outstanding and overdue totals, put overdue first, and use
  compact rows. Keep Mark Paid visible and move Edit and Delete to the existing
  action menu. Offer Clear filters when filters match nothing.
- **Files:** `app/(dashboard)/invoices/page.tsx`,
  `components/invoices/invoice-card.tsx`,
  `components/invoices/invoice-filters.tsx`
- **Effort and scope:** M, one screen
- **Basis:** Research: [NN/g, consequential options close to benign ones][proximity]
  and [cards compared with lists][cards]. Trend: [Stripe][stripe] puts secondary
  invoice actions in an overflow menu.

### 9. The lesson dialog is cut off on phones

![Lesson dialog on a phone](screenshots/stage-1/phone/teacher-schedule-lesson.png)

- **Problem:** The dialog is 388px wide but its content needs 476px. Cancel
  Lesson and Close run off the right edge.
- **Change:** Stack the buttons on phones with New Lesson first, and let the
  date and time wrap.
- **Files:** `components/schedule/lesson-management-modal.tsx`
- **Effort and scope:** S, one dialog
- **Basis:** Standard: [WCAG 1.4.10 Reflow][reflow]

### 10. Printing an invoice gives a blank page

![Invoice in print view, blank](screenshots/stage-1/desktop/teacher-invoice-print.png)

- **Problem:** The dashboard layout hides all of its content when printing, so
  Print gives one blank page. The PDF button falls back to printing if it fails.
  The invoice also shows the client a note meant for the teacher: "Payment
  Methods Configured… all invoices you generate". On phones, dates in the item
  table wrap to three lines.
- **Change:** Hide only the navigation when printing. Remove the teacher's note
  from the invoice. Use stacked item rows on phones.
- **Files:** `app/(dashboard)/layout.tsx`,
  `components/layout/dashboard-sidebar.tsx`,
  `components/layout/mobile-header.tsx`,
  `components/invoices/invoice-template.tsx`
- **Effort and scope:** S. The layout is shared, so printing any page changes.
- **Basis:** Observed bug

### 11. Buttons and fields are small for phone use

![Lessons on a phone](screenshots/stage-1/phone/teacher-lessons.png)

- **Problem:** Every control measured on the schedule, students, invoices,
  lessons, library and new lesson screens is under 44px high. Buttons are
  32–40px and fields 36px. Editor toolbar buttons are 21px wide. Phones are
  likely to be used between lessons, often one-handed.
- **Change:** On phones only, make buttons, fields and selects 44px high, with
  larger tap areas for icon and toolbar buttons. Desktop stays as it is.
- **Files:** `components/ui/button.tsx`, `input.tsx`, `select.tsx`,
  `rich-text-editor.tsx`
- **Effort and scope:** M, shared. Every screen gets taller on phones, so do it
  before the single screens.
- **WCAG tasks:** Not covered by a task. 8.5 (focus ring) touches the same files.
- **Basis:** Platform guideline: [Apple, 44x44pt][apple]. The standard,
  [WCAG 2.5.8][target], needs only 24px, or enough spacing.

### 12. The students list uses tall cards with little information

![Students on a phone](screenshots/stage-1/phone/teacher-students.png)

- **Problem:** Thirteen students take 3143px on a phone. Each card shows only a
  name and instrument, with a full-width turquoise button, so 13 main actions
  compete. There is no search.
- **Change:** Use a list with name, instrument and next lesson, where the row
  opens the student and Log lesson is a quieter button. Add a name search.
- **Files:** `components/students/student-list.tsx`,
  `app/(dashboard)/students/page.tsx`
- **Effort and scope:** M, one screen
- **Basis:** Research: [NN/g, cards are less scannable than lists][cards]

### 13. The new lesson form buries the notes on phones

![New lesson on a phone](screenshots/stage-1/phone/teacher-lesson-new-filled.png)

- **Problem:** Choosing a student adds Practice Progress above the notes, which
  pushes the notes far down a 2253px page. The message "14 practice item(s) will
  be marked as completed" also counts items that were already complete.
- **Change:** Put notes straight after the student and collapse Practice
  Progress to a summary. Count only newly checked items. Keep Save visible.
- **Files:** `components/lessons/lesson-form.tsx`
- **Effort and scope:** M, one screen
- **WCAG tasks:** 5.4 touches the same form
- **Basis:** Observed bug and design judgement

### 14. Icon-only buttons have no name for screen readers

![Lesson detail on desktop](screenshots/stage-1/desktop/teacher-lesson-detail.png)

- **Problem:** Delete on lesson cards (20 on one page), open link and open
  attachment on lesson detail, and previous and next on the schedule have no
  accessible name. On lesson detail, that small icon is also the only way to
  open a link or file.
- **Change:** Name each button, and make the link or file title clickable.
- **Files:** `components/lessons/lesson-list.tsx`,
  `components/lessons/lesson-details.tsx`,
  `components/schedule/teacher-schedule-view.tsx`
- **Effort and scope:** S, several screens
- **WCAG tasks:** Not covered by a task
- **Basis:** Standard: [WCAG 4.1.2 Name, Role, Value][name]

### 15. Student page errors

![Student detail on desktop](screenshots/stage-1/desktop/teacher-student-detail.png)

- **Problem:** A December invoice is labelled November, because the month is
  read as UTC and shown in local time. The View All links send `studentId`, which
  the lessons and invoices pages ignore. Keep Lesson and Keep Slot are red, like
  the button that cancels. The student's name appears three times.
- **Change:** Fix the month and links, make the Keep buttons neutral, and use the
  student's name as the page title once.
- **Files:** `components/students/student-profile.tsx`, `lesson-list.tsx`.
  `components/scheduling/TeacherRecurringSlots.tsx` has the same month bug.
- **Effort and scope:** S, one screen
- **Basis:** Observed bugs

### 16. Lesson titles name the wrong person

![Lesson detail on a phone](screenshots/stage-1/phone/teacher-lesson-detail.png)

- **Problem:** Teachers see "Lesson with" followed by their own name. The
  student's name isn't in the title. For students, every lesson card has the same
  title, their teacher's name. Previews join list items without a space
  ("bpmConnected"). On desktop, notes run far past 80 characters per line.
- **Change:** Show teachers the student's name, title student cards by date, add
  the missing spaces, and limit the width of notes.
- **Files:** `components/lessons/lesson-details.tsx`, `lesson-list.tsx`
- **Effort and scope:** S, two components
- **Basis:** Observed bugs. The 80-character limit is from [WCAG 1.4.8][visual],
  which is AAA, so it is guidance here and not a requirement.

### 17. Page headers, spacing and status badges differ by screen

![Lessons on a phone](screenshots/stage-1/phone/student-lessons.png)

- **Problem:** Titles use at least four styles, and page padding uses four
  patterns, so the title moves when you change page and phones lose width to
  double padding. Statuses are badges in several colours and letter cases.
- **Change:** Add one page header and one status badge, and use them on the
  stage 1 screens.
- **Files:** New components in `components/ui`, the stage 1 pages, and
  `.claude/design/design-system.md`
- **Effort and scope:** M, shared pattern
- **Basis:** Design judgement

### 18. Checklists change colour by percentage

![Student checklists on a phone](screenshots/stage-1/phone/student-checklists.png)

- **Problem:** Progress is yellow, blue or turquoise depending on percentage,
  which the user has to decode. "Complete!" can appear four times on one card,
  and finished checklists sit among active ones. Some text is 3.19:1.
- **Change:** Use turquoise for all progress, say Complete once, and group
  finished checklists last.
- **Files:** `components/curriculums/curriculum-list.tsx` and the list in
  `components/student-checklists`
- **Effort and scope:** M, two components
- **Basis:** Standard: [WCAG 1.4.3 Contrast][contrast] for the text. The rest is
  design judgement.

### 19. Empty states are inconsistent, and one is untrue

![New teacher dashboard on a phone](screenshots/stage-1/phone/new-teacher-dashboard.png)

- **Problem:** A new teacher first sees a red alert saying "Students cannot book
  lessons until you complete the required steps." Students never book their own
  lessons. The four "Complete" links look like finished statuses. Other empty
  states vary in icon, heading and layout.
- **Change:** Use a neutral setup card with accurate wording and links labelled
  Set up. Fix the shared empty state and use it everywhere.
- **Files:** `components/teacher/profile-validation-alert.tsx`,
  `components/ui/empty-state.tsx`
- **Effort and scope:** S, shared component
- **Basis:** Research: [NN/g, empty states][empty]

### 20. Native alerts and off-centre select labels

![Library on a phone](screenshots/stage-1/phone/teacher-library.png)

- **Problem:** Sending an invoice and some checklist errors use the browser's
  `alert()` box. Select labels with an icon drift to the centre, as do the values
  in the invoice date fields.
- **Change:** Use the app's toast, and left-align the labels and values.
- **Files:** `components/invoices/invoice-template.tsx`,
  `components/invoices/invoice-form.tsx`,
  `components/curriculums/curriculum-list.tsx`, `curriculum-detail.tsx`,
  `components/ui/select.tsx`
- **Effort and scope:** S, shared components
- **Basis:** Design judgement

## What already works

- The library's rows, breadcrumbs and phone layout are the best list pattern in
  the app. Findings 8 and 12 should follow it.
- Lesson notes are well spaced and easy to read on phones.
- Navigation is short and clearly shows the current page.
- No stage 1 page scrolls sideways at 390px. Only the lesson dialog overflows.

## Style and token patterns

Counts cover the stage 1 folders.

| Pattern | Count | Suggested direction |
| --- | --- | --- |
| Colours outside the palette | 75 | Move statuses into one badge (finding 17) |
| `neutral-*` and `gray-*` mixed | 64 and 60 | Use semantic tokens, or `neutral-*` |
| Classes that aren't defined, so do nothing (`text-brand-*`, `text-display-*`, `font-display`, `text-body`) | 21 | Remove or replace |
| Undefined card, secondary and destructive tokens | 21 | Define or replace |
| One-off sizes such as `w-[…]` | 16 | Replace where a scale value fits |
| Inline styles | 9 | Keep only for dynamic values, such as progress width |
| `!important` | 2 | In the destructive button; fix with finding 11 |
| Hard-coded hex | 1 | Replace |

## Accepted exception

Turquoise buttons and links are an accepted contrast exception, recorded in
[the design system](../../.claude/design/design-system.md#text-contrast).

## Other accessibility tasks

These WCAG tasks also apply to stage 1 screens but aren't proposed here: 3.1–3.7
(landmarks), 4.1–4.6 (reduced motion), 6.1–6.5 and 7.1–7.5 (form errors and
required fields), and 8.1–8.6 (focus). Buttons nested inside links, as on the
teacher dashboard, aren't covered by any task.

## Sources

| Source | Kind |
| --- | --- |
| [WCAG 1.4.3 Contrast][contrast], [1.4.10 Reflow][reflow], [2.5.8 Target Size][target], [3.3.7 Redundant Entry][redundant], [4.1.2 Name, Role, Value][name] | Standard, level A or AA |
| [WCAG 1.4.8 Visual Presentation][visual] | Standard, level AAA (not a target) |
| [Apple Human Interface Guidelines, buttons][apple] | Platform guideline |
| NN/g: [cards][cards], [empty states][empty], [system status][status], [consequential options][proximity] | Published research and guidance |
| Baymard: [form fields][baymard] | Published research |
| [My Music Staff][mms], [Google Calendar][gcal], [Stripe][stripe] | Trend: what current products do |

No finding rests on a trend alone.

## How to retake the screenshots

With `DATABASE_URL` and `DATABASE_URL_UNPOOLED` set to a migrated local database:

```sh
npm run seed         # once
npm run screenshots  # resets the demo data, then takes both sizes
```

Set `SCREENSHOT_DIR` to keep a second set beside the first.

[apple]: https://developer.apple.com/design/human-interface-guidelines/buttons
[baymard]: https://baymard.com/blog/checkout-flow-average-form-fields
[cards]: https://www.nngroup.com/articles/cards-component/
[contrast]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
[empty]: https://www.nngroup.com/articles/empty-state-interface-design/
[gcal]: https://support.google.com/calendar/answer/6110849
[mms]: https://www.mymusicstaff.com/calendar-attendance/
[name]: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
[proximity]: https://www.nngroup.com/articles/proximity-consequential-options/
[redundant]: https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html
[reflow]: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
[status]: https://www.nngroup.com/articles/visibility-system-status/
[stripe]: https://docs.stripe.com/invoicing/dashboard/manage-invoices
[target]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
[visual]: https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html
