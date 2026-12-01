import { FieldValue } from 'firebase-admin/firestore';
import { revisionTargets, foundationMirrorFor } from '../services/foundationReadMirror.server';

type CommittedPathsListener = (paths: string[]) => void;
const committedListeners = new Set<CommittedPathsListener>();
/** Called with the written document paths after each successful commit (hooked databases only). */
export function onCommittedPaths(listener: CommittedPathsListener) { committedListeners.add(listener); return () => { committedListeners.delete(listener); }; }

/**
 * Adds a revision increment to every commit (batch, transaction or direct write)
 * that writes a mirrored foundation document, in the same atomic commit, and tells
 * the in-memory mirror which paths changed once the commit succeeds.
 *
 * Hooks WriteBatch._commit of @google-cloud/firestore: DocumentReference writes and
 * Transaction commits both go through it. Version-pinned by package-lock.
 */
export function installFoundationRevisionHook(database: any, WriteBatch: any) {
  const proto = WriteBatch?.prototype;
  if (!proto || typeof proto._commit !== 'function' || proto.__foundationRevisionHook) return false;
  const original = proto._commit;
  proto._commit = function (this: any, options?: any) {
    let paths: string[] = [], targets: string[] = [];
    try {
      paths = (this._ops || []).map((op: any) => op.docPath).filter((p: any) => typeof p === 'string');
      targets = revisionTargets(paths).filter(t => !paths.includes(t));
      if (targets.length && !this._committed) {
        for (const target of targets) this.set(this._firestore.doc(target), { revision: FieldValue.increment(1), updatedAt: new Date().toISOString() }, { merge: true });
      } else targets = [];
    } catch { targets = []; }
    return original.call(this, options).then((result: any) => {
      try { if (targets.length || paths.length) foundationMirrorFor(this._firestore)?.noteCommitted(paths, targets); } catch { /* mirror resets on revision mismatch */ }
      for (const listener of committedListeners) { try { listener(paths); } catch { /* listeners are caches only */ } }
      return result;
    });
  };
  proto.__foundationRevisionHook = true;
  database.__foundationRevisionTracked = true;
  return true;
}
