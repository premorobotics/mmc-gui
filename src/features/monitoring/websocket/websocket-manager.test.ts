import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FakeWebSocket } from "~/test/fake-websocket";
import { ErrorKind, WebsocketManager } from "./websocket-manager";

const TIMEOUT = 1000;
const request = new Uint8Array([0]);

let manager: WebsocketManager;

const connect = async () => {
  const connected = manager.connect("127.0.0.1", "9000");
  FakeWebSocket.latest.accept();
  await connected;
  return FakeWebSocket.latest;
};

/** Sends a request and returns the first byte of its response. */
const send = async () =>
  new Uint8Array(await manager.send(request, TIMEOUT))[0];

const expectNextRequestToWork = async (socket: FakeWebSocket) => {
  const response = send();
  socket.respond(new Uint8Array([7]));
  expect(await response).toBe(7);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  manager = new WebsocketManager();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("fails after the timeout and accepts the next request", async () => {
  const socket = await connect();
  const onError = vi.fn();
  const response = send().catch(onError);

  await vi.advanceTimersByTimeAsync(TIMEOUT - 1);
  expect(onError).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await response;
  expect(onError.mock.calls[0][0].message).toBe(ErrorKind.RequestTimeout);

  await expectNextRequestToWork(socket);
});

test("rejects a second request while one is pending", async () => {
  const socket = await connect();
  const first = send();

  await expect(send()).rejects.toThrow(ErrorKind.CommandConflicted);
  expect(socket.sent).toHaveLength(1);

  socket.respond(new Uint8Array([1]));
  expect(await first).toBe(1);
});

test("ignores a late response that arrives before the next request", async () => {
  const socket = await connect();
  const timedOut = expect(send()).rejects.toThrow(ErrorKind.RequestTimeout);
  await vi.advanceTimersByTimeAsync(TIMEOUT);
  await timedOut;

  socket.respond(new Uint8Array([1]));
  await expectNextRequestToWork(socket);
});

// Known bug: responses have no request ID, so they cannot be told apart.
// Remove `.fails` once a late response is ignored.
test.fails(
  "ignores a late response that arrives during the next request",
  async () => {
    const socket = await connect();
    const timedOut = expect(send()).rejects.toThrow(ErrorKind.RequestTimeout);
    await vi.advanceTimersByTimeAsync(TIMEOUT);
    await timedOut;

    const second = send();
    socket.respond(new Uint8Array([1])); // Late response of the first request
    socket.respond(new Uint8Array([2]));
    expect(await second).toBe(2);
  },
);

test("fails the pending request at once when the connection is lost", async () => {
  const socket = await connect();
  const response = expect(send()).rejects.toThrow(ErrorKind.Disconnected);
  socket.drop();
  // No timer is advanced, so this does not wait for the timeout.
  await response;
  expect(manager.isOpen()).toBe(false);
});

test("works again after reconnecting", async () => {
  const oldSocket = await connect();
  const pending = expect(send()).rejects.toThrow(ErrorKind.Disconnected);
  oldSocket.drop();
  await pending;
  await expect(send()).rejects.toThrow(ErrorKind.Disconnected);

  const newSocket = await connect();
  expect(newSocket).not.toBe(oldSocket);
  await expectNextRequestToWork(newSocket);
});
