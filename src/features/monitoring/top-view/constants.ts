// The server provides no dimension perpendicular to the carrier movement. These
// ratios to the carrier length only affect how the drawing looks.
export const TRACK_WIDTH_RATIO = 0.6;
export const CARRIER_WIDTH_RATIO = 0.7;

// The server provides no hall sensor position either. The width and the gap to
// the axis end are ratios to the axis length, the height to the track width.
export const HALL_SENSOR_WIDTH_RATIO = 0.08;
export const HALL_SENSOR_GAP_RATIO = 0.04;
export const HALL_SENSOR_HEIGHT_RATIO = 0.25;
/** Fades the sensors without a signal, so that the active ones stand out. */
export const HALL_SENSOR_OFF_OPACITY = 0.3;

/** Carrier length in mm for a line missing from the track config. */
export const DEFAULT_CARRIER_LENGTH = 100;

// Sizes in screen pixels, kept constant regardless of the drawing scale.
export const VIEW_PADDING = 48;
export const FONT_SIZE = 12;
export const TRACK_FONT_SIZE = 10;
export const LABEL_GAP = 10;

/** Hide the carrier status when the carrier is shorter than this on screen. */
export const MIN_STATUS_LENGTH = 50;

/**
 * Hide the hall sensors when they are narrower than this on screen. Below it,
 * the carrier ID covers the sensors under the carrier.
 */
export const MIN_HALL_SENSOR_WIDTH = 3;

/** Closest zoom, in screen pixels per millimeter. */
export const MAX_SCALE = 5;
/** Zoom per pixel of wheel movement. A mouse wheel step is about 100 pixels. */
export const WHEEL_ZOOM_SPEED = 0.002;
