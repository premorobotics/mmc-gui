import { Response_Layout_Carrier } from "~/proto/mmc/layout_pb";
import { Pose } from "~/proto/mmc/layout_pb";
import { CARRIER_WIDTH_RATIO, FONT_SIZE } from "./Constants";
import { poseTransform } from "./Geometry";
import { px } from "./Geometry";

export const Carrier = (carrierProps: {
  carrier: Response_Layout_Carrier;
  carrierLength: number;
  pose: Pose;
  lineName: string;
  scale?: number;
}) => {
  const length = () => carrierProps.carrierLength;
  const width = () => length() * CARRIER_WIDTH_RATIO;

  return (
    <g style={{ position: "relative", "z-index": "10" }}>
      <title>
        {`Carrier ${carrierProps.carrier.id} (${carrierProps.lineName})`}
      </title>
      <rect
        transform={poseTransform(carrierProps.pose)}
        x={-length() / 2}
        y={-width() / 2}
        width={length()}
        height={width()}
        rx={px(2, carrierProps.scale)}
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
        font-size={`${px(FONT_SIZE, carrierProps.scale)}`}
        font-weight="bold"
        fill="var(--colors-fg-default)"
      >
        {carrierProps.carrier.id}
      </text>
    </g>
  );
};
