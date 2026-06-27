/**
 * Microbenchmark: per-frame dispatch overhead of the Ticker with N subscribers.
 * Run: `bun run src/engine/core/__bench__/ticker.bench.ts`
 *
 * This measures pure orchestration cost (handlers are no-ops), i.e. the fixed
 * CPU budget the loop spends before any real system work. Lower is better.
 */

import { Ticker } from "../Ticker.js";
import { ManualClock, ManualScheduler } from "../__tests__/harness.js";

function bench(subscriberCount: number, frames: number): void {
  const clock = new ManualClock(0);
  const scheduler = new ManualScheduler(clock);
  const ticker = new Ticker({ now: clock.now, scheduler });

  for (let i = 0; i < subscriberCount; i++) ticker.onTick(() => {});
  ticker.onFixedTick(() => {});

  ticker.start();
  const t0 = performance.now();
  scheduler.run(frames, 1000 / 60);
  const t1 = performance.now();
  ticker.stop();

  const totalMs = t1 - t0;
  const perFrameUs = (totalMs / frames) * 1000;
  console.log(
    `subscribers=${String(subscriberCount).padStart(4)} | frames=${frames} | ` +
      `total=${totalMs.toFixed(2)}ms | per-frame=${perFrameUs.toFixed(3)}µs`,
  );
}

console.log("Ticker dispatch microbenchmark (no-op subscribers):");
for (const n of [0, 10, 100, 1000]) bench(n, 10_000);
