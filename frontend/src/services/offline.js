import { api, retryable } from "./api.js";
const queueDb = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open("dairyflow-queue", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("collections", { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function queueAction(mode, action) {
  const db = await queueDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("collections", mode);
      const request = action(tx.objectStore("collections"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// Identical staff emails and numeric farmer IDs can exist in different databases.
// Keep pre-migration records untouched rather than assigning them to a new centre.
const belongsTo = (item, scope) =>
  Boolean(scope.storageId) && item.storageId === scope.storageId && item.owner === scope.email;

const enqueue = (scope, body, reason, savedAt = Date.now()) =>
  queueAction("readwrite", (s) =>
    s.put({ key: body.key, owner: scope.email, storageId: scope.storageId, body, reason, savedAt }),
  );
export const pending = async (scope) =>
  (await queueAction("readonly", (s) => s.getAll()))
    .filter((r) => belongsTo(r, scope))
    .sort((a, b) => (a.savedAt ?? 0) - (b.savedAt ?? 0));
const dequeue = (key) => queueAction("readwrite", (s) => s.delete(key));

// A reset never reuses farmer IDs. Only an explicit server cutoff can retire
// entries, including those on a device that was disconnected during the reset.
export async function retireClearedEntries(scope, cutoff) {
  if (!Number.isSafeInteger(cutoff) || cutoff <= 0) return;
  await queueAction("readwrite", (store) => {
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const item = cursor.value;
      if (
        belongsTo(item, scope) &&
        item.body.farmerId > 0 &&
        item.body.farmerId <= cutoff
      )
        cursor.delete();
      cursor.continue();
    };
    return request;
  });
}

// Replay only the original transaction and chart, including after an ambiguous timeout.
async function postCollection(body, owner) {
  const payload = { ...body, expectedOperator: owner };
  delete payload.clr; // An older offline item can still contain the retired measurement.
  const result = await api("/dairy/collections", "POST", payload);
  if (!Number.isSafeInteger(result?.id) || result.id <= 0)
    throw Error("Collection was not confirmed.");
  return result;
}

// One sender per origin. Commit the local item before any POST, including when online.
export async function drainQueue(
  scope,
  active,
  delivery = null,
  canSend = true,
) {
  const run = async () => {
    const outcome = { sent: 0, confirmed: null, review: null };
    if (!active()) return outcome;
    if (!scope.storageId) throw Error("Reconnect to identify this centre.");
    if (delivery) await enqueue(scope, delivery, "Pending sync");
    if (!canSend || !navigator.onLine) return outcome;
    for (const item of await pending(scope)) {
      if (!active() || !navigator.onLine) break;
      if (item.reason !== "Pending sync") continue;
      let result;
      try {
        result = await postCollection(item.body, scope.email);
      } catch (error) {
        if (!active() || retryable(error) || [401, 403].includes(error.status))
          break;
        const reason = error.message || "Review this entry.";
        await enqueue(scope, item.body, reason, item.savedAt);
        if (item.key === delivery?.key) outcome.review = reason;
        continue;
      }
      if (item.key === delivery?.key) outcome.confirmed = result;
      await dequeue(item.key);
      outcome.sent++;
    }
    return outcome;
  };
  return navigator.locks
    ? navigator.locks.request("dairyflow-queue", run)
    : run();
}
