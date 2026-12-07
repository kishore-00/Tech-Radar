const halfHour = 30 * 60 * 1000;
export function nextCheck(now = Date.now()) {
  return now - now % halfHour + halfHour;
}
export function startScheduler(sync, {now = Date.now, timer = setTimeout, onError = console.error} = {}) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try { await sync(); } catch (error) { onError(error); } finally { running = false; }
  }
  function schedule() {
    const time = now();
    timer(() => { schedule(); return run(); }, nextCheck(time) - time);
  }
  schedule();
  return run();
}
