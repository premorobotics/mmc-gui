import {
  createSignal,
  onMount,
  onCleanup,
  createEffect,
  on,
  For,
} from "solid-js";
import * as Splitter from "../components/ui/splitter.tsx";
import { IconButton } from "~/components/ui/icon-button.tsx";
import {
  IconChevronDown,
  IconChevronUp,
  IconPlugConnectedX,
} from "@tabler/icons-solidjs";
import { Button } from "~/components/ui/button.tsx";
import { Text } from "~/components/ui/text.tsx";
import { css } from "styled-system/css/css";
import { Show } from "solid-js/web";
import {
  ipHistory,
  monitoringInputs,
  setDetectedServer,
  setIpHistory,
} from "~/store/GlobalState.ts";
import { createStore } from "solid-js/store";
import { IpAddress } from "~/features/Monitoring/MonitoringSidebar/IpHistory.tsx";
import * as Tabs from "~/components/ui/tabs.tsx";
import {
  ConnectState,
  ConnectPage,
} from "../features/Monitoring/MonitoringSidebar/ConnectPage.tsx";
import {
  SendingCommand,
  System,
} from "../features/Monitoring/System/System.tsx";
import {
  Response_Line,
  Response_Line_Axis_Error,
  Response_Line_Driver_Error,
} from "~/proto/mmc/info_pb.ts";
import { StatusPage } from "../features/Monitoring/MonitoringSidebar/StatusPage.tsx";
import { reconcile } from "solid-js/store";
import CarrierPage, {
  CarrierState,
} from "../features/Monitoring/MonitoringSidebar/CarrierPage.tsx";
import { load } from "@tauri-apps/plugin-store";
import { toaster } from "~/components/ui/toast.tsx";
import { Control } from "~/proto/mmc/control_pb.ts";
import { MonitoringWebsocket } from "~/features/Monitoring/Websocket/MonitoringWebsocket.ts";
import { MmcCommandWebsocket } from "~/features/Monitoring/Websocket/MmcCommandWebsocket.ts";
import { Response_TrackConfig_Line } from "~/proto/mmc/core_pb.ts";
import { WebSocketError } from "~/features/Monitoring/Websocket/WebsocketManager.ts";
import { ScenarioPage } from "../features/Monitoring/MonitoringSidebar/ScenarioPage.tsx";

export type LineConfig = Omit<
  Response_TrackConfig_Line,
  "$typeName" | "$unknown"
> & { speed: number; acceleration: number };
export type Line = Omit<Response_Line, "$typeName" | "$unknown">;

