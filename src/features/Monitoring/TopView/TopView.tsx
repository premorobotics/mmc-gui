import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { For, Show } from "solid-js/web";
import { Text } from "~/components/ui/text.tsx";
import { Line, LineConfig } from "~/pages/Monitoring";
import { Response_Layout_Line } from "~/proto/mmc/layout_pb.ts";
import { VIEW_PADDING, DEFAULT_CARRIER_LENGTH } from "./Constants";
import { direction, trackWidth } from "./Geometry";
import { LineLabel } from "./LineLabel";
import { Carrier } from "./Carrier";
import { TrackErrors } from "./TrackErrors";
import { Track } from "./Track";

export type TopViewProps = {
  layout: Response_Layout_Line[];
  lines: LineConfig[];
  systems: Line[];
};

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

/**
 * Draws the lines and carriers as seen from above. The pose from the server and
 * SVG share the same frame: y points down and rotation is clockwise, so that
 * poses in millimeters are used as SVG coordinates without conversion.
 */
export function TopView(props: TopViewProps) {
  let container!: HTMLDivElement;
  const [size, setSize] = createSignal({ width: 0, height: 0 });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(container);
    onCleanup(() => observer.disconnect());
  });

  const lineConfig = (lineId: number) =>
    props.lines.find((line) => line.id === lineId);
  const lineName = (lineId: number) =>
    lineConfig(lineId)?.name || `Line ${lineId}`;
  const lineState = (lineId: number) =>
    props.systems.find((system) => system.id === lineId);

  /** Drivers with their first axis index, in order from the line's start. */
  const lineDrivers = (lineId: number) => {
    let firstAxis = 0;
    return (lineConfig(lineId)?.drivers ?? []).map((driver) => {
      const start = firstAxis;
      firstAxis += driver.axes;
      return { id: driver.id, axes: driver.axes, start };
    });
  };

  // A line carried by a shuttle is on top of the line the shuttle travels on.
  const drawOrder = createMemo(() => [
    ...props.layout.filter((line) => !line.shuttle),
    ...props.layout.filter((line) => line.shuttle),
  ]);

  /**
   * Offset that puts the center of an undetected shuttle line on its parent
   * line, at the point closest to the pose from the server. That pose may be
   * off the parent line, as it is only configured until the shuttle carrier is
   * detected. Once detected, the server derives it from the shuttle carrier.
   */
  const shuttleOffset = (line: Response_Layout_Line) => {
    const { shuttle, pose } = line;
    const parent = props.layout.find(({ id }) => id === shuttle?.staticLine);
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
  const shuttleTransform = (line: Response_Layout_Line) => {
    const { x, y } = shuttleOffset(line);
    return `translate(${x} ${y})`;
  };

  const carrierLength = (lineId: number) =>
    lineConfig(lineId)?.carrierLength || DEFAULT_CARRIER_LENGTH;

  // Only grows, otherwise the whole drawing would move along with a shuttle.
  const bounds = createMemo<Bounds | null>((prev) => {
    let next = prev;
    for (const line of props.layout) {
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

  return (
    <div
      ref={container}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    >
      <Show
        when={view()}
        fallback={
          <Text textStyle="sm" color="fg.muted" padding="1rem">
            Loading layout...
          </Text>
        }
      >
        <svg
          role="img"
          aria-label="Top view of lines and carriers"
          viewBox={view()!.viewBox}
          style={{
            position: "absolute",
            inset: "0",
            width: "100%",
            height: "100%",
          }}
        >
          <For each={drawOrder()}>
            {(line) => (
              <g
                transform={shuttleTransform(line)}
                opacity={line.shuttle?.detected === false ? 0.5 : 1}
              >
                <Show when={line.pose}>
                  {(pose) => (
                    <Track
                      line={line}
                      pose={pose()}
                      width={trackWidth(carrierLength(line.id))}
                      config={lineConfig(line.id)}
                      drivers={lineDrivers(line.id) ?? []}
                      axisState={lineState(line.id)?.axisState ?? []}
                      scale={view()?.scale}
                    />
                  )}
                </Show>
                <For each={line.carriers}>
                  {(carrier) => (
                    <Show when={carrier.pose}>
                      {(pose) => (
                        <Carrier
                          carrier={carrier}
                          pose={pose()}
                          scale={view()?.scale}
                          carrierLength={carrierLength(line.id)}
                          lineName={lineConfig(line.id)!.name}
                        />
                      )}
                    </Show>
                  )}
                </For>
              </g>
            )}
          </For>
          {/* Last, so that no line or carrier covers the errors and labels. */}
          <For each={drawOrder()}>
            {(line) => (
              <Show when={line.pose}>
                {(pose) => (
                  <g transform={shuttleTransform(line)}>
                    <TrackErrors
                      pose={pose()}
                      axisLength={lineConfig(line.id)?.axisLength}
                      height={trackWidth(carrierLength(line.id))}
                      state={lineState(line.id)}
                      lineDrivers={lineDrivers(line.id)}
                    />
                    <LineLabel
                      line={line}
                      pose={pose()}
                      scale={view()?.scale}
                      carrierLength={carrierLength(line.id)}
                      lineName={lineName(line.id)}
                    />
                  </g>
                )}
              </Show>
            )}
          </For>
        </svg>
      </Show>
    </div>
  );
}
