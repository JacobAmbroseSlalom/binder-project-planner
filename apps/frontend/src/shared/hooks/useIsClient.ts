'use client';

import { useSyncExternalStore } from 'react';

// No-op subscribe: "running on the client" never changes once true, so
// there's nothing for React to listen to - the hook only needs the
// differing server vs. client snapshots below.
function subscribe() {
  return () => {};
}

function getSnapshot(): boolean {
  return true;
}

// Used for the server render and for the client's hydration render, so the
// first client render matches the server HTML exactly.
function getServerSnapshot(): boolean {
  return false;
}

// Hydration-safe "are we rendering on the client?" flag (story 55). Reports
// `false` during SSR and hydration, then React immediately re-renders with
// `true` - letting callers render browser-only output (e.g. a portal into
// `document.body`) without a hydration mismatch. Unlike a `useState` +
// `useEffect` "has mounted" flag, a component mounted after hydration
// (client navigation, newly mounted/virtualized rows) reads `true` on its
// very first render, avoiding an extra render per instance.
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
