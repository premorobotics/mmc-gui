import { createMemo } from "solid-js";
import { For, Show } from "solid-js/web";
import { Text } from "~/components/ui/text.tsx";
import { Line, LineConfig } from "~/pages/monitoring";
import { Response_Track_Line } from "~/proto/mmc/layout_pb.ts";
import { DEFAULT_CARRIER_LENGTH } from "./constants";
import { shuttleOffset, trackWidth } from "./geometry";
import { LineLabel } from "./line-label";
import { Carrier, CarrierId } from "./carrier";
import { TrackErrors } from "./track-errors";
import { HallSensors } from "./hall-sensors";
import { Track } from "./track";
import { createAutoResize } from "./create-auto-resize";
import { createZoom } from "./create-zoom";

export type TopViewProps = {
  layout: Response_Track_Line[];
  lines: LineConfig[];
  systems: Line[];
};

/**
 * Draws the lines and carriers as seen from above. The pose from the server and
 * SVG share the same frame: y points down and rotation is clockwise, so that
 * poses in millimeters are used as SVG coordinates without conversion.
 */
export function TopView(props: TopViewProps) {
  let container!: HTMLDivElement;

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

  const getCarrierStatus = (lineId: number, carrierId: number) => {
    const findLine = props.systems.find((system) => system.id === lineId);
    if (!findLine) return undefined;
    const findCarrier = findLine.carrierState.find(
      (carrier) => carrier.id === carrierId,
    );
    return findCarrier ?? undefined;
  };

  /** Whether any axis under the carrier has its motor active. */
  const isMotorActive = (lineId: number, carrierId: number) => {
    const status = getCarrierStatus(lineId, carrierId);
    if (!status) return false;
    return (lineState(lineId)?.axisState ?? []).some(
      ({ id, motorActive }) =>
        motorActive && (id === status.axisMain || id === status.axisAuxiliary),
    );
  };

  // A line carried by a shuttle is on top of the line the shuttle travels on.
  const drawOrder = createMemo(() => [
    ...props.layout.filter((line) => !line.shuttle),
    ...props.layout.filter((line) => line.shuttle),
  ]);

  const carrierLength = (lineId: number) =>
    lineConfig(lineId)?.carrierLength || DEFAULT_CARRIER_LENGTH;

  const { fittedView } = createAutoResize(
    () => container,
    props.layout,
    carrierLength,
  );
  const { view, cursor, handlers } = createZoom(fittedView);
  const viewBox = () => {
    const { x, y, width, height } = view()!;
    return `${x} ${y} ${width} ${height}`;
  };

  const shuttleTransform = (line: Response_Track_Line) => {
    const { x, y } = shuttleOffset(line, props.layout);
    return `translate(${x} ${y})`;
  };

  return (
    <div
      ref={container}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        // Dragging must not select the text. WebKit, which Tauri uses on Linux
        // and macOS, only knows the prefixed name.
        "user-select": "none",
        "-webkit-user-select": "none",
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
          viewBox={viewBox()}
          {...handlers}
          style={{
            position: "absolute",
            inset: "0",
            width: "100%",
            height: "100%",
            cursor: cursor(),
            "touch-action": "none",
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
                          carrierStatus={getCarrierStatus(line.id, carrier.id)}
                          motorActive={isMotorActive(line.id, carrier.id)}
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
          {/* Last, so that no line or carrier covers these marks. */}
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
                    <Show when={line.shuttle?.detected !== false}>
                      <HallSensors
                        pose={pose()}
                        axisLength={lineConfig(line.id)?.axisLength ?? 0}
                        trackWidth={trackWidth(carrierLength(line.id))}
                        axisState={lineState(line.id)?.axisState ?? []}
                        scale={view()?.scale}
                      />
                    </Show>
                    <For each={line.carriers}>
                      {(carrier) => (
                        <Show when={carrier.pose}>
                          {(carrierPose) => (
                            <CarrierId
                              id={carrier.id}
                              pose={carrierPose()}
                              scale={view()?.scale}
                            />
                          )}
                        </Show>
                      )}
                    </For>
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
