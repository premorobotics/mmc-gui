import { beforeEach, afterEach, expect, test, vi } from "vitest";
import { render } from "solid-js/web";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { RequestSchema, ResponseSchema } from "~/proto/mmc_pb";
import { Response_Command_Status } from "~/proto/mmc/info_pb";
import { errorLog, monitoringInputs } from "~/stores/monitoring";
import type { ScenarioState } from "~/features/monitoring/monitoring-sidebar/scenario-page.tsx";
import Monitoring from "./monitoring";

const server = vi.hoisted(() => ({
  stopped: false,
  overcurrent: false,
  down: false,
  // Commands received, in order.
  commands: [] as string[],
}));

vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => ({
    get: async () => undefined,
    set: async () => {},
    save: async () => {},
  }),
}));

// Only the status polling is faked. Commands use the real socket code.
vi.mock("~/features/monitoring/websocket/monitoring-websocket.ts", () => ({
  MonitoringWebsocket: class {
    open = false;
    connect = async () => void (this.open = true);
    disconnect = async () => void (this.open = false);
    cancelConnect = () => {};
    isOpen = () => this.open;
    getServerName = async () => "test";
    getLineConfig = async () => [
      { id: 1, name: "line1", axes: 0, drivers: [] },
      { id: 2, name: "line2", axes: 0, drivers: [] },
    ];
    getSystemInfo = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (!this.open || server.down) throw new Error("closed");
      return [1, 2].map((id) => ({
        id,
        axisState: [],
        axisErrors: [{ id: 3, overcurrent: id === 2 && server.overcurrent }],
        driverState: [{ id: 1, stopped: server.stopped }],
        driverErrors: [],
        carrierState: [],
      }));
    };
  },
}));

// Loading every icon takes over 10 seconds.
vi.mock("@tabler/icons-solidjs", () => ({
  IconChevronDown: () => null,
  IconPlugConnectedX: () => null,
  IconScript: () => null,
  IconX: () => null,
}));
vi.mock("~/features/monitoring/system/legend.tsx", () => ({
  Legend: () => null,
}));
vi.mock("lucide-solid", () => ({
  CheckCircleIcon: () => null,
  CircleAlertIcon: () => null,
  CircleXIcon: () => null,
  XIcon: () => null,
}));

// Stand-ins with only the buttons these tests need.
vi.mock("~/features/monitoring/monitoring-workspace.tsx", () => ({
  MonitoringWorkspace: (props: {
    onLineCommands: (params: object) => Promise<void>;
  }) => (
    <button
      onClick={() =>
        void props.onLineCommands({ lineIndex: 0, clearError: true })
      }
    >
      Clear Error
    </button>
  ),
}));
vi.mock("~/features/monitoring/monitoring-sidebar/scenario-page.tsx", () => ({
  ScenarioPage: (props: {
    scenarioState: ScenarioState;
    onScenarioStateChange: (state: ScenarioState) => void;
  }) => (
    <button onClick={() => props.onScenarioStateChange("running")}>
      {`Scenario ${props.scenarioState}`}
    </button>
  ),
}));

/** Accepts every command. Only stop and resume complete, others keep running. */
class FakeWebSocket {
  static OPEN = 1;
  readyState = 0;
  onopen?: () => void;
  onmessage?: (event: { data: ArrayBuffer }) => void;
  onclose?: (event: { wasClean: boolean }) => void;

