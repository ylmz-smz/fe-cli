import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import fs from 'fs-extra';
import { analyzeProject } from '../src/core/analyze-project.js';
import { selectSources, suggestSources } from '../src/core/patch-source.js';
import { previewPatch } from '../src/core/patch-preview.js';

const file = 'src/pages/Orders.vue';
const original = '// internal\nconst page = 3;\nconst size = 10;\n// internal\n';
const edit = { file, before: 'page = 3', after: 'page = 1', reason: '重置分页' };

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-patch-'));
  t.after(() => fs.remove(root));
  fs.writeJsonSync(path.join(root, 'package.json'), { dependencies: { vue: '3' } });
  fs.outputFileSync(path.join(root, file), original);
  return root;
}

test('patch context rejects unsafe paths, nested projects, sensitive files and excess bytes', (t) => {
  const root = fixture(t);
  const blocked = [
    'src/.env.ts',
    'src/API_KEY.ts',
    'src/config/index.ts',
    'src/vite.config.ts',
    'src/node_modules/react/index.js',
    'src/sub/entry.ts',
    'src/data.json',
    'src/secrets/user.js',
    'src/generated/index.ts',
    'src/.local/code.ts',
    'src/credentials.ts',
    'tools/index.ts',
  ];
  for (const name of blocked) fs.outputFileSync(path.join(root, name), 'private');
  fs.outputJsonSync(path.join(root, 'src/sub/package.json'), {});
  fs.outputFileSync(path.join(root, 'src/keyholder.ts'), 'const apiKey = "example";');
  fs.outputFileSync(path.join(root, 'src/binary.ts'), 'a\0b');
  fs.outputFileSync(path.join(root, 'src/large.ts'), 'x'.repeat(128 * 1024 + 1));
  fs.outputFileSync(path.join(root, 'src/more.ts'), '中'.repeat(11000));
  for (const spec of [
    ...blocked,
    'src/keyholder.ts',
    'src/binary.ts',
    'src/large.ts:1-1',
    'src/more.ts',
    file + ':2-1',
    file + ':1-5',
    file + ':0-1',
    'src/../' + file,
    '../' + file,
    path.join(root, file),
    'src\\pages\\Orders.vue',
  ])
    assert.throws(() => selectSources(root, [spec]), Error, spec);
  assert.throws(() => selectSources(root, [file, file]), /one range/);
  assert.throws(() => selectSources(root, Array(7).fill(file)), /1 to 6/);
});

test(
  'linked files, linked directories and hard links cannot supply patch context',
  { skip: process.platform === 'win32' },
  (t) => {
    const root = fixture(t);
    const target = path.join(root, 'private.ts');
    fs.writeFileSync(target, 'not for sharing');
    fs.symlinkSync(target, path.join(root, 'src/link.ts'));
    fs.symlinkSync(root, path.join(root, 'src/sub'));
    fs.linkSync(target, path.join(root, 'src/hard.ts'));
    for (const name of ['src/link.ts', 'src/sub/private.ts', 'src/hard.ts'])
      assert.throws(() => selectSources(root, [name]));
  },
);

test('without Git, find a source outside the sampled project map and skip nested packages', async (t) => {
  const root = fixture(t);
  fs.outputFileSync(path.join(root, 'src/parts/Switch.tsx'), '// 支付开关');
  fs.outputJsonSync(path.join(root, 'src/embedded/package.json'), {});
  fs.outputFileSync(path.join(root, 'src/embedded/Switch.tsx'), '// 支付开关');
  const suggestions = suggestSources(root, await analyzeProject(root), '修复支付开关');
  assert.equal(suggestions[0], 'src/parts/Switch.tsx:1-1');
  assert.ok(!suggestions.join().includes('embedded'));
});

test('local search ranks a code hit and excludes ignored files even if selected explicitly', async (t) => {
  const root = fixture(t);
  execFileSync('git', ['init', '-q'], { cwd: root });
  fs.writeFileSync(path.join(root, '.gitignore'), 'src/pages/Ignored.vue\n');
  fs.outputFileSync(path.join(root, 'src/pages/Ignored.vue'), '订单');
  fs.outputFileSync(path.join(root, 'src/api/orders.ts'), '\n'.repeat(70) + '// 订单状态\n');
  const suggestions = suggestSources(root, await analyzeProject(root), '修复订单状态');
  assert.equal(suggestions[0], 'src/api/orders.ts:51-71');
  assert.ok(!suggestions.join().includes('Ignored'));
  assert.throws(() => selectSources(root, ['src/pages/Ignored.vue']));
});

test('local diff uses original line numbers and ordered literal replacements without leaking neighboring lines', (t) => {
  const root = fixture(t);
  const selected = selectSources(root, [file + ':2-3']);
  const result = previewPatch(
    root,
    selected,
    JSON.stringify({ edits: [{ ...edit, before: 'size = 10', after: 'size = 20' }, edit] }),
  );
  assert.equal(result.applied, false);
  assert.match(
    result.diff,
    /@@ -2,2 \+2,2 @@\n-const page = 3;\n-const size = 10;\n\+const page = 1;\n\+const size = 20;\n/,
  );
  assert.doesNotMatch(result.diff, /internal/);
  assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), original);
  fs.appendFileSync(path.join(root, file), '// concurrent change');
  assert.throws(() => previewPatch(root, selected, JSON.stringify({ edits: [edit] })), /changed/);
});

test('malformed, ambiguous, unselected and overlapping edits invalidate the whole proposal', (t) => {
  const root = fixture(t);
  const selected = selectSources(root, [file + ':1-2']);
  const run = (...edits: unknown[]) => previewPatch(root, selected, JSON.stringify({ edits }));
  assert.throws(() => previewPatch(root, selected, 'invalid'), /JSON/);
  assert.throws(() => run(), /empty/);
  for (const bad of [
    { file: 'src/new.ts' },
    { file: '../' + file },
    { file: 'package.json' },
    { before: 'internal' },
    { before: 'not present' },
    { before: 'size = 10' },
    { before: 'page' },
    { before: '3;', after: '3;' },
    { after: '' },
    { after: '\x1b[2J' },
    { after: 'x'.repeat(32769) },
    { reason: undefined },
    { command: 'run' },
  ])
    assert.throws(() => run(edit, { ...edit, ...bad }), Error, JSON.stringify(Object.keys(bad)));
  assert.throws(() => run({ ...edit, before: '3;\n', after: '1;' }), /joins/);
  assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), original);
});

test('CRLF, missing final newline and surrounding context are preserved in a read-only preview', (t) => {
  const root = fixture(t);
  const content = 'a\r\nb\r\nc\r\nd\r\nlast';
  fs.writeFileSync(path.join(root, file), content);
  const result = previewPatch(
    root,
    selectSources(root, [file]),
    JSON.stringify({ edits: [{ ...edit, before: 'last', after: 'end\nextra' }] }),
  );
  assert.match(
    result.diff,
    /@@ -3,3 \+3,4 @@\n c\n d\n-last\n\\ No newline at end of file\n\+end\n\+extra\n\\ No newline/,
  );
  assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), content);
});
