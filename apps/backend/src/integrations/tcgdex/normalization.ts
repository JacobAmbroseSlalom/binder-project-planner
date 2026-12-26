import type { TcgDexCatalogCard } from './types.js';

// TCGdex's card-search endpoint and a set detail's `cards` array both only
// ever return this "brief" shape (id, localId, name, image) - never the
// card's `set`, unlike the single-card detail endpoint. Fetching each
// result's full detail just to read its set name would mean one extra
// provider request per result, so the set id is instead derived from `id`
// itself (see `deriveProviderSetId`) and resolved to a name separately.
export interface RawTcgDexCard {
  id?: unknown;
  localId?: unknown;
  name?: unknown;
  image?: unknown;
}

// A TCGdex card id is always `${setId}-${localId}` (e.g. `hgss3-10`, set
// `hgss3`, local number `10`); this recovers the set id half without an
// extra per-card request. Falls back to the substring before the last `-`
// if the id doesn't end with the expected `-localId` suffix, and to an
// empty string if there's no separator at all.
function deriveProviderSetId(id: string, localId: string): string {
  const suffix = `-${localId}`;
  if (id.endsWith(suffix)) {
    return id.slice(0, id.length - suffix.length);
  }

  const separatorIndex = id.lastIndexOf('-');
  return separatorIndex === -1 ? '' : id.slice(0, separatorIndex);
}

// Maps one raw TCGdex API card into the app's normalized contract, or
// `null` for an entry missing a required field (including cards TCGdex has
// no image for, which can't be created). TCGdex's `image` field is a base
// path without a resolution/extension suffix; the high-quality PNG
// rendition is requested by appending `/high.png`, per TCGdex's documented
// image-URL convention.
export function normalizeCard(
  raw: RawTcgDexCard,
  setNamesById: Map<string, string>,
): TcgDexCatalogCard | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.image !== 'string') {
    return null;
  }

  const localNumber = typeof raw.localId === 'string' ? raw.localId : null;
  const providerSetId = localNumber !== null ? deriveProviderSetId(raw.id, localNumber) : '';

  return {
    name: raw.name,
    setName: setNamesById.get(providerSetId) ?? null,
    localNumber,
    providerCardId: raw.id,
    providerSetId,
    imageUrl: `${raw.image}/high.png`,
  };
}
