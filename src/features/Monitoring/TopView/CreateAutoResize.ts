import { createSignal, onMount, onCleanup, createMemo } from "solid-js";
import { Response_Layout_Line } from "~/proto/mmc/layout_pb";
import { direction } from "./Geometry";
import { VIEW_PADDING } from "./Constants";

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export function createAutoResize(
  container: () => HTMLDivElement,
  layout: Response_Layout_Line[],
  carrierLength: (lineId: number) => number,
) {
  const [size, setSize] = createSignal({ width: 0, height: 0 });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(container());
    onCleanup(() => observer.disconnect());
  });

  /**
   * Offset that puts the center of an undetected shuttle line on its parent
   * line, at the point closest to the pose from the server. That pose may be
   * off the parent line, as it is only configured until the shuttle carrier is
   * detected. Once detected, the server derives it from the shuttle carrier.
   */
  const shuttleOffset = (line: Response_Layout_Line) => {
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

  // Only grows, otherwise the whole drawing would move along with a shuttle.
  const bounds = createMemo<Bounds | null>((prev) => {
    let next = prev;
    for (const line of layout) {
      if (!line.pose) continue;
      const offset = shuttleOffset(line);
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
  }, null);

  const view = createMemo(() => {
    const box = bounds();
    const { width, height } = size();
    if (!box || width === 0 || height === 0) return null;

    // Screen pixels per millimeter
    const scale = Math.min(
      Math.max(width - VIEW_PADDING * 2, 1) / (box.maxX - box.minX),
      Math.max(height - VIEW_PADDING * 2, 1) / (box.maxY - box.minY),
    );
    const viewWidth = width / scale;
    const viewHeight = height / scale;
    const x = (box.minX + box.maxX - viewWidth) / 2;
    const y = (box.minY + box.maxY - viewHeight) / 2;
    return { scale, viewBox: `${x} ${y} ${viewWidth} ${viewHeight}` };
  });

  return {
    view,
    shuttleOffset,
  };
}
