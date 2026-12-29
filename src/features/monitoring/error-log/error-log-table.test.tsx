import { expect, test } from "vitest";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { ErrorLogEntry, updateErrorLog } from "./error-log";
import { ErrorLogTable } from "./error-log-table";

test("shows an error until it is cleared", () => {
  const time = new Date(2026, 11, 29, 14, 32, 10).getTime();
  const [log, setLog] = createSignal<ErrorLogEntry[]>([]);
  const root = document.createElement("div");
  const dispose = render(() => <ErrorLogTable errorLog={log()} />, root);
  const cells = () =>
    [...root.querySelectorAll("td")].map((cell) => cell.textContent);
  expect(root.textContent).toBe("No errors recorded.");

  const error = { location: "line1 · Driver 2", names: ["undervoltage"] };
  setLog((prev) => updateErrorLog(prev, [error], time));
  expect(cells()).toEqual([
    "2026-12-29 14:32:10",
    "Active",
    "line1 · Driver 2",
    "undervoltage",
  ]);

  setLog((prev) => updateErrorLog(prev, [], time + 1000));
  expect(cells().slice(0, 2)).toEqual([
    "2026-12-29 14:32:10",
    "2026-12-29 14:32:11",
  ]);
  dispose();
});

test("shows no time for an error from before the connection", () => {
  const error = { location: "line1 · Driver 2", names: ["undervoltage"] };
  const log = updateErrorLog([], [error], 1, true);
  const root = document.createElement("div");
  const dispose = render(() => <ErrorLogTable errorLog={log} />, root);
  expect(
    [...root.querySelectorAll("td")].map((cell) => cell.textContent),
  ).toEqual([
    "Error occurred before connecting to server",
    "Active",
    "line1 · Driver 2",
    "undervoltage",
  ]);
  dispose();
});
