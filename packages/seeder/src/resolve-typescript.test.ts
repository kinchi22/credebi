import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolve } from './resolve-typescript';

const root = mkdtempSync(path.join(tmpdir(), 'resolve-typescript-'));
mkdirSync(path.join(root, 'folder'));
writeFileSync(path.join(root, 'plain.ts'), '');
writeFileSync(path.join(root, 'folder', 'index.ts'), '');
const parentURL = pathToFileURL(path.join(root, 'parent.ts')).href;

const refusing = (specifier: string): Promise<{ url: string }> => {
  if (specifier.endsWith('.ts')) {
    return Promise.resolve({ url: specifier });
  }
  return Promise.reject(new Error('not found'));
};

describe('resolve', () => {
  it('gives an extensionless relative import its .ts file', async () => {
    const resolved = await resolve('./plain', { parentURL }, refusing);

    expect(resolved.url).toBe(pathToFileURL(path.join(root, 'plain.ts')).href);
  });

  it('gives a relative import of a folder its index.ts', async () => {
    const resolved = await resolve('./folder', { parentURL }, refusing);

    expect(resolved.url).toBe(pathToFileURL(path.join(root, 'folder', 'index.ts')).href);
  });

  it('keeps an answer the default resolution gives', async () => {
    const resolved = await resolve('node:fs', { parentURL }, () =>
      Promise.resolve({ url: 'node:fs' }),
    );

    expect(resolved.url).toBe('node:fs');
  });

  it.each([
    ['a relative import with no file behind it', './absent'],
    ['a package that does not resolve', 'absent-package'],
  ])('passes the failure on for %s', async (_name, specifier) => {
    await expect(resolve(specifier, { parentURL }, refusing)).rejects.toThrow('not found');
  });

  it('passes the failure on for a relative import with no parent', async () => {
    await expect(resolve('./plain', {}, refusing)).rejects.toThrow('not found');
  });
});
