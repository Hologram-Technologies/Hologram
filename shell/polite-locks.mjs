// The desktop page and the store's write lock. The store is written by one page at a time, and a page that opens it
// keeps the lock for as long as it lives (holospace.mjs): on the desktop, the apps in its windows (Q's workspace, the
// Code Editor) are the pages that need it. So the desktop's own runtime (the boot check, Q's voice) is given these
// locks: they never wait in line, take the lock only when it is free, and give it back when told: after the boot
// check, and after Q's voice is fetched and kept. hold() takes it again for the next download, where it is free.

export function politeLocks(locks = globalThis.navigator?.locks ?? null) {
  let give = null, name = null;
  const take = (callback) => locks.request(name, { ifAvailable: true }, (held) => {
    if (!held) return callback(null);
    callback(held);
    return new Promise((resolve) => { give = resolve; });
  });
  return {
    request(lockName, options, callback) {
      name = lockName;
      if (!locks) return Promise.resolve(callback(null));
      // Waiting in line would take the store from the next app to open: the desktop does not wait.
      if (!options?.ifAvailable) return new Promise(() => {});
      return take(callback);
    },
    /** Give the lock back, if held. */
    release() { give?.(); give = null; },
    /** Take it again while it is free (for a download). Gives whether it is held. */
    async hold() {
      if (give) return true;
      if (!locks || !name) return false;
      let got = false;
      await new Promise((settled) => { take((held) => { got = Boolean(held); settled(); }).catch(() => settled()); });
      return got;
    },
    get held() { return Boolean(give); },
  };
}

/** For a page that only reads: told at once that the lock is not free, so it never takes it and never waits for it. */
export const readerLocks = politeLocks({ request: (name, options, then) => Promise.resolve(then(null)) });

/** The desktop page's one set. */
export const desktopLocks = politeLocks();
