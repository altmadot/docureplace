import { PDF_VIEWER_PAGE_SELECTOR } from '@documenso/lib/constants/pdf-viewer';
import { DO_NOT_INVALIDATE_QUERY_ON_MUTATION } from '@documenso/lib/constants/trpc';
import { trpc } from '@documenso/trpc/react';
import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';

export type UsePageViewTrackingOptions = {
  token: string;
  envelopeItemId: string | undefined;
  scrollParentRef: RefObject<HTMLElement | null>;
  isEnabled: boolean;
};

const SAMPLE_INTERVAL_MS = 1000;
const FLUSH_INTERVAL_MS = 10_000;

// Past this long without touching the page the tab is assumed to be left open, not read.
const IDLE_AFTER_MS = 90_000;

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/**
 * Reports how long each page of the current document is actually on the signer's screen.
 *
 * Time only accrues while the tab is visible and the signer has recently interacted, so a
 * document left open in a background tab does not look like it was read for hours.
 */
export const usePageViewTracking = ({
  token,
  envelopeItemId,
  scrollParentRef,
  isEnabled,
}: UsePageViewTrackingOptions) => {
  const { mutate: recordPageViews } = trpc.envelope.tracking.recordPageViews.useMutation({
    ...DO_NOT_INVALIDATE_QUERY_ON_MUTATION,
  });

  const recordPageViewsRef = useRef(recordPageViews);
  recordPageViewsRef.current = recordPageViews;

  useEffect(() => {
    if (!isEnabled || !envelopeItemId) {
      return;
    }

    const pendingMsByPage = new Map<number, number>();
    let lastActivityAt = Date.now();

    const onActivity = () => {
      lastActivityAt = Date.now();
    };

    // Two pages are often on screen at once. Only the one taking up the most room is counted,
    // so the per-page times add up to the time actually spent and not a multiple of it.
    const getPageInView = () => {
      const $scrollParent = scrollParentRef.current;

      if (!$scrollParent) {
        return null;
      }

      const viewport = $scrollParent.getBoundingClientRect();
      const viewportTop = Math.max(viewport.top, 0);
      const viewportBottom = Math.min(viewport.bottom, window.innerHeight);

      let pageInView: number | null = null;
      let largestVisibleHeight = 0;

      for (const $page of $scrollParent.querySelectorAll<HTMLElement>(
        `${PDF_VIEWER_PAGE_SELECTOR}[data-page-number]`,
      )) {
        const pageNumber = Number($page.dataset.pageNumber);
        const rect = $page.getBoundingClientRect();

        const visibleHeight = Math.min(rect.bottom, viewportBottom) - Math.max(rect.top, viewportTop);

        if (Number.isInteger(pageNumber) && visibleHeight > largestVisibleHeight) {
          pageInView = pageNumber;
          largestVisibleHeight = visibleHeight;
        }
      }

      return pageInView;
    };

    const sample = () => {
      const isIdle = Date.now() - lastActivityAt > IDLE_AFTER_MS;

      if (document.visibilityState !== 'visible' || isIdle) {
        return;
      }

      const pageNumber = getPageInView();

      if (pageNumber !== null) {
        pendingMsByPage.set(pageNumber, (pendingMsByPage.get(pageNumber) ?? 0) + SAMPLE_INTERVAL_MS);
      }
    };

    const flush = () => {
      if (pendingMsByPage.size === 0) {
        return;
      }

      const views = [...pendingMsByPage.entries()].map(([page, msVisible]) => ({
        page,
        msVisible,
      }));

      pendingMsByPage.clear();

      recordPageViewsRef.current({
        token,
        envelopeItemId,
        views,
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    };

    const sampleTimer = window.setInterval(sample, SAMPLE_INTERVAL_MS);
    const flushTimer = window.setInterval(flush, FLUSH_INTERVAL_MS);

    // The first report goes out early so "is reading it now" reaches the sender within seconds.
    const firstFlushTimer = window.setTimeout(flush, 3000);

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, onActivity, { passive: true, capture: true });
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flush);

    return () => {
      window.clearInterval(sampleTimer);
      window.clearInterval(flushTimer);
      window.clearTimeout(firstFlushTimer);

      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, onActivity, { capture: true });
      }

      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flush);

      flush();
    };
  }, [token, envelopeItemId, isEnabled, scrollParentRef]);
};
