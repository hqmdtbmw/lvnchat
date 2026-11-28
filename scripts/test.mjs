import { build } from 'rolldown';
import { mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
await mkdir('.test-build', { recursive: true });
const live = process.argv.includes('--live');
await build({ input: live ? 'tests/live-eval.ts' : 'tests/generation.test.ts', platform: 'node', output: { file: live ? '.test-build/live-eval.mjs' : '.test-build/generation.test.mjs', format: 'esm' } });
const run = spawnSync(process.execPath, live ? ['.test-build/live-eval.mjs'] : ['--test', '.test-build/generation.test.mjs'], { stdio: 'inherit', env: process.env });
process.exit(run.status ?? 1);
