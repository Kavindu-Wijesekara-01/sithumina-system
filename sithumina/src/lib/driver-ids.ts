/**
 * Firestore-authoritative ID allocation for outside owners (d001, d002, ...).
 * Older IDs such as D-11 or ST-OUT-1001 keep working.
 *
 * IDs are reserved through a counter document inside a transaction, so two
 * server instances can never hand out the same ID. Errors are deliberately NOT
 * swallowed: if Firestore cannot be reached, no ID is issued.
 */
import { db, getDoc } from "@/lib/fs-server";
import { collection, doc, getDocs, runTransaction, type Transaction } from "@/lib/fs-server";

const COUNTER_PATH = ["counters", "driver_ids"] as const;
const FIRST_ID_NUMBER = 1;
const ownerId = (n: number) => `d${String(n).padStart(3, "0")}`;

/** Highest D-number already present anywhere (covers records created before the counter existed). */
export async function scanHighestDriverNumber(): Promise<number> {
  const counter = await getDoc(doc(db, ...COUNTER_PATH));
  if (counter.exists()) return Number(counter.data()!.last) || FIRST_ID_NUMBER - 1;

  let highest = FIRST_ID_NUMBER - 1;
  const snaps = await Promise.all(
    ["drivers", "outside_employees", "lorries_registry"].map((name) => getDocs(collection(db, name)))
  );
  for (const snap of snaps) {
    snap.forEach((d) => {
      const data = d.data();
      for (const value of [d.id, data.driverId]) {
        const match = String(value || "").trim().match(/^d(\d{3,})$/);
        if (match) highest = Math.max(highest, Number(match[1]));
      }
    });
  }
  return highest;
}

/**
 * Picks the next free ID inside an existing transaction (reads only).
 * The caller MUST call `commit()` after all of its own reads are done.
 */
export async function reserveDriverIdInTransaction(
  tx: Transaction,
  scannedHighest: number
): Promise<{ id: string; commit: () => void }> {
  const counterRef = doc(db, ...COUNTER_PATH);
  const counter = await tx.get(counterRef);
  let next = Math.max(Number(counter.data()?.last) || 0, scannedHighest) + 1;

  // Skip any ID that some other code path already wrote
  const isTaken = async (n: number) =>
    (
      await Promise.all(["drivers", "outside_employees"].map((name) => tx.get(doc(db, name, ownerId(n)))))
    ).some((d) => d.exists());
  while (await isTaken(next)) next += 1;

  return {
    id: ownerId(next),
    commit: () => {
      tx.set(counterRef, { last: next, updatedAt: Date.now() }, { merge: true });
    },
  };
}
