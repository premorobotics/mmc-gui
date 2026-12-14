import { For, JSX } from "solid-js";
import { css } from "styled-system/css";
import {
  IconAlertTriangle,
  IconPlayerPauseFilled,
} from "@tabler/icons-solidjs";

const swatch = css({
  display: "inline-block",
  width: "0.9rem",
  height: "0.9rem",
  borderRadius: "0.2rem",
  flexShrink: 0,
});

const items: { label: string; marker: () => JSX.Element }[] = [
  {
    label: "Motor active",
    marker: () => (
      <span
        class={swatch}
        style={{ background: "var(--colors-accent-custom-green)" }}
      />
    ),
  },
  {
    label: "Waiting pull",
    marker: () => (
      <span
        class={swatch}
        style={{ background: "var(--colors-accent-custom-orange)" }}
      />
    ),
  },
  {
    label: "Idle",
    marker: () => (
      <span class={swatch} style={{ background: "var(--colors-gray-a4)" }} />
    ),
  },
  {
    label: "Hall sensor (back / front edge)",
    marker: () => (
      <span
        class={swatch}
        style={{
          "border-width": "1px",
          "border-left": "4px solid var(--colors-accent-custom-green)",
          "border-right": "4px solid var(--colors-accent-custom-green)",
        }}
      />
    ),
  },
  {
    label: "Error (hover for details)",
    marker: () => (
      <span
        class={swatch}
        style={{
          width: "0.5rem",
          height: "0.5rem",
          "border-radius": "1rem",
          background: "var(--colors-red-9)",
        }}
      />
    ),
  },
  {
    label: "Driver paused",
    marker: () => <IconPlayerPauseFilled size={14} />,
  },
  {
    label: "Driver stopped",
    marker: () => <IconAlertTriangle size={14} />,
  },
];

/** Explains the colors and markers used by line, driver and axis cards. */
export function Legend() {
  return (
    <div
      class={css({
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: "1rem",
        rowGap: "0.25rem",
        paddingX: "1rem",
        paddingY: "0.4rem",
        borderBottomWidth: "1px",
        fontSize: "xs",
        color: "fg.muted",
        background: "gray.2",
        position: "sticky",
        top: "0",
        zIndex: "1",
      })}
    >
      <For each={items}>
        {(item) => (
          <span
            class={css({
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
            })}
          >
            {item.marker()}
            {item.label}
          </span>
        )}
      </For>
    </div>
  );
}
