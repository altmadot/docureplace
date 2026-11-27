export type AutomatedTrafficKind = 'email-open' | 'email-click' | 'page-open';

export type ClassifyAutomatedTrafficOptions = {
  kind: AutomatedTrafficKind;
  userAgent?: string | null;
  ipAddress?: string | null;
  /**
   * Seconds between the email leaving and this event. Null when unknown.
   */
  secondsSinceSent?: number | null;
};

export type AutomatedTrafficClassification = {
  likelyAutomated: boolean;
  reason?: string;
};

// Mail gateways and chat apps fetch links and images to scan or preview them. None of these are a person reading.
const SCANNER_USER_AGENT_PATTERN =
  /bot\b|crawler|spider|curl\/|wget\/|python-requests|python-urllib|go-http-client|okhttp|java\/|headlesschrome|phantomjs|barracuda|proofpoint|mimecast|symantec|forcepoint|trend ?micro|fireeye|sophos|zscaler|urldefense|safelinks|microsoft office|ms-office|bingpreview|slackbot|facebookexternalhit|whatsapp|telegrambot|discordbot|linkedinbot|twitterbot|googlesafebrowsing|google-safety/i;

// A human needs longer than this to receive, notice and act on an email.
const MINIMUM_HUMAN_REACTION_SECONDS = 5;

const isAppleOwnedAddress = (ipAddress: string) => ipAddress.startsWith('17.');

/**
 * Decides whether an open or click probably came from software and not the recipient.
 *
 * The result is a hint for the sender. It never blocks anything and is never used as legal evidence.
 */
export const classifyAutomatedTraffic = ({
  kind,
  userAgent,
  ipAddress,
  secondsSinceSent,
}: ClassifyAutomatedTrafficOptions): AutomatedTrafficClassification => {
  const normalizedUserAgent = userAgent?.trim() ?? '';

  if (normalizedUserAgent && SCANNER_USER_AGENT_PATTERN.test(normalizedUserAgent)) {
    return {
      likelyAutomated: true,
      reason: 'Security scanner or link preview',
    };
  }

  if (kind === 'email-open') {
    // Apple Mail Privacy Protection downloads every image ahead of time through Apple's own
    // servers, announcing itself with a bare "Mozilla/5.0".
    const isApplePreload =
      normalizedUserAgent === 'Mozilla/5.0' || (ipAddress ? isAppleOwnedAddress(ipAddress) : false);

    if (isApplePreload) {
      return {
        likelyAutomated: true,
        reason: 'Apple Mail loads images automatically, whether or not the email is read',
      };
    }
  }

  if (
    kind !== 'page-open' &&
    secondsSinceSent !== null &&
    secondsSinceSent !== undefined &&
    secondsSinceSent >= 0 &&
    secondsSinceSent < MINIMUM_HUMAN_REACTION_SECONDS
  ) {
    return {
      likelyAutomated: true,
      reason: 'Happened within seconds of the email being sent',
    };
  }

  return {
    likelyAutomated: false,
  };
};
