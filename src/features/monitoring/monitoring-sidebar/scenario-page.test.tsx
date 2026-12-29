import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createSignal, For } from "solid-js";
import { createStore } from "solid-js/store";
import { render } from "solid-js/web";
import type { MmcCommandWebsocket } from "~/features/monitoring/websocket/mmc-command-websocket";
import type { LineConfig } from "~/pages/monitoring";
import type { CommandListProps } from "./scenario-page/script-list";
import {
  ScenarioPage,
  type ScenarioCommand,
  type ScenarioState,
} from "./scenario-page";

vi.mock("~/components/ui/toast.tsx", () => ({ toaster: { create: vi.fn() } }));
// jsdom has no layout to drag in, so a click adds the block instead.
vi.mock("./scenario-page/script-list", () => ({
  ScriptList: (props: CommandListProps) => (
    <For each={props.commandsList}>
      {(command) => (
        <button onClick={() => props.onDragEnd?.(1, 1, command)}>
          {command}
        </button>
      )}
    </For>
  ),
}));
// Every Wait block waits for carrier 7, which never reaches the state.
vi.mock("./scenario-page/scenario-script-block", () => ({
  ScenarioScriptBlock: (props: {
    command: ScenarioCommand;
    editDisabled: boolean;
  }) => {
    if (props.command.case === "wait") {
      const [, setCommand] = createStore(props.command);
      setCommand("value", "carrierId", 7);
    }
    return <p>{props.editDisabled ? "locked" : "editable"}</p>;
  },
}));

const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (element) => element.textContent === text,
  );
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let sent: string[];
let finishCommand: () => void;
let dispose: () => void;

beforeEach(() => {
  sent = [];
  const commandWebsocket = {
    runCommand: (request: { body: { value: { body: { case: string } } } }) => {
      sent.push(request.body.value.body.case);
      return new Promise<void>((resolve) => (finishCommand = resolve));
    },
  } as unknown as MmcCommandWebsocket;
  const lineConfig = [
    { id: 1, speed: 40, acceleration: 40 },
  ] as unknown as LineConfig[];
  const [state, setState] = createSignal<ScenarioState>("stopped");

  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => (
      <ScenarioPage
        commandWebsocket={commandWebsocket}
        lineConfig={lineConfig}
        carrierStates={[]}
        statePollCount={0}
        scenarioState={state()}
        onScenarioStateChange={setState}
      />
    ),
    root,
  );
});

afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

test("cannot start again until the running command has finished", async () => {
  button("move")!.click();
  button("push")!.click();
  button("Start")!.click();
  await vi.waitFor(() => expect(sent).toEqual(["move"]));

  button("Stop")!.click();
  expect(button("Stopping...")!.disabled).toBe(true);
  expect(document.querySelector("p")!.textContent).toBe("locked");
  button("Stopping...")!.click();

  finishCommand();
  await vi.waitFor(() => expect(button("Start")).toBeDefined());
  expect(sent).toEqual(["move"]);
  expect(document.querySelector("p")!.textContent).toBe("editable");

  button("Start")!.click();
  await vi.waitFor(() => expect(sent).toEqual(["move", "move"]));
});

test("stops while a Wait block without a time-out is waiting", async () => {
  button("CARRIER_STATE_MOVE_COMPLETED")!.click();
  button("Start")!.click();
  await wait(20);
  expect(button("Stop")).toBeDefined();

  button("Stop")!.click();
  await vi.waitFor(() => expect(button("Start")).toBeDefined());
});
