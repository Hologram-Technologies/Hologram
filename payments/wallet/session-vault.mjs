// The "sessions" vault for the frame's κ-session, on Storage's own path (the one recordVault uses): a version is the whole
// bucket, one file per step at chain/<seq>, sealed with the person's Prism ID. Placement facts come from the frame's own
// target table; whether they are enough is Kappa.Session's call (110,'a'), so agentVaults' own need is 1.
import { agentVaults, checkVault } from '../../shell/kappa-agent-vault.mjs';
import { namespaceOf } from '../../shell/kappa-upload.mjs';
import { openBucket, readObject } from '../../shell/kappa-bucket.mjs';
import { openPrivate, openKey, KEY } from '../../shell/kappa-private.mjs';

export const VAULT = 'sessions';
// Each step pads to Storage's 4096-byte class, so no step can be told from another by its size.
export const STEP_MAX = 4096;
const pad6 = n => String(n).padStart(6, '0');

/**
 * `targets` are the frame's stores, each { name, provider, device, get, put }: `device` marks this device's own store.
 * holders counts every store that holds the version; the model then asks one more of them when the device's own is among
 * them, and counts providers apart from the device. `board` tells and finds heads ({ announce, tips }).
 */
export function sessionVault({ Prism, session, targets, board }) {
  const read = async cid => (await Promise.all(targets.map(t => t.get(cid)))).find(Boolean) ?? null;
  const vaults = agentVaults({ Prism, session, targets, read, board, need: 1 });
  const id = `${namespaceOf(session.prism)}/${VAULT}`;
  // The chain this device publishes: what the vault already holds, then each new step. A version is the whole bucket.
  let steps = null;

  // The bucket the person's devices agree on, opened with their Prism ID.
  async function open(seen) {
    const b = await openBucket(seen.current.head.version, read);
    const whole = async key => readObject(await b.lookup(key), read);
    const key = await openKey(await whole(KEY), sealed => Prism.openPrivate(session, sealed));
    return openPrivate(key, async (k, { start, end } = {}) => (await whole(k)).subarray(start, end));
  }

  return {
    id,
    /** Publish the whole chain with this step added; answers the facts Kappa.Session's (110,'a') asks about. */
    async put(seq, bytes) {
      if (bytes.length > STEP_MAX) throw new RangeError(`a step is ${bytes.length} bytes; at most ${STEP_MAX}`);
      steps ??= new Map((await this.list(-1)).steps.map(s => [`chain/${pad6(s.seq)}`, s.bytes]));
      steps.set(`chain/${pad6(seq)}`, bytes);
      const r = await vaults.publish(VAULT, new Map(steps), { isPrivate: true });
      const held = targets.filter(t => r.holders.includes(t.name)), away = held.filter(t => !t.device);
      return { holders: held.length, onDevice: held.length > away.length, providers: new Set(away.map(t => t.provider)).size, need: 2 };
    },
    /** Every step after `afterSeq`, from the newest head every reader can check. `fresh` means no head yet: (110,'w'). */
    async list(afterSeq) {
      const seen = await checkVault(Prism, await board.tips(id), read, { logs: [session.log] });
      if (!seen.current) return { fresh: true, fork: false, steps: [] };
      const files = await open(seen), names = files.names().filter(n => n.startsWith('chain/') && n > `chain/${pad6(afterSeq)}`);
      return { fresh: false, fork: seen.fork === true, steps: await Promise.all(names.map(async n => ({ seq: Number(n.slice(6)), bytes: await files.get(n) }))) };
    },
  };
}
