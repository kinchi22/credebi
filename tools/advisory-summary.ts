import { appendFileSync, readFileSync } from 'node:fs';

const TARGETS = ['GITHUB_STEP_SUMMARY', 'ADVISORY_CHECK_SUMMARY'] as const;

const LIMIT = 60000;

const CONTINUATION_MASK = 0xc0;

const CONTINUATION = 0x80;

export function appendToSummaries(markdown: string): void {
  for (const variable of TARGETS) {
    const target = process.env[variable];
    if (target !== undefined && target !== '') appendFileSync(target, markdown);
  }
}

export function clipSummary(markdown: string, limit = LIMIT): string {
  const bytes = Buffer.from(markdown);
  if (bytes.length <= limit) return markdown;
  let end = limit;
  while (end > 0 && ((bytes[end] ?? 0) & CONTINUATION_MASK) === CONTINUATION) end -= 1;
  return `${bytes.subarray(0, end).toString('utf8')}\n(truncated)\n\`\`\`\n`;
}

if (import.meta.main) {
  const [command, file] = process.argv.slice(2);
  if (command !== 'clip' || file === undefined) {
    console.error('Usage: advisory-summary.ts clip <file>');
    process.exit(2);
  }
  process.stdout.write(clipSummary(readFileSync(file, 'utf8')));
}
