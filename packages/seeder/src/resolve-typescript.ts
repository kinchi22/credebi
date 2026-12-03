import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Resolved = { readonly url: string };
type Context = { readonly parentURL?: string | undefined };
type Next = (specifier: string, context: Context) => Promise<Resolved>;

const SUFFIXES = ['.ts', '/index.ts'] as const;

const isRelative = (specifier: string): boolean =>
  specifier.startsWith('./') || specifier.startsWith('../');

export async function resolve(
  specifier: string,
  context: Context,
  next: Next,
): Promise<Resolved> {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (!isRelative(specifier) || context.parentURL === undefined) {
      throw error;
    }
    for (const suffix of SUFFIXES) {
      const candidate = new URL(`${specifier}${suffix}`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return next(candidate.href, context);
      }
    }
    throw error;
  }
}
