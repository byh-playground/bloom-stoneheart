// Optional offline authoring/browser QA only, never bundled into the game.
// Resolve the explicit local driver or normal project Playwright installation.
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const requested = process.env.PLAYWRIGHT_MODULE;
const specifier = requested && isAbsolute(requested) ? pathToFileURL(requested).href : requested || 'playwright';
let driver;
try {
    driver = await import(specifier);
} catch (error) {
    throw new Error('Browser QA requires a local Playwright install or PLAYWRIGHT_MODULE, and optional CHROMIUM.', {
        cause: error,
    });
}
if (!driver.chromium) throw new Error('Selected Playwright module has no chromium driver.');
export const chromium = driver.chromium;
export const executablePath = process.env.CHROMIUM || undefined;
