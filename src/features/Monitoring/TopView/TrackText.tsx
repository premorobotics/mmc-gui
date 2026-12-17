import { px } from "./Geometry";
import { TRACK_FONT_SIZE } from "./Constants";
import { JSX } from "solid-js/jsx-runtime";

export const TrackText = (textProps: {
  x: number;
  y: number;
  bold?: boolean;
  rotation: number;
  scale?: number;
  children: JSX.Element;
}) => (
  <text
    // Cancels the rotation of the line to keep the text upright
    transform={`translate(${textProps.x} ${textProps.y}) rotate(${-textProps.rotation})`}
    text-anchor="middle"
    dominant-baseline="central"
    font-size={`${px(TRACK_FONT_SIZE, textProps.scale)}`}
    font-weight={textProps.bold ? "bold" : "normal"}
    fill={`var(--colors-fg-${textProps.bold ? "default" : "muted"})`}
    pointer-events="none"
  >
    {textProps.children}
  </text>
);
