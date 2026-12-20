/** Answers yes or no per key, where answers may depend on each other in a circle. */
export function createResolver(): (key: unknown, compute: () => boolean) => boolean {
  const known = new Map<unknown, boolean>();
  const pending = new Set<unknown>();
  /** The keys that counted as `false` because their answer was still pending. */
  const assumed = new Set<unknown>();
  let doubtful: Array<unknown> = [];
  let isAssumptionWrong = false;

  return function resolve(key: unknown, compute: () => boolean): boolean {
    const answer = known.get(key);
    if (answer !== undefined) {
      return answer;
    }
    if (pending.has(key)) {
      assumed.add(key);
      return false;
    }
    pending.add(key);
    const result = compute();
    pending.delete(key);
    known.set(key, result);
    if (!result) {
      doubtful.push(key);
    } else if (assumed.has(key)) {
      isAssumptionWrong = true;
    }
    if (pending.size > 0) {
      return result;
    }
    const isStale = isAssumptionWrong;
    if (isStale) {
      for (const it of doubtful) {
        known.delete(it);
      }
    }
    assumed.clear();
    doubtful = [];
    isAssumptionWrong = false;
    // Each round finds at least one more `true`, so this ends.
    return isStale && !result ? resolve(key, compute) : result;
  };
}
