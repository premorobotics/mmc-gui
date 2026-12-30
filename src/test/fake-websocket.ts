/** WebSocket without a network. The test decides when the server responds. */
export class FakeWebSocket {
  static readonly OPEN = 1;
  /** The socket created last. */
  static latest: FakeWebSocket;

  readyState = 0;
  sent: Uint8Array[] = [];
  onopen?: (() => void) | null;
  onmessage?: ((event: { data: ArrayBuffer }) => void) | null;
  onclose?: ((event: { wasClean: boolean; code: number }) => void) | null;
  onerror?: (() => void) | null;
  /** Called for every request, to respond automatically. */
  onRequest?: (buffer: Uint8Array) => void;

  constructor() {
    FakeWebSocket.latest = this;
  }

  send(buffer: Uint8Array) {
    this.sent.push(buffer);
    this.onRequest?.(buffer);
  }

  close() {
    this.readyState = 3;
    this.onclose?.({ wasClean: true, code: 1000 });
  }

  /** The server accepts the connection. */
  accept() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  respond(data: Uint8Array) {
    this.onmessage?.({ data: data.slice().buffer });
  }

  /** The connection is lost, e.g. the cable is unplugged. */
  drop() {
    this.readyState = 3;
    this.onclose?.({ wasClean: false, code: 1006 });
  }
}
