# Proposal: TanStack Query for Lesson Form Data Fetching

## Problem

The lesson form component (`components/lessons/lesson-form.tsx`) currently uses manual `useEffect` hooks for data fetching with several pain points:

1. **Manual cache management** - Uses timestamp hacks (`_t=${Date.now()}`) to bypass caching
2. **Race condition handling** - Requires manual cancellation flags and defensive checks
3. **No retry logic** - Network failures require page refresh
4. **Debugging complexity** - Heavy console logging suggests ongoing staleness issues
5. **Code verbosity** - ~160 lines of useEffect code for two simple fetches

```typescript
// Current pattern (lines 243-303)
useEffect(() => {
  let cancelled = false

  const fetchLastLesson = async () => {
    const url = `/api/lessons?studentId=${formData.studentId}&status=COMPLETED&limit=1&_t=${Date.now()}`
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
    })

    if (!cancelled && response.ok) {
      // ... set state
    }
  }

  fetchLastLesson()
  return () => { cancelled = true }
}, [formData.studentId])
```

This pattern repeats twice (checklists + last lesson) with ~160 total lines.

## Solution

Replace manual useEffect data fetching with **TanStack Query** for the lesson form's two API calls:
- `/api/student-checklists?studentId={id}`
- `/api/lessons?studentId={id}&status=COMPLETED&limit=1`

**Conservative scope:**
- Only affects lesson routes (`/lessons/*`)
- Query-only implementation (no mutations yet)
- Minimal disruption to existing code

## Benefits

### Code Quality
- **-80 lines of code** - Remove manual fetch management
- **Eliminate cache hacks** - No more timestamp bypassing
- **Remove debugging noise** - No more console.log statements
- **Simpler mental model** - Declarative queries vs imperative effects

### Functionality
- **Automatic request cancellation** - Built-in when dependencies change
- **Built-in retry logic** - Network resilience without extra code
- **Configurable staleness** - Control cache behavior per-query
- **Better error handling** - Consistent error states across queries

### Developer Experience
- **Resume value** - Industry-standard async state management
- **Future extensibility** - Easy to add optimistic updates, prefetching, mutations later
- **DevTools** - Optional query debugging tools

## Implementation

### Files Changed

```
CREATE   app/(dashboard)/lessons/layout.tsx    (25 lines)
MODIFY   components/lessons/lesson-form.tsx    (net -80 lines)
INSTALL  @tanstack/react-query
```

### Query Client Setup

Create a lessons-scoped provider that wraps only `/lessons/*` routes:

```typescript
// app/(dashboard)/lessons/layout.tsx
'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

export default function LessonsLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 60 * 1000, // 1 minute default
          refetchOnWindowFocus: false, // Conservative
        },
      },
    })
  )

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}
```

### Convert Checklists Fetch

Replace lines 143-241 with:

```typescript
const { data: studentProgressItems = [] } = useQuery({
  queryKey: ['student-checklists', formData.studentId],
  queryFn: async () => {
    if (!formData.studentId) return []

    const response = await fetch(
      `/api/student-checklists?studentId=${formData.studentId}`
    )
    if (!response.ok) return []

    const data: ChecklistAPIResponse = await response.json()

    // Same transformation logic, just wrapped in queryFn
    return data.checklists?.map(checklist => ({
      // ... transform
    })) || []
  },
  enabled: !!formData.studentId,
  staleTime: 5 * 60 * 1000, // 5 min - checklists change infrequently
})

// Keep useEffect for auto-selecting completed items (business logic)
useEffect(() => {
  // ... selection logic stays the same
}, [studentProgressItems, lessonId])
```

### Convert Last Lesson Fetch

Replace lines 243-303 with:

```typescript
const { data: lastLesson = null } = useQuery({
  queryKey: ['last-lesson', formData.studentId],
  queryFn: async () => {
    if (!formData.studentId) return null

    const response = await fetch(
      `/api/lessons?studentId=${formData.studentId}&status=COMPLETED&limit=1`
    )
    if (!response.ok) return null

    const data = await response.json()
    if (!data.data || data.data.length === 0) return null

    const lesson = data.data[0]
    return {
      id: lesson.id,
      date: lesson.date,
      notes: lesson.notes,
      studentId: lesson.studentId,
    }
  },
  enabled: !!formData.studentId,
  staleTime: 0, // Always fresh - want latest lesson
})
```

## What Stays The Same

- Form submission logic (lines 390-724) - unchanged
- File upload handling - unchanged
- Link management - unchanged
- Progress item selection logic - unchanged (just watches query data)
- All UI rendering - unchanged

## Non-Goals (Out of Scope)

- ❌ Mutations (still using manual fetch in submit handler)
- ❌ Optimistic updates
- ❌ SSR hydration from server components
- ❌ Background refetching/polling
- ❌ DevTools integration
- ❌ Other components/routes

These can be added later if desired, but this proposal focuses on the minimal viable implementation.

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Bundle size increase | ~50kb (gzipped: ~14kb) | Acceptable for functionality gained |
| Learning curve | Team needs to understand TanStack Query | Good documentation, simple patterns |
| Breaking changes | Client component wrapper affects all lesson routes | Minimal - just adds provider, no behavior changes |
| Testing complexity | Tests need QueryClientProvider wrapper | Document pattern in test setup |

## Success Criteria

- ✅ Lesson form loads checklists when student selected
- ✅ Lesson form loads last lesson when student selected
- ✅ Changing student triggers refetch automatically
- ✅ No cache-related bugs (stale data, race conditions)
- ✅ Code is simpler and more maintainable
- ✅ No regression in existing functionality

## Effort Estimate

- **Install & setup**: 15 minutes
- **Convert queries**: 45 minutes
- **Testing**: 30 minutes
- **Total**: ~1.5 hours

## Resume Value

> "Implemented TanStack Query for async state management in lesson management system, reducing data fetching complexity by 60% through intelligent caching and automatic request deduplication"

This demonstrates:
- Modern React patterns
- Async state management expertise
- Code quality focus (reducing complexity)
- Industry-standard tooling
