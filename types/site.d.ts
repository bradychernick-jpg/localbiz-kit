import type { Business } from './index.js';

/** Render the one-page site. Returns relative path -> file contents. Writes nothing. */
export declare function renderSite(business: Business, options?: { year?: number }): Promise<Record<string, string>>;
/** Render the site and write it into `outDir`. Returns the paths written. */
export declare function buildSite(business: Business, outDir: string, options?: { year?: number }): Promise<string[]>;
/** "#ffffff" or "#111111", whichever contrasts more with the background color. */
export declare function readableTextColor(background: string): string;
