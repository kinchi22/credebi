import path from 'node:path';

const COPY = /^\s*(?:run:\s*)?cp\s+(\S+\.ts)\s+"\$RUNNER_TEMP\/[^"/]+"\s*$/gm;
const RELATIVE_IMPORT = /\b(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

export function copiedTools(workflow: string): readonly string[] {
  return [...workflow.matchAll(COPY)].flatMap((match) => (match[1] === undefined ? [] : [match[1]]));
}

function relativeImports(source: string): readonly string[] {
  return [...source.matchAll(RELATIVE_IMPORT)].flatMap((match) => (match[1] === undefined ? [] : [match[1]]));
}

function reachedModules(tool: string, read: (file: string) => string): readonly string[] {
  const reached = new Set<string>();
  const pending = [tool];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    for (const specifier of relativeImports(read(file))) {
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      if (reached.has(resolved) || resolved === tool) continue;
      reached.add(resolved);
      pending.push(resolved);
    }
  }
  return [...reached];
}

export interface MissingCopy {
  readonly workflow: string;
  readonly module: string;
}

export function missingCopies(workflow: string, text: string, read: (file: string) => string): readonly MissingCopy[] {
  const copied = new Set(copiedTools(text));
  return [...new Set([...copied].flatMap((tool) => reachedModules(tool, read)))]
    .filter((module) => !copied.has(module))
    .map((module) => ({ workflow, module }));
}