function Monitoring() {
  const [lines, setLines] = createStore<LineConfig[]>([]);
  const [systems, setSystems] = createStore<Line[]>([]);

  const [connectState, setConnectState] = createSignal<ConnectState>(
    ConnectState.Disconnected,
  );

  const commandServerHandler = new MmcCommandWebsocket();
  const monitoringServerHandler = new MonitoringWebsocket();

  onCleanup(async () => {
    if (lines.length > 0) {
      await Promise.allSettled([
        monitoringServerHandler.disconnect(),
        commandServerHandler.disconnect(),
      ]);
      setSendingCmd(null);
      setConnectState(ConnectState.Disconnected);
    }
  });

  createEffect(
    on(
      async () => lines.length,
      async () => {
        if (lines.length >= 1) {
          while (lines.length >= 1) {
            try {
              await getSystemInfo(lines.map((line) => line.id));
            } catch (e) {
              if (monitoringServerHandler.isOpen()) {
                try {
                  await Promise.allSettled([
                    monitoringServerHandler.disconnect(),
                    commandServerHandler.disconnect(),
                  ]);
                } catch (err) {
                  console.error(err);
                }
              }

              if (lines.length > 0) {
                setLines([]);
                setSystems([]);
                setConnectState(ConnectState.Disconnected);
                setSendingCmd(null);

                toaster.create({
                  title: "Server Connection Error",
                  description: e ? e.toString() : "The server is disconnected.",
                  type: "error",
                });
              }
              console.error(e);
            }
          }
        }
      },
      { defer: true },
    ),
  );

  const getSystemInfo = async (lineIds: number[]): Promise<void> => {
    const systemInfo = await monitoringServerHandler.getSystemInfo(lineIds);
    setSystems(reconcile(systemInfo));
    return Promise.resolve();
  };

  const [showConnectPage, setRender] = createSignal<boolean>(false);

  onMount(async () => {
    if (!monitoringInputs.has("IP")) {
      monitoringInputs.set("IP", createSignal<string>(""));
    }
    if (!monitoringInputs.has("port")) {
      monitoringInputs.set("port", createSignal<string>(""));
    }
    setRender(true);
  });

  const addIpHistory = async (ip: string, port: string): Promise<string> => {
    const serverName = await monitoringServerHandler.getServerName();
    const newIp: IpAddress = {
      ip: ip,
      port: port,
      name: serverName ? serverName : "",
    };

    setIpHistory((prev) => [
      newIp,
      ...prev.filter(
        (prevIp) => prevIp.ip !== newIp.ip || prevIp.port !== newIp.port,
      ),
    ]);
    return newIp.name ?? "";
  };

  const deleteIpHistory = (ip: string, port: string) => {
    setIpHistory((prev) =>
      prev.filter((prevIp) => prevIp.ip !== ip || prevIp.port !== port),
    );
    setDetectedServer((prev) =>
      prev.filter((prevIp) => prevIp.ip !== ip || prevIp.port !== port),
    );
  };

  // Signals only for UI
  const [showBottomBar, setShowBottomBar] = createSignal<boolean>(true);
  const [panelSize, setPanelSize] = createSignal<number>(100);
  const [activeTab, setActiveTab] = createSignal<string>("Connect");
  // Server currently connected, shown in the bottom bar so the connection
  // state is visible from every tab.
  const [connectedServer, setConnectedServer] = createSignal<{
    name: string;
    ip: string;
    port: string;
  } | null>(null);

  createEffect(() => {
    if (connectState() === ConnectState.Disconnected) {
      setConnectedServer(null);
    }
  });

  const openConnectTab = () => {
    setShowBottomBar(true);
    setActiveTab("Connect");
  };

  // Data for Status Page
  const systemErrors = (): {
    lineName: string;
    axisErrors: Response_Line_Axis_Error[];
    driverErrors: Response_Line_Driver_Error[];
  }[] => {
    return systems.map((system, i) => {
      return {
        lineName: lines.length > 0 ? lines[i].name : "",
        axisErrors: system.axisErrors ? system.axisErrors : [],
        driverErrors: system.driverErrors ? system.driverErrors : [],
      };
    });
  };

  const carrierStates = (): CarrierState[] => {
    if (lines.length !== systems.length) return [];
    return systems.map((system, i) => {
      return {
        lineName: lines.length > 0 ? lines[i].name : "",
        carrierStates: system.carrierState ? system.carrierState : [],
      };
    });
  };

  const countTrue = (errors: object[]): number =>
    errors
      .map(
        (error) =>
          Object.values(error).filter((value) => value === true).length,
      )
      .reduce((a, b) => a + b, 0);

  const errorCount = (): number =>
    systemErrors()
      .map(
        (system) =>
          countTrue(system.axisErrors) + countTrue(system.driverErrors),
      )
      .reduce((a, b) => a + b, 0);

  const carrierCount = (): number =>
    carrierStates()
      .map((state) => state.carrierStates.length)
      .reduce((a, b) => a + b, 0);

  const [sendingCmd, setSendingCmd] = createSignal<SendingCommand | null>(null);

  createEffect(
    on(
      () => ipHistory(),
      async () => {
        const store = await load("store.json", {
          defaults: {
            configFilePath: undefined,
            logFilePath: undefined,
            ipHistory: undefined,
          },
          autoSave: false,
        });
        store.set("ipHistory", ipHistory());
      },
      { defer: true },
    ),
  );

  const tabTriggerMeta: {
    label: string;
    disabled?: () => boolean;
    count?: () => number;
    countColor?: string;
  }[] = [
    { label: "Connect" },
    { label: "Status", count: errorCount, countColor: "red" },
    {
      label: "Carriers",
      disabled: () => carrierCount() < 1,
      count: carrierCount,
      countColor: "gray",
    },
    // Scenario blocks read the line config, so it needs a connected server.
    { label: "Scenario", disabled: () => lines.length < 1 },
  ];

  // Leave a tab that became unavailable (e.g. after disconnecting) instead of
  // showing an empty, disabled page.
  createEffect(() => {
    const current = tabTriggerMeta.find((tab) => tab.label === activeTab());
    if (current?.disabled?.()) {
      setActiveTab("Connect");
    }
  });

  return (
    <>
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
        <Splitter.Panel
          id={`panel`}
          borderWidth="0"
          borderRadius="0"
          padding="0"
        >
          <Show
            when={lines.length > 0 && systems.length > 0}
            fallback={
              <div
                class={css({
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.75rem",
                  color: "fg.muted",
                  textAlign: "center",
                  padding: "1rem",
                })}
              >
                <IconPlugConnectedX size={40} stroke="1.5" />
                <Text textStyle="lg" fontWeight="bold" color="fg.default">
                  {connectState() === ConnectState.Connecting
                    ? "Connecting to server..."
                    : "Not connected"}
                </Text>
                <Text textStyle="sm" color="fg.muted">
                  {connectState() === ConnectState.Connecting
                    ? "The line layout will appear here once the server responds."
                    : "Connect to an MMC server to see lines, drivers, axes and carriers."}
                </Text>
                <Show
                  when={
                    connectState() === ConnectState.Disconnected &&
                    (!showBottomBar() || activeTab() !== "Connect")
                  }
                >
                  <Button size="sm" variant="outline" onClick={openConnectTab}>
                    Open connection panel
                  </Button>
                </Show>
              </div>
            }
          >
            <System
              lines={lines}
              systems={systems}
              sendingCommand={sendingCmd()}
              onPull={async (
                lineIndex,
                commandDirection,
                axisId,
                carrierId,
              ) => {
                try {
                  const lineName = lines[lineIndex].name;
                  setSendingCmd({ line: lineName, axisId: axisId });
                  const lineId = lineIndex + 1;
                  const speed = lines[lineIndex].speed;
                  const acceleration = lines[lineIndex].acceleration;
                  await commandServerHandler.pull(
                    lineId,
                    axisId,
                    Number(carrierId),
                    commandDirection,
                    speed,
                    acceleration,
                  );
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
              onStopPull={async (lineIndex, axisId) => {
                try {
                  const lineName = lines[lineIndex].name;
                  setSendingCmd({ line: lineName, axisId: axisId });
                  const lineId = lineIndex + 1;
                  await commandServerHandler.stopPull(lineId, axisId);
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
              onPush={async (lineIndex, commandDirection, axisId) => {
                try {
                  const lineName = lines[lineIndex].name;
                  setSendingCmd({ line: lineName, axisId: axisId });

                  const lineId = lineIndex + 1;
                  const speed = lines[lineIndex].speed;
                  const acceleration = lines[lineIndex].acceleration;
                  await commandServerHandler.push(
                    lineId,
                    axisId,
                    commandDirection,
                    speed,
                    acceleration,
                  );
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
              onInitialize={async (
                lineIndex,
                axisId,
                direction,
                carrierId,
                axisLink,
              ) => {
                try {
                  const lineName = lines[lineIndex].name;
                  setSendingCmd({ line: lineName, axisId: axisId });

                  const lineId = lineIndex + 1;
                  await commandServerHandler.initialize(
                    lineId,
                    axisId,
                    Number(carrierId),
                    direction,
                    axisLink,
                  );
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
              onDeinitialize={async (lineIndex, axisId) => {
                try {
                  const lineName = lines[lineIndex].name;
                  setSendingCmd({ line: lineName, axisId: axisId });
                  const lineId = lineIndex + 1;
                  await commandServerHandler.deinitialize(lineId, axisId);
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
              onLineCommands={async (params) => {
                const lineName = lines[params.lineIndex].name;
                setSendingCmd({ line: lineName, axisId: NaN });
                const lineId = params.lineIndex + 1;
                try {
                  if (params.speed) {
                    setLines(params.lineIndex, "speed", params.speed);
                  }
                  if (params.acceleration) {
                    setLines(
                      params.lineIndex,
                      "acceleration",
                      params.acceleration,
                    );
                  }
                  if (params.calibrate) {
                    await commandServerHandler.calibrate(lineId);
                  }
                  setSendingCmd(null);
                } catch (e) {
                  toaster.create({
                    title: "Error",
                    description: e as string,
                    type: "error",
                  });
                  setSendingCmd(null);
                }
              }}
            />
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
          <Tabs.Root
            value={activeTab()}
            onValueChange={(details) => {
              setActiveTab(details.value);
              setShowBottomBar(true);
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
              <For each={tabTriggerMeta}>
                {(tabTrigger) => {
                  return (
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
                  );
                }}
              </For>
              {/* Connection state, visible from every tab */}
              <div
                class={css({
                  position: "absolute",
                  right: "2.75rem",
                  top: "0",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  fontSize: "sm",
                  color: "fg.muted",
                  cursor: "pointer",
                  userSelect: "none",
                })}
                title="Open connection panel"
                onClick={openConnectTab}
              >
                <span
                  style={{
                    width: "0.6rem",
                    height: "0.6rem",
                    "border-radius": "1rem",
                    background:
                      connectState() === ConnectState.Connected
                        ? "var(--colors-green-9)"
                        : connectState() === ConnectState.Connecting
                          ? "var(--colors-accent-custom-orange)"
                          : "var(--colors-gray-8)",
                  }}
                />
                {connectState() === ConnectState.Connected && connectedServer()
                  ? `Connected to ${
                      connectedServer()!.name
                        ? `${connectedServer()!.name} `
                        : ""
                    }(${connectedServer()!.ip}:${connectedServer()!.port})`
                  : connectState() === ConnectState.Connecting
                    ? "Connecting..."
                    : "Not connected"}
              </div>
              {/* Resize trigger */}
              <IconButton
                size="sm"
                variant="plain"
                onClick={() => setShowBottomBar(!showBottomBar())}
                position="absolute"
                top="0.1rem"
                right="0"
                aria-label={showBottomBar() ? "Hide panel" : "Show panel"}
                title={showBottomBar() ? "Hide panel" : "Show panel"}
              >
                <Show when={!showBottomBar()} fallback={<IconChevronDown />}>
                  <IconChevronUp />
                </Show>
              </IconButton>
            </Tabs.List>
            <Tabs.Content
              value="Connect"
              style={{
                width: "100%",
                height: "100%",
                padding: "0.5rem 1rem 0rem 1rem ",
              }}
              overflowY="auto"
            >
              <Show when={showConnectPage()}>
                <ConnectPage
                  toaster={toaster}
                  inputs={monitoringInputs}
                  ipHistory={ipHistory()}
                  changeIpHistory={setIpHistory}
                  connectState={connectState()}
                  onConnectServer={async (ip: string, port: string) => {
                    setConnectState(ConnectState.Connecting);
                    try {
                      // Connect all clients to the server
                      await Promise.all([
                        monitoringServerHandler.connect(ip, port),
                        commandServerHandler.connect(ip, port),
                      ]);
                      const serverResponse: LineConfig[] = (
                        await monitoringServerHandler.getLineConfig()
                      ).map((line) => {
                        const newLine: LineConfig = {
                          id: line.id,
                          name: line.name,
                          axes: line.axes,
                          carrierLength: line.carrierLength,
                          axisLength: line.axisLength,
                          drivers: line.drivers,
                          speed: 40,
                          acceleration: 40,
                        };
                        return newLine;
                      });
                      const serverName = await addIpHistory(ip, port);
                      setConnectedServer({ name: serverName, ip, port });
                      setLines(serverResponse);
                      setConnectState(ConnectState.Connected);
                    } catch (error) {
                      if (error instanceof WebSocketError.ConnectError) {
                        deleteIpHistory(ip, port);
                      }
                      if (error instanceof Error) {
                        toaster.create({
                          title: error.name,
                          description: error.message,
                          type: "error",
                        });
                        setConnectState(ConnectState.Disconnected);
                      }
                    }
                  }}
                  onCancelConnect={() => {
                    monitoringServerHandler.cancelConnect();
                    commandServerHandler.cancelConnect();
                  }}
                  onDisconnectServer={async () => {
                    setSystems([]);
                    setLines([]);
                    try {
                      await Promise.allSettled([
                        monitoringServerHandler.disconnect(),
                        commandServerHandler.disconnect(),
                      ]);
                    } catch (e) {
                      // Error on disconnect will be shown into log only.
                      console.error(e);
                    }
                    setConnectState(ConnectState.Disconnected);
                  }}
                />
              </Show>
            </Tabs.Content>
            <Tabs.Content
              value="Status"
              overflowY="auto"
              style={{
                width: "100%",
                height: "100%",
                padding: "0.5rem 1rem 0rem 1rem ",
              }}
            >
              <StatusPage
                systemErrors={systemErrors()}
                clearErrorAuto={false}
              />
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
                carrierStates={carrierStates()}
                sendingCommand={sendingCmd()}
                onCarrierMove={async (
                  line,
                  carrier,
                  targetKind,
                  targetValue,
                  controlMode,
                ) => {
                  setSendingCmd({
                    line: line,
                    axisId: NaN,
                    movingCarrier: true,
                  });
                  const lineIndex = lines.findIndex(
                    (lineCtx) => lineCtx.name === line,
                  );
                  const lineId = lineIndex + 1;
                  const speed = lines[lineIndex].speed;
                  const acceleration = lines[lineIndex].acceleration;
                  try {
                    await commandServerHandler.moveCarrier(
                      lineId,
                      targetKind,
                      Number(targetValue),
                      carrier,
                      controlMode === "position"
                        ? Control.POSITION
                        : Control.VELOCITY,
                      speed,
                      acceleration,
                    );
                  } catch (e) {
                    toaster.create({
                      title: `Control Error`,
                      description: e as string,
                      type: "error",
                    });
                  }
                  setSendingCmd(null);
                }}
              />
            </Tabs.Content>
            <Tabs.Content
              value={"Scenario"}
              style={{ width: "100%", height: `calc(100% - 2.5rem)` }}
            >
              <Show when={lines.length > 0}>
                <ScenarioPage
                  lineConfig={lines}
                  commandWebsocket={commandServerHandler}
                  carrierStates={carrierStates()}
                />
              </Show>
            </Tabs.Content>
          </Tabs.Root>
        </Splitter.Panel>
      </Splitter.Root>
    </>
  );
}

export default Monitoring;
