import { Pose, Response_Layout_Line } from "~/proto/mmc/layout_pb";
import { TRACK_WIDTH_RATIO, TRACK_FONT_SIZE, VIEW_PADDING } from "./Constants";

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
export type Size = { width: number; height: number };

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

/**
 * Offset that puts the center of an undetected shuttle line on its parent
 * line, at the point closest to the pose from the server. That pose may be
 * off the parent line, as it is only configured until the shuttle carrier is
 * detected. Once detected, the server derives it from the shuttle carrier.
 */
export const shuttleOffset = (
  line: Response_Layout_Line,
  layout: Response_Layout_Line[],
) => {
  const { shuttle, pose } = line;
  const parent = layout.find(({ id }) => id === shuttle?.staticLine);
  if (!shuttle || shuttle.detected || !pose || !parent?.pose) {
    return { x: 0, y: 0 };
  }
  const lineDir = direction(pose);
  const centerX = pose.x + (lineDir.x * line.length) / 2;
  const centerY = pose.y + (lineDir.y * line.length) / 2;

  const parentDir = direction(parent.pose);
  const distance =
    (centerX - parent.pose.x) * parentDir.x +
    (centerY - parent.pose.y) * parentDir.y;
  const position = Math.min(Math.max(distance, 0), parent.length);
  return {
    x: parent.pose.x + parentDir.x * position - centerX,
    y: parent.pose.y + parentDir.y * position - centerY,
  };
};

/**
 * Grows `prev` to cover every line in the layout, with room for half a carrier
 * beyond each end. Returns `prev` itself when it already covers them all.
 */
export const bounds = (
  prev: Bounds | null,
  layout: Response_Layout_Line[],
  carrierLength: (lineId: number) => number,
): Bounds | null => {
  let next = prev;
  for (const line of layout) {
    if (!line.pose) continue;
    const offset = shuttleOffset(line, layout);
    const x = line.pose.x + offset.x;
    const y = line.pose.y + offset.y;
    const { x: dirX, y: dirY } = direction(line.pose);
    const endX = x + dirX * line.length;
    const endY = y + dirY * line.length;
    const margin = carrierLength(line.id) / 2;

    const minX = Math.min(x, endX) - margin;
    const minY = Math.min(y, endY) - margin;
    const maxX = Math.max(x, endX) + margin;
    const maxY = Math.max(y, endY) + margin;
    if (
      next &&
      next.minX <= minX &&
      next.minY <= minY &&
      next.maxX >= maxX &&
      next.maxY >= maxY
    ) {
      continue;
    }
    next = {
      minX: Math.min(minX, next?.minX ?? minX),
      minY: Math.min(minY, next?.minY ?? minY),
      maxX: Math.max(maxX, next?.maxX ?? maxX),
      maxY: Math.max(maxY, next?.maxY ?? maxY),
    };
  }
  return next;
};

/**
 * Scale (screen pixels per millimeter) and SVG viewBox that fit `box` centered
 * in a container of `size`, keeping `VIEW_PADDING` pixels around it.
 */
export const fitViewBox = (box: Bounds, size: Size) => {
  const { width, height } = size;
  const scale = Math.min(
    Math.max(width - VIEW_PADDING * 2, 1) / (box.maxX - box.minX),
    Math.max(height - VIEW_PADDING * 2, 1) / (box.maxY - box.minY),
  );
  const viewWidth = width / scale;
  const viewHeight = height / scale;
  const x = (box.minX + box.maxX - viewWidth) / 2;
  const y = (box.minY + box.maxY - viewHeight) / 2;
  return { scale, viewBox: `${x} ${y} ${viewWidth} ${viewHeight}` };
};
