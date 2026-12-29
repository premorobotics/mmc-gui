import { expect, test } from "vitest";
import { create } from "@bufbuild/protobuf";
import { Response_LineSchema } from "~/proto/mmc/info_pb";
import {
  disconnectErrorLog,
  findActiveErrors,
  MAX_ERROR_LOG_ENTRIES,
  updateErrorLog,
} from "./error-log";

const driver = (...names: string[]) => ({
  location: "line1 · Driver 2",
  names,
});
const axis = (...names: string[]) => ({ location: "line1 · Axis 3", names });

test("finds the active errors with the line name", () => {
  const system = create(Response_LineSchema, {
    id: 7,
    driverErrors: [{ id: 1 }, { id: 2, undervoltage: true }],
    axisErrors: [{ id: 3, overcurrent: true }],
  });
  expect(findActiveErrors([{ id: 7, name: "line1" }], [system])).toEqual([
    driver("undervoltage"),
    axis("overcurrent"),
  ]);
  expect(findActiveErrors([], [system])).toEqual([]);
});

test("clears an entry only when all errors of its location are gone", () => {
  let log = updateErrorLog([], [driver("undervoltage")], 1);
  log = updateErrorLog(log, [driver("undervoltage", "commErrorPrev")], 2);
  log = updateErrorLog(log, [driver("commErrorPrev")], 3);
  const entry = {
    ...driver("undervoltage", "commErrorPrev"),
    occurredAt: 1,
  };
  expect(log).toEqual([entry]);
  expect(updateErrorLog(log, [], 4)).toEqual([{ ...entry, clearedAt: 4 }]);
});

test("adds a new entry when an error comes back", () => {
  let log = updateErrorLog([], [axis("overcurrent")], 1);
  log = updateErrorLog(log, [], 2);
  log = updateErrorLog(log, [axis("overcurrent")], 3);
  expect(log).toEqual([
    { ...axis("overcurrent"), occurredAt: 3 },
    { ...axis("overcurrent"), occurredAt: 1, clearedAt: 2 },
  ]);
});

test("returns the same log when nothing changed", () => {
  const log = updateErrorLog([], [axis("overcurrent")], 1);
  expect(updateErrorLog(log, [axis("overcurrent")], 2)).toBe(log);
});

test("keeps active entries above newer cleared ones", () => {
  let log = updateErrorLog([], [driver("undervoltage")], 1);
  log = updateErrorLog(log, [driver("undervoltage"), axis("overcurrent")], 2);
  log = updateErrorLog(log, [driver("undervoltage")], 3);
  expect(log.map(({ location }) => location)).toEqual([
    "line1 · Driver 2",
    "line1 · Axis 3",
  ]);
});

test("drops the oldest cleared entries but never an active one", () => {
  let log = updateErrorLog([], [driver("undervoltage")], 0);
  for (let i = 1; i <= MAX_ERROR_LOG_ENTRIES; i++) {
    log = updateErrorLog(
      log,
      [driver("undervoltage"), axis("overcurrent")],
      i * 2,
    );
    log = updateErrorLog(log, [driver("undervoltage")], i * 2 + 1);
  }
  expect(log).toHaveLength(MAX_ERROR_LOG_ENTRIES);
  expect(log[0].occurredAt).toBe(0);
  expect(log.at(-1)?.occurredAt).toBe(4);
});

test("does not record a cleared time when the connection is lost", () => {
  const log = updateErrorLog([], [axis("overcurrent")], 1);
  const disconnected = disconnectErrorLog(log);
  expect(disconnected).toEqual([
    { ...axis("overcurrent"), occurredAt: 1, disconnected: true },
  ]);
  // The error is still there after a reconnect.
  expect(updateErrorLog(disconnected, [axis("overcurrent")], 5)).toHaveLength(
    2,
  );
});

test("logs a new error apart from one that is older than the connection", () => {
  const old = {
    ...driver("undervoltage"),
    occurredAt: 1,
    occurredBeforeConnection: true,
  };
  let log = updateErrorLog([], [driver("undervoltage")], 1, true);
  expect(log).toEqual([old]);
  expect(updateErrorLog(log, [driver("undervoltage")], 2)).toBe(log);

  const both = [driver("undervoltage", "commErrorPrev")];
  log = updateErrorLog(log, both, 3);
  const added = { ...driver("commErrorPrev"), occurredAt: 3 };
  expect(log).toEqual([added, old]);
  expect(updateErrorLog(log, both, 4)).toBe(log);

  expect(updateErrorLog(log, [], 5)).toEqual([
    { ...added, clearedAt: 5 },
    { ...old, clearedAt: 5 },
  ]);
});
