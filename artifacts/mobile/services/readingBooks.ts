/**
 * The Grade 1 reading books: six static page-turn books in `public/reading-books/`,
 * shown inside the app by `app/books.tsx`.
 *
 * The folder is not called `books/` because `/books` is the app's own screen, and
 * Cloudflare Pages would serve a folder of that name instead of the screen.
 *
 * Their stars and stickers stay in the browser's localStorage (`iqrra-g1-*`):
 * per device, not per student, and not synced to the server.
 */
export const READING_BOOKS_PATH = '/reading-books/index.html';

/** True on one of the books, false on the library page that lists them. */
export function isInsideBook(url: string): boolean {
  return /\/reading-books\/[^/?#]+\/(index\.html)?([?#]|$)/.test(url);
}
