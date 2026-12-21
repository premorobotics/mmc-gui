import { createSignal } from "solid-js";
import { Show } from "solid-js/web";
import { css } from "styled-system/css/css";
import * as Splitter from "~/components/ui/splitter.tsx";
import { Text } from "~/components/ui/text.tsx";
import { System, SystemProps } from "./system/system.tsx";
import {
  MonitoringBottomTab,
  MonitoringBottomTabProps,
} from "./monitoring-bottom-tab.tsx";
import { TopView, TopViewProps } from "./top-view/top-view.tsx";

export type MonitoringWorkspaceProps = Pick<
  SystemProps,
  | "lines"
  | "systems"
  | "sendingCommand"
  | "onLineCommands"
  | "onPush"
  | "onPull"
  | "onStopPull"
  | "onInitialize"
  | "onDeinitialize"
> &
  Pick<
    MonitoringBottomTabProps,
    | "activeTab"
    | "onTabChange"
    | "tabTriggerMeta"
    | "systemErrors"
    | "carrierStates"
    | "onCarrierMove"
  > &
  Pick<TopViewProps, "layout"> & {
    topViewMode: boolean;
  };

export function MonitoringWorkspace(props: MonitoringWorkspaceProps) {
  // Signals only for UI
  const [showBottomBar, setShowBottomBar] = createSignal<boolean>(true);
  const [panelSize, setPanelSize] = createSignal<number>(100);

  return (
    <Splitter.Root
      orientation="vertical"
      panels={[
        { id: `panel` },
        {
          id: `sidebar`,
          minSize: !showBottomBar() ? "2.5rem" : 35,
        },
      ]}
      size={!showBottomBar() ? [100, 0] : [panelSize(), 100 - panelSize()]}
      onResize={(details) => {
        const size = details.size;
        setPanelSize(size[0]);
      }}
      gap="0"
      width="100%"
      height="100%"
    >
      <Splitter.Panel id={`panel`} borderWidth="0" borderRadius="0" padding="0">
        <Show
          when={props.systems.length > 0}
          fallback={
            <Text textStyle="sm" color="fg.muted" padding="1rem">
              Loading line state...
            </Text>
          }
        >
          <Show
            when={props.topViewMode}
            fallback={
              <System
                lines={props.lines}
                systems={props.systems}
                sendingCommand={props.sendingCommand}
                onPull={props.onPull}
                onStopPull={props.onStopPull}
                onPush={props.onPush}
                onInitialize={props.onInitialize}
                onDeinitialize={props.onDeinitialize}
                onLineCommands={props.onLineCommands}
              />
            }
          >
            <TopView
              lines={props.lines}
              layout={props.layout}
              systems={props.systems}
            />
          </Show>
        </Show>
      </Splitter.Panel>

      <Show when={showBottomBar()}>
        <Splitter.ResizeTrigger
          id={`panel:sidebar`}
          class={css({
            background: "gray.1",
            borderRadius: "0",
            borderWidth: "0px",
            minHeight: "0.5",
          })}
        />
      </Show>

      <Splitter.Panel
        id={`sidebar`}
        borderWidth="0"
        borderTopWidth={"1px"}
        borderColor={"bg.disabled"}
        padding="0"
        borderRadius="0rem"
        width="100%"
        height="100%"
      >
        <MonitoringBottomTab
          activeTab={props.activeTab}
          onTabChange={props.onTabChange}
          tabTriggerMeta={props.tabTriggerMeta}
          showBottomBar={showBottomBar()}
          setShowBottomBar={setShowBottomBar}
          systemErrors={props.systemErrors}
          carrierStates={props.carrierStates}
          sendingCommand={props.sendingCommand}
          onCarrierMove={props.onCarrierMove}
        />
      </Splitter.Panel>
    </Splitter.Root>
  );
}
