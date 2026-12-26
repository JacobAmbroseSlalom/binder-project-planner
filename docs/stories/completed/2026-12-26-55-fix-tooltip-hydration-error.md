# 55. Fix the Tooltip hydration error

**Status:** Done (2026-12-26 15:40 EST)

Source: [docs/todo-after.md](../../todo-after.md) — "Get App Functioning" ("There's
currently an error in the bottom-left corner").

#### Acceptance criteria

- The Next.js development error indicator in the bottom-left corner no longer reports
  this error:

  > Hydration failed because the server rendered HTML didn't match the client. As a
  > result this tree will be regenerated on the client.
  >
  > `src/shared/feedback/Tooltip.tsx (143:11) @ Tooltip`

- No page that renders a `Tooltip` causes a hydration mismatch.
- Tooltips work as they do today: they appear immediately on hover or focus, fade in
  over 75ms, stay on screen near viewport edges, are rendered through a portal so
  scrollable ancestors don't clip them, and are `aria-hidden`.
- The underlying mismatch is fixed. Suppressing the warning (for example with
  `suppressHydrationWarning`) does not count as a fix.

#### Technical requirements

- **Root cause:** `Tooltip` (`apps/frontend/src/shared/feedback/Tooltip.tsx`) decides
  whether to render its portal with `typeof document !== 'undefined' &&
createPortal(...)`. On the server `document` is undefined, so nothing is rendered.
  During the client's first (hydration) render `document` exists, so the portaled
  bubble is rendered. The two outputs differ, so every SSR-rendered `Tooltip` causes a
  mismatch.
- The mismatch happens in both `pnpm dev` and production builds, including the
  packaged desktop app (story 47). React recovers by re-rendering the tree on the
  client either way. Only the development build shows the bottom-left indicator.
- **Fix:** gate the portal on a hydration-safe "is client" flag read with React's
  `useSyncExternalStore`, using a no-op `subscribe`, `getSnapshot` returning `true`,
  and `getServerSnapshot` returning `false`. Render the portal only when the flag is
  `true`, replacing the current `typeof document !== 'undefined'` check.
  - During hydration React uses the server snapshot (`false`), so the first client
    render matches the server HTML. React then re-renders with `true` and adds the
    portal.
  - A `Tooltip` mounted after hydration (client navigation, newly mounted or
    virtualized rows) reads `true` on its first render. This avoids the extra render
    per instance that a `useState` + `useEffect` "has mounted" flag would cost.
  - DOM footprint is unchanged: still one hidden, portaled bubble per `Tooltip`
    instance, as today. Rendering the bubble only while visible (to shrink the DOM)
    was considered and rejected for this story, because it would require extra work
    to keep the 75ms fade-in.
  - Disabling SSR for `Tooltip` via `next/dynamic` was also rejected, because it
    would delay or shift the wrapped trigger buttons and require changing every
    import site.
  - The helper may live inside `Tooltip.tsx` or as a small shared hook, whichever
    keeps the file under the project's file-size convention.
- Add a Jest regression test that server-renders `Tooltip`, hydrates it, and asserts
  that React logs no hydration error.
