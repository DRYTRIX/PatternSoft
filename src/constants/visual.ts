/**
 * Constants for the visual pattern editor and canvas.
 * Centralizes hit-test radii, padding, and segment/curve sampling for consistency.
 */

/** Point handle radius in screen pixels (multiply by the canvas's mm-per-pixel). */
export const HANDLE_R = 6

/** Curve handle (in/out) radius and hit-test in screen pixels. */
export const HANDLE_HIT_R = 8

/** Screen pixels within which a point snaps to another point when snap-to-points is on. */
export const SNAP_POINT_R = 12

/** Padding (mm) around the pattern bounds for the canvas viewBox. */
export const SVG_PADDING = 60

/** Segment hit-test tolerance in screen pixels. */
export const SEGMENT_HIT_TOLERANCE_PX = 10

/** Number of steps used to sample a cubic Bezier for segment hit-test. */
export const CURVE_HIT_TEST_STEPS = 24

/** Notch hit-test tolerance in screen pixels. */
export const NOTCH_HIT_TOLERANCE = 10

/** Canvas zoom limits and sensitivity (used by PatternCanvas). */
export const CANVAS_MIN_ZOOM = 0.1
export const CANVAS_MAX_ZOOM = 5
export const CANVAS_ZOOM_SENSITIVITY = 0.001
