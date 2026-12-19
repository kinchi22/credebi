const shared = globalThis as typeof globalThis & { __credebiReported?: WeakSet<object> };

const MAX_CAUSE_DEPTH = 8;

function reported(): WeakSet<object> {
  shared.__credebiReported ??= new WeakSet();
  return shared.__credebiReported;
}

export function markReported(thrown: unknown): void {
  if (typeof thrown === 'object' && thrown !== null) reported().add(thrown);
}

export function wasReported(thrown: unknown): boolean {
  let current: unknown = thrown;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof current !== 'object' || current === null) return false;
    if (reported().has(current)) return true;
    current = Reflect.get(current, 'cause');
  }
  return false;
}

export async function readFromClient<Body>(read: () => Promise<Body>): Promise<Body> {
  try {
    return await read();
  } catch (thrown) {
    markReported(thrown);
    throw thrown;
  }
}
