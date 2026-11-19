// services/homepage.js
/**
 * Backward compatibility wrapper around the generic multi-page service (services/pages.js)
 * Redirects homepage queries and saves to pageId = 'home'
 */
import { getPageConfig, savePageConfig } from "./pages";

export async function getHomepageConfig() {
  return getPageConfig("home");
}

export async function saveHomepageConfig(data) {
  return savePageConfig("home", data);
}

// Re-export common functions and defaults for full drop-in compatibility
export { getPageConfig, savePageConfig };
