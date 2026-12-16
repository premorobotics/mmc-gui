import { createSignal, onMount, onCleanup, createEffect, on } from "solid-js";
import * as Splitter from "../components/ui/splitter.tsx";
import { css } from "styled-system/css/css";
import { Show } from "solid-js/web";
import {
  ipHistory,
  monitoringInputs,
  setDetectedServer,
  setIpHistory,
} from "~/stores/monitoring.ts";
import { createStore } from "solid-js/store";
import { IpAddress } from "~/features/Monitoring/MonitoringSidebar/IpHistory.tsx";
import {
  ConnectState,
  ConnectPage,
} from "../features/Monitoring/MonitoringSidebar/ConnectPage.tsx";
import { SendingCommand } from "../features/Monitoring/System/System.tsx";
import {
  Response_Line,
  Response_Line_Axis_Error,
  Response_Line_Driver_Error,
} from "~/proto/mmc/info_pb.ts";
import { reconcile } from "solid-js/store";
import { CarrierState } from "../features/Monitoring/MonitoringSidebar/CarrierPage.tsx";
import { load } from "@tauri-apps/plugin-store";
import { toaster } from "~/components/ui/toast.tsx";
import { Control } from "~/proto/mmc/control_pb.ts";
import { MonitoringWebsocket } from "~/features/Monitoring/Websocket/MonitoringWebsocket.ts";
import { MmcCommandWebsocket } from "~/features/Monitoring/Websocket/MmcCommandWebsocket.ts";
import { Response_TrackConfig_Line } from "~/proto/mmc/core_pb.ts";
import { WebSocketError } from "~/features/Monitoring/Websocket/WebsocketManager.ts";
import { ScenarioPage } from "../features/Monitoring/MonitoringSidebar/ScenarioPage.tsx";
import { MonitoringToolBar } from "~/features/Monitoring/MonitoringToolBar.tsx";
import { MonitoringWorkspace } from "~/features/Monitoring/MonitoringWorkspace.tsx";
import { Response_Layout_Line } from "~/proto/mmc/layout_pb.ts";

export type LineConfig = Omit<
  Response_TrackConfig_Line,
  "$typeName" | "$unknown"
> & { speed: number; acceleration: number };
export type Line = Omit<Response_Line, "$typeName" | "$unknown">;

export type ServerInfo = {
  name: string;
  ip: string;
  port: string;
};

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
    if (topViewMode()) {
      const layout = await monitoringServerHandler.getLayout(lineIds);
      setLayout(reconcile(layout));
    } else {
      const systemInfo = await monitoringServerHandler.getSystemInfo(lineIds);
      setSystems(reconcile(systemInfo));
    }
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
  const [activeTab, setActiveTab] = createSignal<string>("Errors");
  const [showScenario, setShowScenario] = createSignal<boolean>(false);
  const [workspaceSize, setWorkspaceSize] = createSignal<number>(60);
  // Server currently connected, shown in the toolbar.
  const [connectedServer, setConnectedServer] = createSignal<ServerInfo | null>(
    null,
  );

  createEffect(() => {
    if (connectState() === ConnectState.Disconnected) {
      setConnectedServer(null);
    }
  });

  const connectServer = async (ip: string, port: string) => {
    setConnectState(ConnectState.Connecting);
    try {
      await monitoringServerHandler.connect(ip, port);
      await commandServerHandler.connect(ip, port);
      // Connect all clients to the server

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
  };

  const cancelConnect = () => {
    monitoringServerHandler.cancelConnect();
    commandServerHandler.cancelConnect();
  };

  const disconnectServer = async () => {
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
    { label: "Errors", count: errorCount, countColor: "red" },
    {
      label: "Carriers",
      disabled: () => carrierCount() < 1,
      count: carrierCount,
      countColor: "gray",
    },
  ];

  // Leave a tab that became unavailable (e.g. no carrier left) instead of
  // showing an empty, disabled page.
  createEffect(() => {
    const current = tabTriggerMeta.find((tab) => tab.label === activeTab());
    if (current?.disabled?.()) {
      setActiveTab("Errors");
    }
  });

  const [topViewMode, setTopViewMode] = createSignal<boolean>(true);
  const [layout, setLayout] = createStore<Response_Layout_Line[]>([]);

  return (
    <Show when={showConnectPage()}>
      <Show
        when={lines.length > 0}
        fallback={
          <ConnectPage
            toaster={toaster}
            inputs={monitoringInputs}
            ipHistory={ipHistory()}
            changeIpHistory={setIpHistory}
            connectState={connectState()}
            onConnectServer={connectServer}
            onCancelConnect={cancelConnect}
            onDisconnectServer={disconnectServer}
          />
        }
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            "flex-direction": "column",
          }}
        >
          <MonitoringToolBar
            showScenario={showScenario()}
            onShowSceanrio={setShowScenario}
            topViewMode={topViewMode()}
            onTopViewModeChange={setTopViewMode}
            connectedServer={connectedServer() ?? undefined}
            lines={lines}
            onDisconnectServer={disconnectServer}
          />
          <div style={{ flex: "1", "min-height": "0" }}>
            <Splitter.Root
              orientation="horizontal"
              panels={[
                { id: "workspace", minSize: 30 },
                { id: "scenario", minSize: showScenario() ? 20 : 0 },
              ]}
              size={
                showScenario()
                  ? [workspaceSize(), 100 - workspaceSize()]
                  : [100, 0]
              }
              onResize={(details) => {
                if (showScenario()) setWorkspaceSize(details.size[0]);
              }}
              gap="0"
              width="100%"
              height="100%"
            >
              <Splitter.Panel
                id="workspace"
                borderWidth="0"
                borderRadius="0"
                padding="0"
              >
                <Show when={!topViewMode()} fallback={<></>}>
                  <MonitoringWorkspace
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
                    activeTab={activeTab()}
                    onTabChange={setActiveTab}
                    tabTriggerMeta={tabTriggerMeta}
                    systemErrors={systemErrors()}
                    carrierStates={carrierStates()}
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
                          controlMode?.toLowerCase() === "position"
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
                </Show>
              </Splitter.Panel>
              <Show when={showScenario()}>
                <Splitter.ResizeTrigger
                  id="workspace:scenario"
                  class={css({
                    background: "gray.1",
                    borderRadius: "0",
                    borderWidth: "0px",
                    minWidth: "0.5",
                  })}
                />
              </Show>
              <Splitter.Panel
                id="scenario"
                borderWidth="0"
                borderLeftWidth={showScenario() ? "1px" : "0"}
                borderRadius="0"
                padding="0"
              >
                {/* Kept mounted while hidden so the script is not lost. */}
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: showScenario() ? "block" : "none",
                  }}
                >
                  <ScenarioPage
                    lineConfig={lines}
                    commandWebsocket={commandServerHandler}
                    carrierStates={carrierStates()}
                  />
                </div>
              </Splitter.Panel>
            </Splitter.Root>
          </div>
        </div>
      </Show>
    </Show>
  );
}

export default Monitoring;
