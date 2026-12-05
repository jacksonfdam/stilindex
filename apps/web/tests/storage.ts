/** In-memory and failing Storage stand-ins for tests. */
export function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    dump: () => Object.fromEntries(data),
  };
}

export function throwingStorage() {
  const fail = (): never => {
    throw new Error('storage is blocked');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}
