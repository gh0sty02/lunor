export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  let firstError: unknown;

  async function worker() {
    while (next < items.length) {
      if (firstError !== undefined) return;
      const i = next++;
      const item = items[i] as T;
      try {
        results[i] = await fn(item, i);
      } catch (error) {
        firstError ??= error;
        return;
      }
    }
  }

  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  if (firstError !== undefined) throw firstError;
  return results;
}
