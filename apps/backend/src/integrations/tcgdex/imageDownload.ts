import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { TcgDexProviderError } from './errors.js';
import { fetchWithRetry } from './httpClient.js';

// Only image bytes fetched from these hosts are ever downloaded and
// installed locally (planning.md: "accepts image downloads only from
// approved TCGdex image origins"). TCGdex serves card artwork from its
// dedicated assets CDN, distinct from the `api.tcgdex.net` REST API host
// used for search.
const APPROVED_IMAGE_ORIGINS = new Set(['assets.tcgdex.net', 'api.tcgdex.net']);

// The origin an image was actually downloaded from, recorded with the
// image asset.
export interface DownloadedImage {
  sourceOrigin: string;
}

// Downloads a card's image from TCGdex directly to `destinationPath`,
// enforcing the approved-origin allowlist before making any request.
// Streams the response body straight to disk rather than buffering the
// complete image in memory, since TCGdex image downloads have no
// application-level byte-size limit (planning.md). The caller is
// responsible for detecting the image format from the written file and
// removing it if validation or persistence subsequently fails.
export async function downloadCardImage(
  imageUrl: string,
  destinationPath: string,
  signal?: AbortSignal,
): Promise<DownloadedImage> {
  let origin: URL;
  try {
    origin = new URL(imageUrl);
  } catch {
    throw new TcgDexProviderError('TCGdex returned an invalid image URL.');
  }

  if (!APPROVED_IMAGE_ORIGINS.has(origin.hostname)) {
    throw new TcgDexProviderError(
      `Image origin "${origin.hostname}" is not an approved TCGdex host.`,
    );
  }

  const response = await fetchWithRetry(imageUrl, signal);
  if (!response.body) {
    throw new TcgDexProviderError('TCGdex returned an empty image response.');
  }

  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(destinationPath));

  return { sourceOrigin: origin.hostname };
}
