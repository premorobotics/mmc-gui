import { IconChevronDown, IconScript } from "@tabler/icons-solidjs";
import { Show } from "solid-js";
import * as Popover from "~/components/ui/popover.tsx";
import { Legend } from "~/features/monitoring/system/legend.tsx";
import { Button } from "~/components/ui/button.tsx";
import { Text } from "~/components/ui/text.tsx";
import { css } from "styled-system/css/css";
import { LineConfig, ServerInfo } from "~/pages/monitoring";

type MonitoringToolBarProps = {
  showScenario: boolean;
  onShowSceanrio?: (showScenario: boolean) => void;
  topViewMode: boolean;
  onTopViewModeChange?: (topViewMode: boolean) => void;
  connectedServer?: ServerInfo;
  lines: LineConfig[];
  onDisconnectServer?: () => void;
  isStopped: boolean;
  onEmergencyStop?: () => void;
  onResume?: () => void;
};

export function MonitoringToolBar(props: MonitoringToolBarProps) {
  return (
    <div
      class={css({
        display: "flex",
        alignItems: "center",
        gap: "0.75rem",
        minHeight: "2.5rem",
        paddingX: "1rem",
        paddingY: "0.25rem",
        borderBottomWidth: "1px",
        background: "gray.2",
      })}
    >
      <div style={{ flex: "1", "min-width": "0" }}>
        <Legend />
      </div>
      <Button
        size="xs"
        background="red.9"
        color="white"
        onClick={() => props.onEmergencyStop?.()}
        title="Stop all lines and remove queued commands"
      >
        Emergency stop
      </Button>
      {/* Separate from the stop button, so pressing stop twice never resumes. */}
      <Show when={props.isStopped}>
        <Popover.Root positioning={{ placement: "bottom-end" }}>
          <Popover.Trigger
            class={css({
              fontSize: "sm",
              paddingX: "0.6rem",
              height: "1.75rem",
              borderRadius: "0.4rem",
              borderWidth: "1px",
              cursor: "pointer",
              whiteSpace: "nowrap",
              _hover: { background: "gray.a3" },
            })}
          >
            Resume
          </Popover.Trigger>
          <Popover.Positioner>
            <Popover.Content width="16rem" padding="0.75rem">
              <Text textStyle="sm">
                Check that the track is clear. Carriers may move after resuming.
              </Text>
              <Button
                size="sm"
                variant="outline"
                width="100%"
                marginTop="0.75rem"
                onClick={() => props.onResume?.()}
              >
                Resume all lines
              </Button>
            </Popover.Content>
          </Popover.Positioner>
        </Popover.Root>
      </Show>
      <Button
        size="xs"
        variant={"outline"}
        onClick={() => {
          props.onTopViewModeChange?.(!props.topViewMode);
        }}
        title={props.topViewMode ? "Show control mode" : "Show Top view mode"}
      >
        {props.topViewMode
          ? "Change to Control Mode"
          : "Change to Topview Mode"}
      </Button>
      <Button
        size="xs"
        variant={props.showScenario ? "solid" : "outline"}
        onClick={() => {
          props.onShowSceanrio?.(!props.showScenario);
        }}
        title={
          props.showScenario ? "Hide scenario panel" : "Show scenario panel"
        }
      >
        <IconScript />
        Scenario
      </Button>
      <Popover.Root positioning={{ placement: "bottom-end" }}>
        <Popover.Trigger
          class={css({
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            fontSize: "sm",
            color: "fg.default",
            paddingX: "0.6rem",
            height: "1.75rem",
            borderRadius: "0.4rem",
            borderWidth: "1px",
            cursor: "pointer",
            whiteSpace: "nowrap",
            _hover: { background: "gray.a3" },
          })}
          title="Connection"
        >
          <span
            style={{
              width: "0.6rem",
              height: "0.6rem",
              "border-radius": "1rem",
              background: "var(--colors-green-9)",
            }}
          />
          {props.connectedServer?.name ||
            props.connectedServer?.ip ||
            "Connected"}
          <IconChevronDown size={14} />
        </Popover.Trigger>
        <Popover.Positioner>
          <Popover.Content width="16rem" padding="0.75rem">
            <Text textStyle="xs" color="fg.muted">
              Connected to
            </Text>
            <Text fontWeight="bold">
              {props.connectedServer?.name || "Unnamed server"}
            </Text>
            <Text textStyle="sm" color="fg.muted" fontFamily="monospace">
              {`${props.connectedServer?.ip ?? ""}:${props.connectedServer?.port ?? ""}`}
            </Text>
            <Text textStyle="sm" color="fg.muted" marginTop="0.25rem">
              {`${props.lines.length} ${props.lines.length === 1 ? "line" : "lines"}`}
            </Text>
            <Button
              size="sm"
              variant="outline"
              width="100%"
              marginTop="0.75rem"
              onClick={props.onDisconnectServer}
            >
              Disconnect
            </Button>
          </Popover.Content>
        </Popover.Positioner>
      </Popover.Root>
    </div>
  );
}
