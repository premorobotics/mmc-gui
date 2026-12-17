import { Pose } from "~/proto/mmc/layout_pb";
import { createMemo, For } from "solid-js";
import { poseTransform } from "./Geometry";
import { Line } from "~/pages/Monitoring";

/** Marks drivers on the upper half of the track and axes on the lower half. */
export const TrackErrors = (errorProps: {
  axisLength?: number;
  height: number;
  pose: Pose;
  state?: Line;
  lineDrivers: { id: number; axes: number; start: number }[];
}) => {
  const errors = createMemo(() => {
    const axisLength = errorProps.axisLength ?? 0;
    const height = errorProps.height * 0.5;
    const state = errorProps.state;

    const driverErrors = errorProps.lineDrivers.map((driver) => ({
      label: `Driver ${driver.id}`,
      names: errorNames(state?.driverErrors.find(({ id }) => id === driver.id)),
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

  /** Names of the active errors, e.g. "inverterOverheat" -> "Inverter overheat" */
  function errorNames(error: object | undefined): string[] {
    return Object.entries(error ?? {})
      .filter(([, value]) => value === true)
      .map(([key]) => {
        const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
        return words.charAt(0).toUpperCase() + words.slice(1);
      });
  }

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
