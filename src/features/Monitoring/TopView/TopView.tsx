import { createMemo, createSignal, JSX, onCleanup, onMount } from "solid-js";
import { For, Show } from "solid-js/web";
import { Text } from "~/components/ui/text.tsx";
import { Line, LineConfig } from "~/pages/Monitoring";
import {
  Pose,
  Response_Layout_Carrier,
  Response_Layout_Line,
} from "~/proto/mmc/layout_pb.ts";

export type TopViewProps = {
  layout: Response_Layout_Line[];
  lines: LineConfig[];
  systems: Line[];
};

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

// The server provides no dimension perpendicular to the carrier movement. These
// ratios to the carrier length only affect how the drawing looks.
const TRACK_WIDTH_RATIO = 0.6;
const CARRIER_WIDTH_RATIO = 0.7;
/** Carrier length in mm for a line missing from the track config. */
const DEFAULT_CARRIER_LENGTH = 100;

// Sizes in screen pixels, kept constant regardless of the drawing scale.
const VIEW_PADDING = 48;
const FONT_SIZE = 12;
const TRACK_FONT_SIZE = 10;
const LABEL_GAP = 10;

/** Direction the line extends to, from its start. */
const direction = (pose: Pose) => {
  const radian = (pose.rotation * Math.PI) / 180;
  return { x: Math.cos(radian), y: Math.sin(radian) };
};

/** Names of the active errors, e.g. "inverterOverheat" -> "Inverter overheat" */
const errorNames = (error: object | undefined): string[] =>
  Object.entries(error ?? {})
    .filter(([, value]) => value === true)
    .map(([key]) => {
      const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
      return words.charAt(0).toUpperCase() + words.slice(1);
    });

