export default {
  id: 'sdk-binary-stream',
  route: '/sdk/binary-stream/',
  section: 'Backend & Plugin SDK',
  title: 'Connect Framing & WebSockets (`./binary-stream`)',
  description:
    'Zero-dependency Connect 5-byte binary envelope framing (`encodeConnectFrame`, `parseConnectFrames`) and token-authenticated RFC 6455 WebSocket upgrade handler (`attachWebSocketRoute`).',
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
      heading: 'Token-Authenticated Loopback WebSockets (`attachWebSocketRoute`)',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'ws-route.mjs',
          code: `import { attachWebSocketRoute } from 'antigravity-sidecar-kit/binary-stream';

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
        ['decodeConnectFrame', 'decodeConnectFrame(buffer, opts?) -> Frame | null', 'Decodes a single Connect frame from the start of `buffer`, enforcing `maxFrameBytes` before allocating payload buffers.'],
        ['parseConnectFrames', 'parseConnectFrames(buffer, opts?) -> { frames, rest }', 'Parses all complete frames from a chunked `Buffer` and returns detached trailing `rest` bytes.'],
        ['createConnectFrameAccumulator', 'createConnectFrameAccumulator(opts?) -> { push, reset }', 'Stateful stream accumulator handling split 5-byte headers and multi-chunk Connect payloads.'],
        ['encodeWsFrame', 'encodeWsFrame(payload, opcode = 0x01) -> Buffer', 'Frames server-to-client RFC 6455 WebSocket packets across 7-bit, 16-bit, and 64-bit payload lengths.'],
        ['decodeWsFrames', 'decodeWsFrames(buffer, opts?) -> { frames, rest }', 'Unmasks client-to-server WebSocket frames, enforcing `maxFrameBytes` and returning incomplete trailing `rest` bytes.'],
        ['attachWebSocketRoute', 'attachWebSocketRoute(httpServer, path, opts) -> { close() }', 'Validates loopback `Origin` + `ANTIGRAVITY_SIDECAR_UI_TOKEN`, completes `Sec-WebSocket-Accept` handshake, reassembles `0x00` continuation fragments, and exposes `{ sendText, sendBinary, sendJson, close, onMessage, onClose }` per client.'],
        ['DEFAULT_MAX_FRAME_BYTES', '16777216 (16 MiB)', 'Default maximum frame payload size (`Infinity` supported when explicitly configured).'],
        ['WS_GUID', '"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"', 'RFC 6455 SHA-1 handshake GUID constant.'],
      ],
    },
  ],
};
