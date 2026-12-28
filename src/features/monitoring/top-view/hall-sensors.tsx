import { For, Show } from "solid-js";
import { Response_Line_Axis_State } from "~/proto/mmc/info_pb";
import { Pose } from "~/proto/mmc/layout_pb";
import {
  HALL_SENSOR_GAP_RATIO,
  HALL_SENSOR_HEIGHT_RATIO,
  HALL_SENSOR_OFF_OPACITY,
  HALL_SENSOR_WIDTH_RATIO,
  MIN_HALL_SENSOR_WIDTH,
} from "./constants";
import { poseTransform, px } from "./geometry";

/**
 * Shows whether a magnet is detected on the back or front side of every axis.
 * Centered between the driver (upper) and axis (lower) halves of the track.
 * The marks tell the side only, not where the sensor is on the real track.
 */
export const HallSensors = (sensorProps: {
  axisLength: number;
  trackWidth: number;
  pose: Pose;
  axisState: Response_Line_Axis_State[];
  scale?: number;
}) => {
  const width = () => sensorProps.axisLength * HALL_SENSOR_WIDTH_RATIO;
  const gap = () => sensorProps.axisLength * HALL_SENSOR_GAP_RATIO;
  const sensorHeight = () => sensorProps.trackWidth * HALL_SENSOR_HEIGHT_RATIO;

  const isVisible = () =>
    width() >= px(MIN_HALL_SENSOR_WIDTH, sensorProps.scale);

  return (
    <Show when={isVisible()}>
      <g transform={poseTransform(sensorProps.pose)}>
        <For each={sensorProps.axisState}>
          {(axis) => (
            <>
              <Sensor
                label={`Axis ${axis.id} back hall sensor`}
                x={(axis.id - 1) * sensorProps.axisLength + gap()}
                active={axis.hallAlarmBack}
                width={width()}
                height={sensorHeight()}
              />
              <Sensor
                label={`Axis ${axis.id} front hall sensor`}
                x={axis.id * sensorProps.axisLength - gap() - width()}
                active={axis.hallAlarmFront}
                width={width()}
                height={sensorHeight()}
              />
            </>
          )}
        </For>
      </g>
    </Show>
  );
};

const Sensor = (props: {
  label: string;
  x: number;
  active: boolean;
  height: number;
  width: number;
}) => {
  return (
    <rect
      x={props.x}
      y={-props.height / 2}
      width={props.width}
      height={props.height}
      fill={props.active ? "var(--colors-green-9)" : "var(--colors-gray-7)"}
      opacity={props.active ? 1 : HALL_SENSOR_OFF_OPACITY}
      stroke="var(--colors-gray-9)"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
    >
      <title>{`${props.label}: ${props.active ? "Detected" : "Not detected"}`}</title>
    </rect>
  );
};