const poseTransform = (pose: Pose) =>
  `translate(${pose.x} ${pose.y}) rotate(${pose.rotation})`;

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
  const carrierLength = (lineId: number) =>
    lineConfig(lineId)?.carrierLength || DEFAULT_CARRIER_LENGTH;
  const trackWidth = (lineId: number) =>
    carrierLength(lineId) * TRACK_WIDTH_RATIO;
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

  /** Convert screen pixels to millimeters. */
  const px = (pixels: number) => pixels / (view()?.scale ?? 1);

  const Track = (trackProps: { line: Response_Layout_Line; pose: Pose }) => {
    const width = () => trackWidth(trackProps.line.id);
    const isUndetected = () => trackProps.line.shuttle?.detected === false;

    const config = () => lineConfig(trackProps.line.id);
    const axisLength = () => config()?.axisLength ?? 0;

    const drivers = createMemo(() => lineDrivers(trackProps.line.id));
    const isWaitingPull = (axisId: number) =>
      lineState(trackProps.line.id)?.axisState.find(({ id }) => id === axisId)
        ?.waitingPull === true;

    // Hide the text when the drawing is too small to read it.
    const showText = () =>
      axisLength() >= px(TRACK_FONT_SIZE * 1.6) &&
      width() >= px(TRACK_FONT_SIZE * 2.4);

    const TrackText = (textProps: {
      x: number;
      y: number;
      bold?: boolean;
      children: JSX.Element;
    }) => (
      <text
        // Cancels the rotation of the line to keep the text upright
        transform={`translate(${textProps.x} ${textProps.y}) rotate(${-trackProps.pose.rotation})`}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={`${px(TRACK_FONT_SIZE)}`}
        font-weight={textProps.bold ? "bold" : "normal"}
        fill={`var(--colors-fg-${textProps.bold ? "default" : "muted"})`}
        pointer-events="none"
      >
        {textProps.children}
      </text>
    );

    return (
      <g transform={poseTransform(trackProps.pose)}>
        <For each={drivers()}>
          {(driver, driverIndex) => (
            <g>
              <rect
                x={driver.start * axisLength()}
                y={-width() / 2}
                width={driver.axes * axisLength()}
                height={width()}
                fill={`var(--colors-gray-${driverIndex() % 2 === 0 ? 3 : 5})`}
              />
              <Show when={showText()}>
                <TrackText
                  x={(driver.start + driver.axes / 2) * axisLength()}
                  y={-width() / 4}
                  bold
                >
                  {`D${driver.id}`}
                </TrackText>
              </Show>
            </g>
          )}
        </For>

        <For each={Array.from({ length: config()?.axes ?? 0 })}>
          {(_, axisIndex) => (
            <g>
              <Show when={isWaitingPull(axisIndex() + 1)}>
                <rect
                  x={axisIndex() * axisLength()}
                  y={0}
                  width={axisLength()}
                  height={width() / 2}
                  fill="var(--colors-accent-custom-orange)"
                >
                  <title>{`Axis ${axisIndex() + 1}: Waiting pull`}</title>
                </rect>
              </Show>
              <Show when={axisIndex() > 0}>
                <line
                  x1={axisIndex() * axisLength()}
                  x2={axisIndex() * axisLength()}
                  y1={0}
                  y2={width() / 2}
                  stroke="var(--colors-gray-8)"
                  stroke-width="1"
                  vector-effect="non-scaling-stroke"
                />
              </Show>
              <Show when={showText()}>
                <TrackText
                  x={(axisIndex() + 0.5) * axisLength()}
                  y={width() / 4}
                  bold={isWaitingPull(axisIndex() + 1)}
                >
                  {axisIndex() + 1}
                </TrackText>
              </Show>
            </g>
          )}
        </For>

        <rect
          x={0}
          y={-width() / 2}
          width={trackProps.line.length}
          height={width()}
          fill={drivers().length > 0 ? "none" : "var(--colors-gray-3)"}
          stroke="var(--colors-gray-8)"
          stroke-width="1"
          stroke-dasharray={isUndetected() ? "6 4" : undefined}
          vector-effect="non-scaling-stroke"
        />
      </g>
    );
  };

  /** Marks drivers on the upper half of the track and axes on the lower half. */
  const TrackErrors = (errorProps: {
    line: Response_Layout_Line;
    pose: Pose;
  }) => {
    const lineId = () => errorProps.line.id;
    const errors = createMemo(() => {
      const axisLength = lineConfig(lineId())?.axisLength ?? 0;
      const height = trackWidth(lineId()) / 2;
      const state = lineState(lineId());

      const driverErrors = lineDrivers(lineId()).map((driver) => ({
        label: `Driver ${driver.id}`,
        names: errorNames(
          state?.driverErrors.find(({ id }) => id === driver.id),
        ),
        x: driver.start * axisLength,
        y: -height,
        width: driver.axes * axisLength,
        height,
      }));
      const axisErrors = (state?.axisErrors ?? []).map((error) => ({
        label: `Axis ${error.id}`,
        names: errorNames(error),
        x: (error.id - 1) * axisLength,
        y: 0,
        width: axisLength,
        height,
      }));
      return [...driverErrors, ...axisErrors].filter(
        ({ names }) => names.length > 0,
      );
    });

    return (
      <g transform={poseTransform(errorProps.pose)}>
        <For each={errors()}>
          {(error) => (
            <rect
              x={error.x}
              y={error.y}
              width={error.width}
              height={error.height}
              fill="var(--colors-red-9)"
              fill-opacity="0.35"
              stroke="var(--colors-red-9)"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            >
              <title>{`${error.label}: ${error.names.join(", ")}`}</title>
            </rect>
          )}
        </For>
      </g>
    );
  };

  const Carrier = (carrierProps: {
    carrier: Response_Layout_Carrier;
    pose: Pose;
    lineId: number;
  }) => {
    const length = () => carrierLength(carrierProps.lineId);
    const width = () => length() * CARRIER_WIDTH_RATIO;

    return (
      <g style={{ position: "relative", "z-index": "10" }}>
        <title>
          {`Carrier ${carrierProps.carrier.id} (${lineName(carrierProps.lineId)})`}
        </title>
        <rect
          transform={poseTransform(carrierProps.pose)}
          x={-length() / 2}
          y={-width() / 2}
          width={length()}
          height={width()}
          rx={px(2)}
          fill="var(--colors-accent-6)"
          stroke="var(--colors-accent-9)"
          stroke-width="1.5"
          vector-effect="non-scaling-stroke"
        />
        <text
          x={carrierProps.pose.x}
          y={carrierProps.pose.y}
          text-anchor="middle"
          dominant-baseline="central"
          font-size={`${px(FONT_SIZE)}`}
          font-weight="bold"
          fill="var(--colors-fg-default)"
        >
          {carrierProps.carrier.id}
        </text>
      </g>
    );
  };

  const LineLabel = (labelProps: {
    line: Response_Layout_Line;
    pose: Pose;
  }) => {
    // Beside the middle of the line, on its upper side.
    const position = () => {
      const { x: dirX, y: dirY } = direction(labelProps.pose);
      const side = dirX < 0 ? -1 : 1;
      const normal = { x: dirY * side, y: -dirX * side };
      const distance =
        (carrierLength(labelProps.line.id) * CARRIER_WIDTH_RATIO) / 2 +
        px(LABEL_GAP);
      return {
        x:
          labelProps.pose.x +
          (dirX * labelProps.line.length) / 2 +
          normal.x * distance,
        y:
          labelProps.pose.y +
          (dirY * labelProps.line.length) / 2 +
          normal.y * distance,
        anchor: (normal.x > 0.3
          ? "start"
          : normal.x < -0.3
            ? "end"
            : "middle") as "start" | "end" | "middle",
      };
    };

    return (
      <text
        x={position().x}
        y={position().y}
        text-anchor={position().anchor}
        dominant-baseline="central"
        font-size={`${px(FONT_SIZE)}`}
        fill="var(--colors-fg-muted)"
        // Outline to stay readable on top of a line or carrier
        stroke="var(--colors-gray-1)"
        stroke-width={px(4)}
        stroke-linejoin="round"
        paint-order="stroke"
      >
        {lineName(labelProps.line.id)}
        {labelProps.line.shuttle?.detected === false
          ? " (shuttle not detected)"
          : ""}
      </text>
    );
  };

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
                  {(pose) => <Track line={line} pose={pose()} />}
                </Show>
                <For each={line.carriers}>
                  {(carrier) => (
                    <Show when={carrier.pose}>
                      {(pose) => (
                        <Carrier
                          carrier={carrier}
                          pose={pose()}
                          lineId={line.id}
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
                    <TrackErrors line={line} pose={pose()} />
                    <LineLabel line={line} pose={pose()} />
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
