import { describe, expect, it } from 'vitest';

import { classifyAutomatedTraffic } from './classify-automated-traffic';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

describe('classifyAutomatedTraffic', () => {
  it('treats a normal browser click minutes after sending as a person', () => {
    const result = classifyAutomatedTraffic({
      kind: 'email-click',
      userAgent: IPHONE_SAFARI,
      ipAddress: '76.33.10.2',
      secondsSinceSent: 240,
    });

    expect(result.likelyAutomated).toBe(false);
  });

  it('flags the Apple Mail privacy preload as automatic for opens only', () => {
    const open = classifyAutomatedTraffic({
      kind: 'email-open',
      userAgent: 'Mozilla/5.0',
      ipAddress: '17.58.101.3',
      secondsSinceSent: 600,
    });

    const click = classifyAutomatedTraffic({
      kind: 'email-click',
      userAgent: IPHONE_SAFARI,
      ipAddress: '17.58.101.3',
      secondsSinceSent: 600,
    });

    expect(open.likelyAutomated).toBe(true);
    expect(click.likelyAutomated).toBe(false);
  });

  it('flags a gateway scanner even when it arrives late', () => {
    const result = classifyAutomatedTraffic({
      kind: 'email-click',
      userAgent: 'Mozilla/5.0 (compatible; Barracuda Sentinel)',
      secondsSinceSent: 3600,
    });

    expect(result.likelyAutomated).toBe(true);
  });

  it('flags a click that lands a second after sending', () => {
    const result = classifyAutomatedTraffic({
      kind: 'email-click',
      userAgent: IPHONE_SAFARI,
      secondsSinceSent: 1,
    });

    expect(result.likelyAutomated).toBe(true);
  });

  it('does not use timing against a signing page visit from a direct link', () => {
    const result = classifyAutomatedTraffic({
      kind: 'page-open',
      userAgent: IPHONE_SAFARI,
      secondsSinceSent: 1,
    });

    expect(result.likelyAutomated).toBe(false);
  });
});
