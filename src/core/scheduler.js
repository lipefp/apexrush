// Periodic UI/maintenance work is owned by the render loop. No catch-up bursts.
export function createFrameScheduler({ now = () => performance.now(), onError = console.error } = {}) {
  const tasks = new Map();
  let nextId = 1;
  function every(callback, intervalMs) {
    if (typeof callback !== 'function' || !Number.isFinite(intervalMs) || intervalMs <= 0) throw new TypeError('Invalid periodic task');
    const id = nextId++;
    tasks.set(id, { callback, intervalMs, due: now() + intervalMs });
    return id;
  }
  function cancel(id) { tasks.delete(id); }
  function tick(timestamp = now()) {
    for (const [id, task] of tasks) {
      if (timestamp < task.due) continue;
      task.due = timestamp + task.intervalMs;
      try { task.callback(); } catch (error) { onError(error, id); }
    }
  }
  return { every, cancel, tick, get size() { return tasks.size; } };
}
