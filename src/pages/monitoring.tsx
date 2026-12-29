import { createSignal, onMount, onCleanup, createEffect, on } from "solid-js";
import * as Splitter from "../components/ui/splitter.tsx";
import { css } from "styled-system/css/css";
import { Show } from "solid-js/web";
import {
  errorLog,
  errorLogServer,
  ipHistory,
  monitoringInputs,
  setDetectedServer,
  setErrorLog,
  setErrorLogServer,
  setIpHistory,
} from "~/stores/monitoring.ts";
import { createStore } from "solid-js/store";
import { IpAddress } from "~/features/monitoring/monitoring-sidebar/ip-history.tsx";
import {
  ConnectState,
  ConnectPage,
} from "../features/monitoring/monitoring-sidebar/connect-page.tsx";
import { SendingCommand } from "../features/monitoring/system/system.tsx";
import { Response_Line } from "~/proto/mmc/info_pb.ts";
import {
  disconnectErrorLog,
  findActiveErrors,
  updateErrorLog,
} from "~/features/monitoring/error-log/error-log.ts";
import { reconcile } from "solid-js/store";
import { CarrierState } from "../features/monitoring/monitoring-sidebar/carrier-page.tsx";
import { load } from "@tauri-apps/plugin-store";
import { toaster } from "~/components/ui/toast.tsx";
import { Control } from "~/proto/mmc/control_pb.ts";
import { MonitoringWebsocket } from "~/features/monitoring/websocket/monitoring-websocket.ts";
import { MmcCommandWebsocket } from "~/features/monitoring/websocket/mmc-command-websocket.ts";
import { Response_TrackConfig_Line } from "~/proto/mmc/core_pb.ts";
import { WebSocketError } from "~/features/monitoring/websocket/websocket-manager.ts";
import {
  ScenarioPage,
  type ScenarioState,
} from "~/features/monitoring/monitoring-sidebar/scenario-page.tsx";
import { MonitoringWorkspace } from "~/features/monitoring/monitoring-workspace.tsx";
import { MonitoringToolBar } from "~/features/monitoring/monitoring-tool-bar.tsx";
import { Response_Track_Line } from "~/proto/mmc/layout_pb.ts";
import { toErrorMessage } from "~/utils/to-error-message.ts";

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
  const [statePollCount, setStatePollCount] = createSignal<number>(0);

  const [connectState, setConnectState] = createSignal<ConnectState>(
    ConnectState.Disconnected,
  );

  const commandServerHandler = new MmcCommandWebsocket();
  // A socket rejects new requests while a command is running, so the emergency
  // stop needs its own socket.
  const emergencyStopHandler = new MmcCommandWebsocket();
  const monitoringServerHandler = new MonitoringWebsocket();

  const disconnectAll = () =>
    Promise.allSettled(
      [monitoringServerHandler, commandServerHandler, emergencyStopHandler]
        .filter((handler) => handler.isOpen())
        .map((handler) => handler.disconnect()),
    );

  onCleanup(async () => {
    if (lines.length > 0) {
      await disconnectAll();
      setErrorLog(disconnectErrorLog);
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
              await disconnectAll();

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

  // Errors of the first poll were there before the connection.
  let isFirstPoll = true;

  const getSystemInfo = async (lineIds: number[]): Promise<void> => {
    const systemInfo = await monitoringServerHandler.getSystemInfo(lineIds);
    setSystems(reconcile(systemInfo));
    // No lines are left when the user disconnected during the request.
    if (lines.length > 0) {
      const activeErrors = findActiveErrors(lines, systemInfo);
      setErrorLog((log) =>
        updateErrorLog(log, activeErrors, Date.now(), isFirstPoll),
      );
      isFirstPoll = false;
    }
    setStatePollCount((prev) => prev + 1);
    if (topViewMode()) {
      const layout = await monitoringServerHandler.getLayout(lineIds);
      setLayout(reconcile(layout));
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
  const [scenarioState, setScenarioState] =
    createSignal<ScenarioState>("stopped");
  // Only a running scenario can leave `stopping`, so others must not enter it.
  const stopScenario = () =>
    setScenarioState((state) => (state === "running" ? "stopping" : state));
  const [workspaceSize, setWorkspaceSize] = createSignal<number>(60);
  // Server currently connected, shown in the toolbar.
  const [connectedServer, setConnectedServer] = createSignal<ServerInfo | null>(
    null,
  );

  createEffect(() => {
    if (connectState() === ConnectState.Disconnected) {
      setConnectedServer(null);
      setErrorLog(disconnectErrorLog);
      stopScenario();
    }
  });

  const connectServer = async (ip: string, port: string) => {
    setConnectState(ConnectState.Connecting);
    try {
      await monitoringServerHandler.connect(ip, port);
      await commandServerHandler.connect(ip, port);
      await emergencyStopHandler.connect(ip, port);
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
      // Line names can be the same on another server, so do not mix the logs.
      const address = `${ip}:${port}`;
      if (errorLogServer() !== address) {
        setErrorLog([]);
        setErrorLogServer(address);
      }
      // Do not draw the layout of the previous server
      setLayout([]);
      isFirstPoll = true;
      setLines(serverResponse);
      setConnectState(ConnectState.Connected);
    } catch (error) {
      // Some sockets may already be open.
      await disconnectAll();
      if (error instanceof WebSocketError.ConnectError) {
        deleteIpHistory(ip, port);
      }
      const errorMessage = toErrorMessage(error);
      if (errorMessage) {
        toaster.create({
          title: errorMessage.name,
          description: errorMessage.description,
          type: "error",
        });
        setConnectState(ConnectState.Disconnected);
      }
    }
  };

  const cancelConnect = () => {
    monitoringServerHandler.cancelConnect();
    commandServerHandler.cancelConnect();
    emergencyStopHandler.cancelConnect();
  };

  const disconnectServer = async () => {
    setSystems([]);
    setLines([]);
    try {
      await disconnectAll();
    } catch (e) {
      // Error on disconnect will be shown into log only.
      console.error(e);
    }
    setConnectState(ConnectState.Disconnected);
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

  const errorCount = (): number =>
    findActiveErrors(lines, systems).reduce(
      (count, { names }) => count + names.length,
      0,
    );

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
        await store.set("ipHistory", ipHistory());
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

  const [topViewMode, setTopViewMode] = createSignal<boolean>(false);
  const [layout, setLayout] = createStore<Response_Track_Line[]>([]);

  // The server reports this, so it is also right after a reconnect or when
  // another client stopped the lines.
  const isStopped = () =>
    systems.some((system) =>
      system.driverState.some((driver) => driver.stopped),
    );
  const [isStopping, setIsStopping] = createSignal<boolean>(false);

  const emergencyStop = async () => {
    // Must come first, so the scenario cannot send another command.
    stopScenario();
    // The previous press is already sent and still being processed.
    if (isStopping()) return;
    setIsStopping(true);
    try {
      await emergencyStopHandler.emergencyStop(lines.map((line) => line.id));
    } catch (e) {
      toaster.create({
        title: "Emergency Stop Failed",
        description: toErrorMessage(e)?.description ?? String(e),
        type: "error",
      });
    } finally {
      setIsStopping(false);
    }
  };

  // Not sent through `emergencyStopHandler`, which must stay free for stopping.
  const resume = async () => {
    try {
      await commandServerHandler.resume(lines.map((line) => line.id));
    } catch (e) {
      toaster.create({
        title: "Resume Failed",
        description: toErrorMessage(e)?.description ?? String(e),
        type: "error",
      });
    }
  };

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
            isStopped={isStopped() && !isStopping()}
            onEmergencyStop={emergencyStop}
            onResume={resume}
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
                <MonitoringWorkspace
                  lines={lines}
                  topViewMode={topViewMode()}
                  layout={layout}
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
                      if (params.clearError) {
                        await commandServerHandler.clearError(lineId);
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
                  errorLog={errorLog()}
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
                    statePollCount={statePollCount()}
                    scenarioState={scenarioState()}
                    onScenarioStateChange={setScenarioState}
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
