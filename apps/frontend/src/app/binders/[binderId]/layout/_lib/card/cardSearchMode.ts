import { CARD_SEARCH_MODE_DEFAULT } from '@binder-project-planner/shared';

import type { CardSearchMode } from '@/shared/forms';

// Re-exported so the card pickers' hooks and route state can keep importing
// the mode type alongside its default from this one module; the type
// itself is defined beside the shared `CardSearchModeToggle`.
export type { CardSearchMode };

// The shared `CARD_SEARCH_MODE_DEFAULT`, narrowed to `CardSearchMode` so
// `useState` initializers type-check without a cast at every call site.
export const DEFAULT_CARD_SEARCH_MODE: CardSearchMode = CARD_SEARCH_MODE_DEFAULT;
