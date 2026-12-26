'use client';

// Which catalog search the card pickers run (story 64): story 11's
// debounced card-name search, or browsing one set's cards picked from a
// set dropdown. Defined here, beside the toggle that switches it, so both
// card pickers and their shared hooks import it from one shared place.
export type CardSearchMode = 'name' | 'set';

// The toggle's fixed option order and labels.
const MODE_OPTIONS: { value: CardSearchMode; label: string }[] = [
  { value: 'name', label: 'Card name' },
  { value: 'set', label: 'Set name' },
];

// Story 64's "Card name / Set name" toggle, shown next to the search box in
// both card pickers (the binder add-card picker and the What I'm Looking
// For picker). A two-option segmented control rather than a checkbox, since
// neither mode is an "on" state of the other. Built fully custom per
// styling.instructions.md's "Interactive components ... built fully custom"
// rule; `role="radiogroup"`/`role="radio"` convey the mutually exclusive
// choice to assistive technology.
export function CardSearchModeToggle({
  value,
  onChange,
}: {
  value: CardSearchMode;
  onChange: (mode: CardSearchMode) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Search by"
      className="flex shrink-0 rounded-standard bg-neutral-800 p-1"
    >
      {MODE_OPTIONS.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            // Re-clicking the active option is a no-op, so it never resets
            // the current mode's state.
            onClick={() => {
              if (!isSelected) onChange(option.value);
            }}
            className={`cursor-pointer rounded-standard px-3 py-1 whitespace-nowrap hover:brightness-110 ${
              isSelected ? 'bg-primary font-bold text-neutral-100' : 'text-neutral-500'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
