// The server provides no dimension perpendicular to the carrier movement. These
// ratios to the carrier length only affect how the drawing looks.
export const TRACK_WIDTH_RATIO = 0.6;
export const CARRIER_WIDTH_RATIO = 0.7;
/** Carrier length in mm for a line missing from the track config. */
export const DEFAULT_CARRIER_LENGTH = 100;

// Sizes in screen pixels, kept constant regardless of the drawing scale.
export const VIEW_PADDING = 48;
export const FONT_SIZE = 12;
export const TRACK_FONT_SIZE = 10;
export const LABEL_GAP = 10;

/** Hide the carrier status when the carrier is shorter than this on screen. */
export const MIN_STATUS_LENGTH = 50;
