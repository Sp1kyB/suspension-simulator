import { build } from 'vite';
import { describe, expect, it } from 'vitest';

declare const process: { env: Record<string, string | undefined> };

// Vite's default chunkSizeWarningLimit [kB, 1000 bytes of minified output]
const LIMIT_KB = 500;

interface BuiltFile {
  readonly type: 'chunk' | 'asset';
  readonly fileName: string;
  readonly code?: string;
}

describe('production bundle (ISS-069)', () => {
  it('splits into chunks that all stay under the 500 kB warning limit', async () => {
    // Vitest sets NODE_ENV=test, which would bundle React's development build
    const nodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    let output: readonly BuiltFile[];
    try {
      const result = await build({ logLevel: 'silent', build: { write: false } });
      output = [result].flat().flatMap((r) => ('output' in r ? (r.output as BuiltFile[]) : []));
    } finally {
      process.env.NODE_ENV = nodeEnv;
    }

    const sizes = output
      .filter((file) => file.type === 'chunk')
      .map((file) => ({ name: file.fileName, kB: new TextEncoder().encode(file.code).length / 1000 }));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((chunk) => chunk.kB > LIMIT_KB)).toEqual([]);
  }, 120_000);
});
