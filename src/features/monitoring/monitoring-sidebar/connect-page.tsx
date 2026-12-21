import { Text } from "~/components/ui/text";
import {
  MonitoringInputs,
  detectedServer,
  setDetectedServer,
} from "~/stores/monitoring";
import { IpAddress, IpHistory } from "./ip-history";
import { createEffect, onCleanup, Setter } from "solid-js";
import { Button } from "~/components/ui/button";
import { Show } from "solid-js";
import { CreateToasterReturn } from "@ark-ui/solid";
import { css } from "styled-system/css";
import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { MonitoringWebsocket } from "~/features/monitoring/websocket/monitoring-websocket";
import { CloseButton } from "~/components/ui/close-button";
import { IconPlugConnectedX } from "@tabler/icons-solidjs";

export type ConnectPageProps = {
  connectState: ConnectState;
  onDisconnectServer?: (ip?: string, port?: string) => void;
  onConnectServer?: (ip: string, port: string) => void;
  onCancelConnect: () => void;
  ipHistory: IpAddress[];
  changeIpHistory: Setter<IpAddress[]>;
  toaster: CreateToasterReturn;
  inputs: MonitoringInputs;
};

export enum ConnectState {
  Connecting,
  Connected,
  Disconnecting,
  Disconnected,
}

