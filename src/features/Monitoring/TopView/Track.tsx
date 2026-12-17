import { LineConfig } from "~/pages/Monitoring";
import { Response_Layout_Line, Pose } from "~/proto/mmc/layout_pb";
import { createMemo, For, Show } from "solid-js";
import { poseTransform, showText } from "./Geometry";
import { TrackText } from "./TrackText";
import { Response_Line_Axis_State } from "~/proto/mmc/info_pb";

export const Track = (trackProps: {
  line: Response_Layout_Line;
  pose: Pose;
  width: number;
  config?: LineConfig;
  drivers: { id: number; axes: number; start: number }[];
  scale?: number;
  axisState: Response_Line_Axis_State[];
}) => {
  const width = () => trackProps.width;
  const isUndetected = () => trackProps.line.shuttle?.detected === false;

  const config = () => trackProps.config;
  const axisLength = () => config()?.axisLength ?? 0;

  const drivers = createMemo(() => trackProps.drivers);
  const isWaitingPull = (axisId: number) =>
    trackProps.axisState.find(({ id }) => id === axisId)?.waitingPull === true;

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
            <Show when={showText(axisLength(), width(), trackProps.scale)}>
              <TrackText
                x={(driver.start + driver.axes / 2) * axisLength()}
                y={-width() / 4}
                scale={trackProps.scale}
                rotation={trackProps.pose.rotation}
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
            <Show when={showText(axisLength(), width(), trackProps.scale)}>
              <TrackText
                x={(axisIndex() + 0.5) * axisLength()}
                y={width() / 4}
                bold={isWaitingPull(axisIndex() + 1)}
                scale={trackProps.scale}
                rotation={trackProps.pose.rotation}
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