  constructor() {
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    });
  }

  send(buffer: Uint8Array) {
    const request = fromBinary(RequestSchema, new Uint8Array(buffer)).body;
    let body;
    if (request.case === "command") {
      const command = request.value.body;
      if (command.case === "removeCommand") {
        body = {
          case: "command" as const,
          value: {
            body: {
              case: "removedId" as const,
              value: command.value.command!,
            },
          },
        };
      } else {
        const isStop = command.case === "stop";
        const isResume = command.case === "resume";
        if (isStop || isResume) {
          expect(command.value.lines).toEqual([1, 2]);
          server.stopped = isStop;
        }
        server.commands.push(command.case!);
        body = {
          case: "command" as const,
          value: {
            body: { case: "id" as const, value: isStop || isResume ? 1 : 2 },
          },
        };
      }
    } else if (
      request.case === "info" &&
      request.value.body.case === "command"
    ) {
      const id = request.value.body.value.id;
      // A stop removes the running command from the server.
      const items =
        id === 2 && server.stopped
          ? []
          : [
              {
                id,
                status:
                  id === 1
                    ? Response_Command_Status.COMMAND_STATUS_COMPLETED
                    : Response_Command_Status.COMMAND_STATUS_PROGRESSING,
              },
            ];
      body = {
        case: "info" as const,
        value: { body: { case: "command" as const, value: { items } } },
      };
    }
    const data = toBinary(ResponseSchema, create(ResponseSchema, { body }));
    setTimeout(() => this.onmessage?.({ data: data.slice().buffer }), 2);
  }

  close() {
    this.readyState = 3;
    setTimeout(() => this.onclose?.({ wasClean: true }));
  }
}

const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === text,
  );
const click = async (text: string) => {
  await vi.waitFor(() => expect(button(text), text).toBeDefined());
  button(text)!.click();
};
const count = (command: string) =>
  server.commands.filter((sent) => sent === command).length;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let dispose: () => void;

beforeEach(async () => {
  server.stopped = false;
  server.overcurrent = false;
  server.down = false;
  server.commands = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  // jsdom has no ResizeObserver, and the splitter needs it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(() => <Monitoring />, root);
  await vi.waitFor(() => expect(monitoringInputs.has("port")).toBe(true));
  monitoringInputs.get("IP")![1]("127.0.0.1");
  monitoringInputs.get("port")![1]("9000");
  await click("Connect");
  await vi.waitFor(() => expect(button("Emergency stop")).toBeDefined());
});

afterEach(async () => {
  dispose();
  await wait(20);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

test("sends the emergency stop while another command is running", async () => {
  await click("Clear Error");
  await vi.waitFor(() => expect(count("clearErrors")).toBe(1));
  await wait(30);

  await click("Emergency stop");
  await vi.waitFor(() => expect(count("stop")).toBe(1));
});

test("stops the scenario even when sending the stop fails", async () => {
  await click("Scenario stopped");
  expect(button("Scenario running")).toBeDefined();
  vi.spyOn(FakeWebSocket.prototype, "send").mockImplementationOnce(() => {
    throw new Error("send failed");
  });

  await click("Emergency stop");
  expect(button("Scenario stopping")).toBeDefined();
});

test("can still start a scenario after an emergency stop without one", async () => {
  await click("Emergency stop");
  await vi.waitFor(() => expect(count("stop")).toBe(1));
  expect(button("Scenario stopped")).toBeDefined();
});

test("never resumes when the emergency stop is pressed repeatedly", async () => {
  for (let i = 0; i < 5; i++) {
    await click("Emergency stop");
    await wait(30);
  }
  expect(count("stop")).toBeGreaterThan(1);
  expect(count("resume")).toBe(0);
});

test("resumes only after a confirmation", async () => {
  expect(button("Resume")).toBeUndefined();
  await click("Emergency stop");

  await click("Resume");
  expect(count("resume")).toBe(0);
  await click("Resume all lines");
  await vi.waitFor(() => expect(count("resume")).toBe(1));
  await vi.waitFor(() => expect(button("Resume")).toBeUndefined());
});

test("logs errors while connected and when the connection is lost", async () => {
  server.overcurrent = true;
  await vi.waitFor(() => expect(errorLog()).toHaveLength(1));
  expect(errorLog()[0].location).toBe("line2 · Axis 3");

  server.overcurrent = false;
  await vi.waitFor(() => expect(errorLog()[0].clearedAt).toBeDefined());

  server.overcurrent = true;
  await vi.waitFor(() => expect(errorLog()).toHaveLength(2));
  server.down = true;
  await vi.waitFor(() => expect(errorLog()[0].disconnected).toBe(true));
  expect(errorLog()[0].clearedAt).toBeUndefined();
  expect(errorLog()[0].occurredBeforeConnection).toBeUndefined();

  server.down = false;
  await click("Connect");
  await vi.waitFor(() => expect(errorLog()).toHaveLength(3));
  expect(errorLog()[0].occurredBeforeConnection).toBe(true);
});
