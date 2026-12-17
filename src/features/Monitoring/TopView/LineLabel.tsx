import { Pose, Response_Layout_Line } from "~/proto/mmc/layout_pb";
import { LABEL_GAP, CARRIER_WIDTH_RATIO, FONT_SIZE } from "./Constants";
import { direction } from "./Geometry";
import { px } from "./Geometry";

export const LineLabel = (labelProps: {
  line: Response_Layout_Line;
  lineName: string;
  pose: Pose;
  carrierLength: number;
  scale?: number;
}) => {
  // Beside the middle of the line, on its upper side.
  const position = () => {
    const { x: dirX, y: dirY } = direction(labelProps.pose);
    const side = dirX < 0 ? -1 : 1;
    const normal = { x: dirY * side, y: -dirX * side };
    const distance =
      (labelProps.carrierLength * CARRIER_WIDTH_RATIO) / 2 +
      px(LABEL_GAP, labelProps.scale);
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
      font-size={`${px(FONT_SIZE, labelProps.scale)}`}
      fill="var(--colors-fg-muted)"
      // Outline to stay readable on top of a line or carrier
      stroke="var(--colors-gray-1)"
      stroke-width={px(4, labelProps.scale)}
      stroke-linejoin="round"
      paint-order="stroke"
    >
      {labelProps.lineName}
      {labelProps.line.shuttle?.detected === false
        ? " (shuttle not detected)"
        : ""}
    </text>
  );
};
