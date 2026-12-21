import { For } from "solid-js";
import { IconButton } from "~/components/ui/icon-button.tsx";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-solidjs";
import { css } from "styled-system/css/css";
import { Show } from "solid-js/web";
import * as Tabs from "~/components/ui/tabs.tsx";
import {
  StatusPage,
  StatusPageProps,
} from "./monitoring-sidebar/status-page.tsx";
import CarrierPage, {
  CarrierPageProps,
} from "./monitoring-sidebar/carrier-page.tsx";

export type MonitoringBottomTabProps = {
  activeTab: string;
  onTabChange?: (tabId: string) => void;
  showBottomBar: boolean;
  setShowBottomBar?: (showBottomBar: boolean) => void;
  tabTriggerMeta: {
    label: string;
    disabled?: () => boolean;
    count?: () => number;
    countColor?: string;
  }[];
} & StatusPageProps &
  CarrierPageProps;

export function MonitoringBottomTab(props: MonitoringBottomTabProps) {
  return (
    <Tabs.Root
      value={props.activeTab}
      onValueChange={(details) => {
        props.onTabChange?.(details.value);
        props.setShowBottomBar?.(true);
      }}
      style={{ width: "100%", height: "100%" }}
      variant="line"
      gap="0"
    >
      <Tabs.List
        width="100%"
        height="2.5rem"
        gap="0"
        background={"gray.2"}
        borderColor={"bg.disabled"}
      >
        <For each={props.tabTriggerMeta}>
          {(tabTrigger) => (
            <Tabs.Trigger
              padding="0.5em"
              value={tabTrigger.label}
              borderRadius={"0"}
              borderTopWidth={"0"}
              disabled={tabTrigger.disabled?.()}
              gap="0.4rem"
            >
              {tabTrigger.label}
              <Show when={(tabTrigger.count?.() ?? 0) > 0}>
                <span
                  class={css({
                    minWidth: "1.2rem",
                    height: "1.2rem",
                    paddingX: "0.3rem",
                    borderRadius: "full",
                    fontSize: "xs",
                    fontWeight: "bold",
                    lineHeight: "1.2rem",
                    textAlign: "center",
                  })}
                  style={{
                    background:
                      tabTrigger.countColor === "red"
                        ? "var(--colors-red-9)"
                        : "var(--colors-gray-a4)",
                    color:
                      tabTrigger.countColor === "red"
                        ? "white"
                        : "var(--colors-fg-default)",
                  }}
                >
                  {tabTrigger.count?.()}
                </span>
              </Show>
            </Tabs.Trigger>
          )}
        </For>
        {/* Resize trigger */}
        <IconButton
          size="sm"
          variant="plain"
          onClick={() => props.setShowBottomBar?.(!props.showBottomBar)}
          position="absolute"
          top="0.1rem"
          right="0"
          aria-label={props.showBottomBar ? "Hide panel" : "Show panel"}
          title={props.showBottomBar ? "Hide panel" : "Show panel"}
        >
          <Show when={!props.showBottomBar} fallback={<IconChevronDown />}>
            <IconChevronUp />
          </Show>
        </IconButton>
      </Tabs.List>
      <Tabs.Content
        value="Errors"
        overflowY="auto"
        style={{
          width: "100%",
          height: "100%",
          padding: "0.5rem 1rem 0rem 1rem ",
        }}
      >
        <StatusPage systemErrors={props.systemErrors} />
      </Tabs.Content>
      <Tabs.Content
        value="Carriers"
        overflowY="auto"
        style={{
          width: "100%",
          height: "100%",
          padding: "0em 0.5rem 0rem 0.5rem ",
        }}
      >
        <CarrierPage
          carrierStates={props.carrierStates}
          sendingCommand={props.sendingCommand}
          onCarrierMove={async (
            line,
            carrier,
            targetKind,
            targetValue,
            controlMode,
          ) => {
            props.onCarrierMove?.(
              line,
              carrier,
              targetKind,
              targetValue,
              controlMode,
            );
          }}
        />
      </Tabs.Content>
    </Tabs.Root>
  );
}
