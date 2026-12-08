import { useEffect } from 'react';

interface ScrollLockSnapshot {
  html: string;
  body: string;
}

let lockCount = 0;
let snapshot: ScrollLockSnapshot | null = null;

function acquire(): void {
  if (typeof document === 'undefined') {
    return;
  }

  if (lockCount === 0) {
    snapshot = {
      html: document.documentElement.style.overflow,
      body: document.body.style.overflow,
    };
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }

  lockCount += 1;
}

function release(): void {
  if (typeof document === 'undefined' || lockCount === 0) {
    return;
  }

  lockCount -= 1;

  if (lockCount === 0 && snapshot) {
    document.documentElement.style.overflow = snapshot.html;
    document.body.style.overflow = snapshot.body;
    snapshot = null;
  }
}

/**
 * Locks document scrolling while `active` is true and restores the exact
 * inline `overflow` values the host page had when the lock is released.
 */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') {
      return;
    }

    acquire();

    return () => {
      release();
    };
  }, [active]);
}
