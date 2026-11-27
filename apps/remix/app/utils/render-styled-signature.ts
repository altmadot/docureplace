export type SignatureStyle = {
  id: string;
  fontFamily: string;
};

/**
 * Script faces a recipient can pick from when adopting a typed-style signature. Each needs a
 * matching `@font-face` in `app.css`.
 */
export const SIGNATURE_STYLES: SignatureStyle[] = [
  {
    id: 'dancing-script',
    fontFamily: 'Dancing Script',
  },
  {
    id: 'great-vibes',
    fontFamily: 'Great Vibes',
  },
  {
    id: 'sacramento',
    fontFamily: 'Sacramento',
  },
  {
    id: 'homemade-apple',
    fontFamily: 'Homemade Apple',
  },
];

const FONT_SIZE_PX = 96;
const PADDING_PX = 32;

/**
 * Draws a name in a signature font and returns it as a PNG data URL, so it can be stored and
 * stamped onto the PDF exactly like a drawn signature, with no font needed on the server.
 */
export const renderStyledSignature = async (text: string, fontFamily: string): Promise<string | null> => {
  const trimmedText = text.trim();

  if (!trimmedText) {
    return null;
  }

  const font = `${FONT_SIZE_PX}px "${fontFamily}"`;

  // Without this the canvas silently falls back to a default font if the face has not been used on the page yet.
  await document.fonts.load(font, trimmedText);

  const canvas = document.createElement('canvas');
  const measureContext = canvas.getContext('2d');

  if (!measureContext) {
    return null;
  }

  measureContext.font = font;

  const metrics = measureContext.measureText(trimmedText);

  // Script faces swing well outside their advance width, so size the canvas from the real ink bounds.
  const inkLeft = Math.ceil(Math.abs(metrics.actualBoundingBoxLeft));
  const inkRight = Math.ceil(Math.abs(metrics.actualBoundingBoxRight));
  const inkAscent = Math.ceil(metrics.actualBoundingBoxAscent);
  const inkDescent = Math.ceil(metrics.actualBoundingBoxDescent);

  canvas.width = inkLeft + inkRight + PADDING_PX * 2;
  canvas.height = inkAscent + inkDescent + PADDING_PX * 2;

  const context = canvas.getContext('2d');

  if (!context) {
    return null;
  }

  // Resizing a canvas resets its drawing state.
  context.font = font;
  context.fillStyle = '#000000';
  context.textBaseline = 'alphabetic';
  context.fillText(trimmedText, PADDING_PX + inkLeft, PADDING_PX + inkAscent);

  return canvas.toDataURL('image/png');
};
