export default {
  id: 'sdk-binary-stream',
  route: '/sdk/binary-stream/',
  section: 'Backend & Plugin SDK',
  title: 'Connect Framing & WebSockets (`./binary-stream`)',
  description:
    'Encodes and decodes Connect stream frames and serves WebSocket routes on the sidecar\'s HTTP server (`attachWebSocketRoute`).',
  subpaths: ['./binary-stream'],
  coveredExports: {
    './binary-stream': [
      'encodeConnectFrame',
      'decodeConnectFrame',
      'parseConnectFrames',
      'createConnectFrameAccumulator',
      'encodeWsFrame',
      'decodeWsFrames',
      'attachWebSocketRoute',
      'DEFAULT_MAX_FRAME_BYTES',
      'WS_GUID',
    ],
  },
  sections: [
    {
      id: 'authenticated-websocket-routes',
      heading: 'WebSocket Routes with Origin and Token Checks (`attachWebSocketRoute`)',
      blocks: [
        {
          type: 'p',
          text: 'Connect RPC (used by the Antigravity Language Server) frames each streamed message as 1 flag byte (`0x01` = compressed, `0x02` = end-of-stream) + a 4-byte big-endian length + payload. The Connect functions parse that framing. The WebSocket functions implement RFC 6455 for browser clients of your sidecar. Browsers cannot set headers on `new WebSocket()`, so pass the UI token as `?token=`.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'ws-route.mjs',
          code: `import { createSidecarApp } from 'antigravity-sidecar-kit/server';
import { attachWebSocketRoute } from 'antigravity-sidecar-kit/binary-stream';

const app = createSidecarApp();
const httpServer = await app.run();

const route = attachWebSocketRoute(httpServer, '/ws/stream', {
  onConnection(client) {
    client.sendJson({ type: 'hello' });
    client.onMessage((payload) => {
      client.sendText(String(payload));
    });
  },
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'binary-stream-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/binary-stream`)',
      columns: ['Symbol', 'Signature / Value', 'Description'],
      rows: [
        ['encodeConnectFrame', 'encodeConnectFrame(payload, flags = 0) -> Buffer', 'Encodes an object, string, or `Buffer` with a 1-byte Connect flags header + 4-byte big-endian byte length.'],
        ['decodeConnectFrame', 'decodeConnectFrame(buffer, opts?) -> { flags, data, raw, rest } | null', 'Decodes a single Connect frame from the start of `buffer`, enforcing `maxFrameBytes` before allocating payload buffers. Returns `null` when the frame is incomplete.'],
        ['parseConnectFrames', 'parseConnectFrames(buffer, { maxFrameBytes?, rawOnly? }?) -> { frames: { flags, data, raw }[], rest, remaining }', 'Parses every complete frame. `data` is JSON-parsed, else a UTF-8 string, else a `Buffer`; compressed frames (`flags & 0x01`) keep `data` as raw bytes. `rest` / `remaining` is a subarray view of the input (copy it before reusing the input buffer). Throws `RangeError` if a declared length exceeds `maxFrameBytes`.'],
        ['createConnectFrameAccumulator', 'createConnectFrameAccumulator({ maxFrameBytes?, rawOnly? }?) -> { push(chunk): Frame[], reset(), readonly remaining: Buffer }', 'Stateful stream accumulator handling split 5-byte headers and multi-chunk payloads. `push` returns the frames completed by `chunk` (`[]` if none) and throws `RangeError` on an oversized length header.'],
        ['encodeWsFrame', 'encodeWsFrame(payload, opcode = 0x01) -> Buffer', 'Frames server-to-client RFC 6455 WebSocket packets across 7-bit, 16-bit, and 64-bit payload lengths.'],
        ['decodeWsFrames', 'decodeWsFrames(buffer, { maxFrameBytes? }?) -> { frames: { fin, opcode, payload }[], rest }', 'Unmasks client-to-server WebSocket frames and returns incomplete trailing `rest` bytes as a subarray view of `buffer`. Throws `RangeError` when `maxFrameBytes` is negative/`NaN`, when a frame exceeds a finite `maxFrameBytes`, or when a 64-bit length header exceeds RFC 6455 / `Number.MAX_SAFE_INTEGER` bounds; `Infinity` removes the configurable cap up to `Number.MAX_SAFE_INTEGER`.'],
        ['attachWebSocketRoute', 'attachWebSocketRoute(httpServer, path, { verifyToken? = true, maxFrameBytes?, onConnection?(client, req) }?) -> { close() }', 'Handles HTTP upgrades on `path`. Rejects a non-loopback `Origin` (403); when `ANTIGRAVITY_SIDECAR_UI_TOKEN` is set, requires `?token=` or `X-Sidecar-Token` to match (401). Browser clients must use `?token=` because WebSocket cannot send custom headers. Reassembles `0x00` continuation fragments. `client = { sendText, sendBinary, sendJson, close, onMessage(cb(data: string | Buffer, frame)), onClose(cb) }`. Pings are answered. A decode error (such as a frame over `maxFrameBytes`) closes that connection. `close()` detaches the route only; it does not close open clients.'],
        ['DEFAULT_MAX_FRAME_BYTES', '16777216 (16 MiB)', 'Default `maxFrameBytes` for every decoder. Pass a non-negative finite number to reject oversized frames with `RangeError` (negative or `NaN` values throw `RangeError`), or `Infinity` to remove the configurable limit up to `Number.MAX_SAFE_INTEGER`.'],
        ['WS_GUID', '"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"', 'RFC 6455 SHA-1 handshake GUID constant.'],
      ],
    },
  ],
};
