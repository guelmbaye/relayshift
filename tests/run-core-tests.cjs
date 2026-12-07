const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const build = path.join(root, '.relay-test-build');
const tsc = require.resolve('typescript/bin/tsc', {
  paths: [root],
});

fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });

execFileSync(process.execPath, [
  tsc,
  '--ignoreConfig',
  '--target', 'ES2022',
  '--module', 'CommonJS',
  '--moduleResolution', 'bundler',
  '--skipLibCheck',
  '--strict',
  '--noUncheckedIndexedAccess',
  '--rootDir', 'src',
  '--outDir', build,
  'src/shared/game.ts',
  'src/server/core/relay.ts',
], {
  cwd: root,
  stdio: 'inherit',
});

fs.writeFileSync(
  path.join(build, 'package.json'),
  '{"type":"commonjs"}\n'
);

execFileSync(process.execPath, [
  '--test',
  'tests/core.test.cjs',
], {
  cwd: root,
  stdio: 'inherit',
});