export const ConnectPage = (props: ConnectPageProps) => {
  const ip = () => {
    return props.inputs.get("IP")![0]();
  };
  const setIp = (newIp: string) => {
    return props.inputs.get("IP")![1](newIp);
  };

  const port = () => {
    return props.inputs.get("port")![0]();
  };
  const setPort = (newPort: string) => {
    return props.inputs.get("port")![1](newPort);
  };

  const [connectingTimeout, setConnectingTimeout] =
    createSignal<boolean>(false);

  createEffect(() => {
    if (props.connectState !== ConnectState.Connecting) {
      setConnectingTimeout(false);
      return;
    }
    const id = setTimeout(() => setConnectingTimeout(true), 3000);
    onCleanup(() => clearTimeout(id));
  });

  const toaster = props.toaster;

  const connectOnEnter = (e: KeyboardEvent) => {
    if (
      e.key === "Enter" &&
      props.connectState === ConnectState.Disconnected &&
      ip().trim() !== "" &&
      port().trim() !== ""
    ) {
      e.preventDefault();
      props.onConnectServer?.(ip().trim(), port().trim());
    }
  };
  const inputsLocked = () => props.connectState !== ConnectState.Disconnected;

  const [isDetecting, setIsDetecting] = createSignal<boolean>(false);

  const scanIpaddrs = async (ipAddrs: string[]): Promise<void> => {
    const findCommands = ipAddrs.map((addr) => findServer(addr));
    await Promise.allSettled(findCommands);
    return Promise.resolve();
  };

  const findServer = async (ipAddr: string): Promise<void> => {
    const port = "443";
    const handler = new MonitoringWebsocket();

    try {
      await handler.connect(ipAddr, port);
      if (handler.isOpen()) {
        const serverName = await handler.getServerName();
        const result = {
          ip: ipAddr,
          port: port,
          name: serverName ?? undefined,
        };
        setDetectedServer((prev) => [...prev, result]);
      }
    } catch {
      return Promise.resolve();
    } finally {
      if (handler.isOpen()) {
        await handler.disconnect();
      }
      return Promise.resolve();
    }
  };

  async function timer(ms: number): Promise<NodeJS.Timeout> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  async function delay(ms: number) {
    const timeout = await timer(ms);
    clearTimeout(timeout);
    return Promise.resolve();
  }

  return (
    <div
      class={css({
        width: "100%",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        background: "gray.1",
      })}
    >
      <div style={{ width: "100%", "max-width": "72rem" }}>
        <div
          class={css({
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            marginBottom: "1rem",
            color: "fg.muted",
          })}
        >
          <IconPlugConnectedX size={32} stroke="1.5" />
          <div>
            <Text textStyle="xl" fontWeight="bold" color="fg.default">
              {props.connectState === ConnectState.Connecting
                ? "Connecting to server..."
                : "Connect to an MMC server"}
            </Text>
            <Text textStyle="sm" color="fg.muted">
              Lines, drivers, axes and carriers appear here once connected.
            </Text>
          </div>
        </div>
        <div
          class={css({
            height: "20rem",
            borderWidth: "1px",
            borderRadius: "0.75rem",
            padding: "1rem",
            background: "gray.2",
          })}
        >
          <div
            style={{
              display: "flex",
              height: `calc(100% - 1rem)`,
            }}
          >
            {/* Connect Area */}
            <div
              style={{
                height: "100%",
                width: "33.3%",
                "border-right-width": "2px",
                padding: "0em 1em 0em 0em",
              }}
            >
              <form
                style={{ width: "100%", height: "100%" }}
                onSubmit={(e) => {
                  e.preventDefault();
                }}
              >
                <Text
                  textStyle="lg"
                  fontWeight="bold"
                  width={`calc(100% - 1rem)`}
                >
                  Server address
                </Text>
                <div style={{ display: "flex", "margin-top": "1rem" }}>
                  <Text textStyle="sm" style={{ width: "50%" }}>
                    IP
                  </Text>
                  <Text textStyle="sm" style={{ width: "50%" }}>
                    Port
                  </Text>
                </div>
                <div style={{ display: "flex" }}>
                  <input
                    name="IP"
                    placeholder="e.g. 192.168.0.10"
                    disabled={inputsLocked()}
                    onKeyDown={connectOnEnter}
                    value={ip()}
                    onInput={(e) => {
                      if (typeof e.target.value === "string") {
                        setIp(e.target.value);
                      }
                    }}
                    type="text"
                    class={css({
                      backgroundColor: "gray.3",
                      _disabled: { opacity: 0.6, cursor: "not-allowed" },
                    })}
                    style={{
                      width: `calc(50% - 1rem)`,
                      padding: "0.2em 0.5em 0.2em 0.5em",
                      "margin-right": "1rem",
                      border: "none",
                      outline: "none",
                      "white-space": "nowrap",
                      overflow: "hidden",
                      display: "block",
                      "text-overflow": "ellipsis",
                      "border-radius": "0.5em",
                    }}
                  />
                  <input
                    name="port"
                    placeholder="e.g. 443"
                    disabled={inputsLocked()}
                    onKeyDown={connectOnEnter}
                    value={port()}
                    onInput={(e) => {
                      if (typeof e.target.value === "string") {
                        setPort(e.target.value);
                      }
                    }}
                    class={css({
                      backgroundColor: "gray.3",
                      _disabled: { opacity: 0.6, cursor: "not-allowed" },
                    })}
                    style={{
                      width: "50%",
                      padding: "0.2em 0.5em 0.2em 0.5em",
                      border: "none",
                      outline: "none",
                      "white-space": "nowrap",
                      overflow: "hidden",
                      display: "block",
                      "text-overflow": "ellipsis",
                      "border-radius": "0.5em",
                    }}
                  />
                </div>
                <Button
                  type="button"
                  disabled={
                    props.connectState === ConnectState.Disconnected &&
                    (ip().trim() === "" || port().trim() === "")
                  }
                  marginTop="1.5em"
                  variant={
                    props.connectState === ConnectState.Connecting
                      ? "outline"
                      : "solid"
                  }
                  loading={
                    props.connectState === ConnectState.Disconnecting
                      ? true
                      : props.connectState === ConnectState.Connecting
                        ? true
                        : false
                  }
                  loadingText={
                    props.connectState === ConnectState.Disconnecting
                      ? "Disconnecting"
                      : props.connectState === ConnectState.Connecting
                        ? "Connecting"
                        : false
                  }
                  onClick={async () => {
                    switch (props.connectState as ConnectState) {
                      case ConnectState.Connected:
                      case ConnectState.Connecting:
                        props.onDisconnectServer?.();
                        break;
                      case ConnectState.Disconnected:
                        props.onConnectServer?.(ip().trim(), port().trim());
                    }
                  }}
                  style={{ width: "100% " }}
                >
                  {props.connectState === ConnectState.Disconnected
                    ? "Connect"
                    : props.connectState === ConnectState.Connected
                      ? "Disconnect"
                      : ""}
                </Button>
                <Text textStyle="xs" color="fg.subtle" marginTop="0.5rem">
                  {props.connectState === ConnectState.Disconnected
                    ? "Enter the server address and press Enter, or pick a server from Scan / Recent."
                    : props.connectState === ConnectState.Connected
                      ? "Disconnect to change the server address."
                      : ""}
                </Text>
                <Show
                  when={
                    props.connectState === ConnectState.Connecting &&
                    connectingTimeout()
                  }
                >
                  <div
                    style={{
                      display: "flex",
                      "justify-content": "right",
                      "align-items": "center",
                    }}
                  >
                    <Text fontSize="xs" padding={"0"} color="red.a10">
                      Too long? Click to cancel
                    </Text>
                    <CloseButton
                      variant="plain"
                      padding="0"
                      size="2xs"
                      onClick={props.onCancelConnect}
                    ></CloseButton>
                  </div>
                </Show>
              </form>
            </div>

            <div
              style={{
                width: "33.3%",
                height: "100%",
                "border-right-width": "2px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: "100%",
                  padding: "1em",
                  height: "3em",
                  "align-items": "center",
                }}
              >
                <Text width={`calc(100% - 3em)`} fontWeight={"bold"}>
                  {"Scan Server"}
                </Text>
                <Button
                  size="xs"
                  loading={isDetecting()}
                  variant="outline"
                  onClick={async () => {
                    setIsDetecting(true);
                    try {
                      setDetectedServer([]);
                      const searchedIps =
                        await invoke<string[]>("get_server_addrs");
                      if (searchedIps.length > 0) {
                        await scanIpaddrs(searchedIps);
                      }
                      setIsDetecting(false);
                    } catch {
                      setIsDetecting(false);
                    }
                  }}
                >
                  {"Scan"}
                </Button>
              </div>
              <Show
                when={detectedServer().length > 0}
                fallback={
                  <div
                    style={{ "padding-left": "1em", "padding-right": "1em" }}
                  >
                    <Text textStyle="sm" color="fg.muted">
                      {isDetecting()
                        ? "Searching the local network..."
                        : "No servers found yet. Press Scan to search the local network (port 443)."}
                    </Text>
                    <Text textStyle="xs" color="fg.subtle" marginTop="0.25rem">
                      Click a found server to connect.
                    </Text>
                  </div>
                }
              >
                <div style={{ width: "100%", height: `calc(100% - 2em)` }}>
                  <IpHistory
                    ipHistory={detectedServer()}
                    onDeleteIp={(ipIndex: number) => {
                      setDetectedServer((prev) =>
                        prev.filter((_, i) => i !== ipIndex),
                      );
                    }}
                    onConnectServer={async (index: number) => {
                      const newIp = detectedServer()[index].ip;
                      const newPort = detectedServer()[index].port;
                      if (props.connectState === ConnectState.Connecting) {
                        toaster.create({
                          title: "Already Connecting",
                          description:
                            newIp === ip() && newPort === port()
                              ? "Already connecting to server."
                              : "Already connecting to other server.",
                          type: "error",
                        });
                        return;
                      }
                      if (props.connectState === ConnectState.Connected) {
                        if (newIp === ip() && newPort === port()) {
                          toaster.create({
                            title: "Connected Server",
                            description: "This server is already connected.",
                            type: "error",
                          });
                          return;
                        }

                        props.onDisconnectServer?.();
                        while (props.connectState === ConnectState.Connected) {
                          await delay(1);
                        }
                      }

                      setIp(newIp);
                      setPort(newPort);
                      props.onConnectServer?.(ip(), port());
                    }}
                  />
                </div>
              </Show>
            </div>
            {/* IP History Area */}
            <div
              style={{
                width: "33.3%",
                height: `100%`,
              }}
            >
              <Text
                style={{
                  "font-weight": "bold",
                  height: "2em",
                  "margin-top": "1em",
                  "margin-left": "1em",
                }}
              >
                {"Recent"}
              </Text>
              <Show
                when={props.ipHistory.length > 0}
                fallback={
                  <div style={{ "padding-left": "1em" }}>
                    <Text textStyle="sm" color="fg.muted">
                      No recent connections.
                    </Text>
                  </div>
                }
              >
                <div style={{ width: "100%", height: `calc(100% - 2em)` }}>
                  <IpHistory
                    ipHistory={props.ipHistory}
                    onDeleteIp={(ipIndex: number) => {
                      props.changeIpHistory([
                        ...props.ipHistory.filter((_, i) => i !== ipIndex),
                      ]);
                    }}
                    onConnectServer={async (index: number) => {
                      const newIp = props.ipHistory[index].ip;
                      const newPort = props.ipHistory[index].port;
                      if (props.connectState === ConnectState.Connecting) {
                        toaster.create({
                          title: "Already Connecting",
                          description:
                            newIp === ip() && newPort === port()
                              ? "Already connecting to server."
                              : "Already connecting to other server.",
                          type: "error",
                        });
                        return;
                      }

                      if (props.connectState === ConnectState.Connected) {
                        if (newIp === ip() && newPort === port()) {
                          toaster.create({
                            title: "Connected Server",
                            description: "This server is already connected.",
                            type: "error",
                          });
                          return;
                        }

                        props.onDisconnectServer?.();
                        while (props.connectState === ConnectState.Connected) {
                          await delay(1);
                        }
                      }

                      setIp(newIp);
                      setPort(newPort);
                      props.onConnectServer?.(ip(), port());
                    }}
                  />
                </div>
              </Show>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
