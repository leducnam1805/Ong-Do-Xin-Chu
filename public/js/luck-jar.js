/**
 * Hũ lộc cho quà từ 100 xu: hũ hiện ra, rung lên rồi vỡ, tiền đồng và lì xì bay khắp sân.
 * Chỉ là hình và tiếng để cảm ơn người tặng, không quay số và không trả thưởng.
 */
const SHAKE_MS = 1900;
const TITLE_MS = 3200;
const GAP_MS = 500;
const SHOW_MS = 6600; // từ lúc vỡ tới khi nhạc dứt và ông đồ nhảy xong
const MAX_WAITING = 3;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Trang bị che thì hũ đợi, để người trực mở lại trang live vẫn được xem. */
const pageVisible = () => new Promise((resolve) => {
  if (!document.hidden) return resolve();
  document.addEventListener('visibilitychange', () => resolve(pageVisible()), { once: true });
});

export class LuckJar {
  constructor({ node, giver, particles, audio, onShake, onBurst, onDone }) {
    Object.assign(this, { node, giver, particles, audio, onShake, onBurst, onDone });
    this.waiting = [];
    this.running = false;
    this.seen = new Set();
  }

  /** `key` là mã của lần tặng: một chuỗi quà cập nhật nhiều lần vẫn chỉ nổ một hũ. */
  add(key, giver) {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.seen.size > 200) this.seen.delete(this.seen.values().next().value);
    if (this.waiting.length >= MAX_WAITING) return;
    this.waiting.push(giver);
    this.run();
  }

  async run() {
    if (this.running) return;
    this.running = true;
    while (this.waiting.length) {
      await pageVisible();
      const giver = this.waiting.shift();
      this.giver.textContent = giver.user;
      this.node.className = 'luck-jar shaking';
      const show = this.onShake(); // nhạc dài từ lúc rung tới hết, nên chọn điệu nhảy từ đây
      if (!show.playing) this.audio.playJarShake(SHAKE_MS / 1000);
      await wait(SHAKE_MS);
      this.node.className = 'luck-jar burst';
      if (!show.playing) this.audio.playJarBurst();
      this.particles.spawnLuckBurst();
      this.onBurst(show, giver);
      await wait(TITLE_MS);
      this.node.className = 'luck-jar';
      // Hũ kế tiếp đợi hết nhạc và điệu nhảy của hũ này.
      await wait(Math.max(GAP_MS, SHOW_MS - TITLE_MS));
    }
    this.running = false;
    this.onDone();
  }
}
