export const PREVIOUS_PAGE_STORAGE_KEY = 'llar_previous_page';

function isInternalPage(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//') && path.split(/[?#]/, 1)[0] !== '/publicar';
}

export function rememberPreviousPage(path: string): void {
  if (!isInternalPage(path)) return;
  try {
    sessionStorage.setItem(PREVIOUS_PAGE_STORAGE_KEY, path);
  } catch {
    // Navigation can still fall back to the home page if session storage is unavailable.
  }
}

export function getPreviousPage(): string {
  try {
    const path = sessionStorage.getItem(PREVIOUS_PAGE_STORAGE_KEY);
    if (path && isInternalPage(path)) return path;
  } catch {
    // Use the home page when session storage is unavailable.
  }
  return '/';
}
