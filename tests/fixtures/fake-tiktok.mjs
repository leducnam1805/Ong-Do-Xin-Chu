/** Nạp trước server.js bằng --preload: thay TikTok thật bằng một phòng live điều khiển qua stdin. */
import { EventEmitter } from 'node:events';
import { plugin } from 'bun';
import { createInterface } from 'node:readline';

const real = await import('tiktok-live-connector');
let room = null;

class FakeConnection extends EventEmitter {
  async connect() {
    this.roomId = 'phong-1';
    this.isConnected = true;
    room = this;
    this.emit(real.ControlEvent.CONNECTED, { roomId: this.roomId });
    return { roomId: this.roomId };
  }
  async disconnect() { this.isConnected = false; }
}

plugin({
  name: 'fake-tiktok',
  setup(build) {
    build.module('tiktok-live-connector', () => ({
      loader: 'object',
      exports: { ...real, TikTokLiveConnection: FakeConnection }
    }));
  }
});

createInterface({ input: process.stdin }).on('line', (line) => {
  const { event, data } = JSON.parse(line);
  room.emit(real.WebcastEvent[event], data);
});
