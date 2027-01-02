/**
 * Loads a piece of content that ships as its own file on the web (`import()`), trying twice.
 *
 * The second try covers a dropped connection. A server that answers a missing file with the app's own page does not
 * recover this way (the bundler counts that file as loaded), only a page reload does, so the error carries a code the
 * screens turn into that advice (`aiErrorMessageKey`).
 */
export async function loadContent<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch {
    try {
      return await load();
    } catch (cause) {
      throw Object.assign(new Error('Content did not load', { cause }), { code: 'content_load_failed' });
    }
  }
}
