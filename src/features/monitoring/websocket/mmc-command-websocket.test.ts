import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  create,
  fromBinary,
  toBinary,
  type MessageInitShape,
} from "@bufbuild/protobuf";
import { RequestSchema, ResponseSchema } from "~/proto/mmc_pb";
import {
  Response_Command_Error,
  Response_Command_Status,
} from "~/proto/mmc/info_pb";
import { FakeWebSocket } from "~/test/fake-websocket";
import { MmcCommandWebsocket } from "./mmc-command-websocket";
import { ErrorKind } from "./websocket-manager";

const { COMMAND_STATUS_PROGRESSING, COMMAND_STATUS_COMPLETED } =
  Response_Command_Status;
const { COMMAND_STATUS_FAILED } = Response_Command_Status;
const COMMAND_ID = 5;

let handler: MmcCommandWebsocket;
let socket: FakeWebSocket;
/** Status the server reports for each status request, in order. */
let statuses: Response_Command_Status[];
/** Requests the server received, in order. */
let received: string[];

const respond = (body: MessageInitShape<typeof ResponseSchema>["body"]) =>
  socket.respond(toBinary(ResponseSchema, create(ResponseSchema, { body })));

/** Does not respond to a status request when `statuses` is empty. */
const handleRequest = (buffer: Uint8Array) => {
  const { body } = fromBinary(RequestSchema, buffer);
  if (body.case === "info") {
    received.push("status");
    const status = statuses.shift();
    if (status === undefined) return;
    const error =
      status === COMMAND_STATUS_FAILED
        ? Response_Command_Error.COMMAND_ERROR_INVALID_CARRIER_ID
        : undefined;
    const items = [{ id: COMMAND_ID, status, error }];
    respond({
      case: "info",
      value: { body: { case: "command", value: { items } } },
    });
  } else if (body.case === "command") {
    received.push(body.value.body.case!);
    const isRemove = body.value.body.case === "removeCommand";
    respond({
      case: "command",
      value: {
        body: { case: isRemove ? "removedId" : "id", value: COMMAND_ID },
      },
    });
  }
};

beforeEach(async () => {
  vi.stubGlobal("WebSocket", FakeWebSocket);
  statuses = [];
  received = [];
  handler = new MmcCommandWebsocket();
  const connected = handler.connect("127.0.0.1", "9000");
  socket = FakeWebSocket.latest;
  socket.onRequest = handleRequest;
  socket.accept();
  await connected;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("waits until the command is completed, then removes it", async () => {
  statuses = [COMMAND_STATUS_PROGRESSING, COMMAND_STATUS_COMPLETED];
  await handler.clearError(1);
  expect(received).toEqual([
    "clearErrors",
    "status",
    "status",
    "removeCommand",
  ]);
});

test("rejects a failed command and accepts the next one", async () => {
  statuses = [COMMAND_STATUS_PROGRESSING, COMMAND_STATUS_FAILED];
  await expect(handler.clearError(1)).rejects.toThrow("Command Error");

  statuses = [COMMAND_STATUS_COMPLETED];
  await handler.clearError(1);
});

// Known bug: a failed command stays on the server.
// Remove `.fails` once it is removed like a completed one.
test.fails("removes a failed command from the server", async () => {
  statuses = [COMMAND_STATUS_FAILED];
  await handler.clearError(1).catch(() => {});
  expect(received).toEqual(["clearErrors", "status", "removeCommand"]);
});

// The server sends the reason, but the GUI only shows "Command Error".
test.todo("tells why the command failed");

test("rejects a running command when the connection is lost", async () => {
  const command = expect(handler.clearError(1)).rejects.toThrow(
    ErrorKind.Disconnected,
  );
  await vi.waitFor(() => expect(received).toContain("status"));
  socket.drop();
  await command;
});
