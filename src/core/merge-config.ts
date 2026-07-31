/** Merge configuration objects while keeping arrays idempotent. */
export function mergeConfig<T extends object>(base: T, incoming: Partial<T>): T {
  const result = { ...base } as Record<string, unknown>;

  for (const [key, source] of Object.entries(incoming)) {
    const target = result[key];
    if (Array.isArray(target) && Array.isArray(source)) {
      result[key] = mergeArrays(target, source);
    } else if (isRecord(target) && isRecord(source)) {
      result[key] = mergeConfig(target, source);
    } else if (source !== undefined) {
      result[key] = source;
    }
  }

  return result as T;
}

function mergeArrays(target: unknown[], source: unknown[]): unknown[] {
  const combined = [...target, ...source];
  if (combined.length > 0 && combined.every(hasId)) {
    const result = new Map<string, HasId>();
    for (const item of combined) {
      const existing = result.get(item.id);
      result.set(item.id, existing ? mergeConfig(existing, item) : item);
    }
    return [...result.values()];
  }
  return [...new Set(combined)];
}

interface HasId {
  id: string;
  [key: string]: unknown;
}

function hasId(value: unknown): value is HasId {
  return isRecord(value) && typeof value.id === 'string';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
