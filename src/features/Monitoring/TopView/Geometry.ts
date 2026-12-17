import { Pose } from "~/proto/mmc/layout_pb";
import { TRACK_WIDTH_RATIO, TRACK_FONT_SIZE } from "./Constants";

/** Direction the line extends to, from its start. */
export const direction = (pose: Pose) => {
  const radian = (pose.rotation * Math.PI) / 180;
  return { x: Math.cos(radian), y: Math.sin(radian) };
};

export const poseTransform = (pose: Pose) =>
  `translate(${pose.x} ${pose.y}) rotate(${pose.rotation})`;

export const trackWidth = (carrierLength: number) =>
  carrierLength * TRACK_WIDTH_RATIO;

// Hide the text when the drawing is too small to read it.
export const showText = (axisLength: number, width: number, scale?: number) =>
  axisLength >= px(TRACK_FONT_SIZE * 1.6, scale) &&
  width >= px(TRACK_FONT_SIZE * 2.4, scale);

/** Convert screen pixels to millimeters. */
export const px = (pixels: number, scale?: number) => pixels / (scale ?? 1);
