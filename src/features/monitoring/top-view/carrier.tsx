import { Response_Track_Carrier } from "~/proto/mmc/layout_pb";
import { Pose } from "~/proto/mmc/layout_pb";
import { CARRIER_WIDTH_RATIO, FONT_SIZE } from "./constants";
import { poseTransform } from "./geometry";
import { px } from "./geometry";
import {
  Response_Line_Carrier_State,
  Response_Line_Carrier_State_State,
} from "~/proto/mmc/info_pb";
import { For, Show } from "solid-js";
import { MIN_STATUS_LENGTH } from "./constants";

export const Carrier = (carrierProps: {
  carrier: Response_Track_Carrier;
  carrierStatus?: Response_Line_Carrier_State;
  carrierLength: number;
  pose: Pose;
  lineName: string;
  scale?: number;
}) => {
  const length = () => carrierProps.carrierLength;
  const width = () => length() * CARRIER_WIDTH_RATIO;

  const statusText = () => {
    if (!carrierProps.carrierStatus) return undefined;
    const status =
      Response_Line_Carrier_State_State[carrierProps.carrierStatus.state];
    const parseStatus = status.replace("CARRIER_STATE_", "");
    return parseStatus.split("_").map((line, i) =>
      i === 0
        ? Array.from(line)
            .map((char, charIndex) =>
              charIndex === 0 ? char : char.toLowerCase(),
            )
            .join("")
        : line.toLowerCase(),
    );
  };

  const showStatus = () =>
    length() >= px(MIN_STATUS_LENGTH, carrierProps.scale);

  const hasError = () => {
    if (!carrierProps.carrierStatus) return true;
    return (
      carrierProps.carrierStatus.state ===
        Response_Line_Carrier_State_State.CARRIER_STATE_NONE ||
      carrierProps.carrierStatus.state ===
        Response_Line_Carrier_State_State.CARRIER_STATE_OVERCURRENT
    );
  };

  return (
    <g style={{ position: "relative", "z-index": "10" }}>
      <title>
        {`Carrier ${carrierProps.carrier.id} (${carrierProps.lineName}) (${statusText()?.join(" ") ?? "No state"})`}
      </title>
      <rect
        transform={poseTransform(carrierProps.pose)}
        x={-length() / 2}
        y={-width() / 2}
        width={length()}
        height={width()}
        rx={px(2, carrierProps.scale)}
        fill={hasError() ? "var(--colors-red-6)" : "var(--colors-accent-6)"}
        stroke={hasError() ? "var(--colors-red-9)" : "var(--colors-accent-9)"}
        stroke-width="1.5"
        vector-effect="non-scaling-stroke"
      />
      <text
        x={carrierProps.pose.x}
        y={carrierProps.pose.y}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={`${px(FONT_SIZE, carrierProps.scale)}`}
        font-weight="bold"
        fill="var(--colors-fg-default)"
      >
        {`${carrierProps.carrier.id}`}
      </text>
      <Show when={statusText() && showStatus()}>
        <text
          x={carrierProps.pose.x}
          y={carrierProps.pose.y + width()}
          text-anchor="middle"
          dominant-baseline="central"
          font-size={`${px(FONT_SIZE, carrierProps.scale)}`}
          fill="var(--colors-fg-default)"
          stroke="var(--colors-gray-1)"
          stroke-width={px(4, carrierProps.scale)}
          stroke-linejoin="round"
          paint-order="stroke"
        >
          <For each={statusText()!}>
            {(line, i) => (
              <tspan x={carrierProps.pose.x} dy={i() === 0 ? 0 : "1.2em"}>
                {line}
              </tspan>
            )}
          </For>
        </text>
      </Show>
    </g>
  );
};
