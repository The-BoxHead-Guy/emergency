/**
 * Copies text with the async Clipboard API.
 * Returns `false` when the API is unavailable or the write is rejected.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.clipboard?.writeText !== 'function'
  ) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return false;
  }
}
