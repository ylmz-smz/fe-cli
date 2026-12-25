import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGit } from './run-report.js';

export type Version = { text: string; mode: number };
type Edit = { file: string; before: Version | null; after: Version | null };
type RecordData = { root: string; state: string; edits: Edit[] };

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 32);
const same = (a: Version | null, b: Version | null) => a?.text === b?.text && a?.mode === b?.mode;
const maxFile = 1024 * 1024;
const maxTotal = 32 * maxFile;

function git(root: string, ...args: string[]) {
  const result = runGit(root, ...args);
  if (result.status !== 0 || result.stdout.includes('\uFFFD'))
    throw new Error('Cannot inspect the Git workspace for review or rollback.');
  return result.stdout;
}

export function reviewState(root: string) {
  const head = runGit(root, 'rev-parse', '--verify', '-q', 'HEAD');
  if (head.status !== 0 && head.status !== 1) throw new Error('Cannot read Git HEAD.');
  return hash(head.stdout + '\0' + git(root, 'ls-files', '--stage', '-z', '--', '.'));
}

function eligible(file: string) {
  return (
    !/[\\:\p{Cc}\p{Cf}]/u.test(file) &&
    file
      .split('/')
      .every(
        (part) =>
          part &&
          !part.startsWith('.') &&
          !/(^|[-_.])(node_modules|secrets?|credentials?|service[-_]?account|private[-_]?key|auth[-_]?token)([-_.]|$)/i.test(
            part,
          ),
      ) &&
    /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|css|scss|sass|less|jsonc?|mdx?|ya?ml|graphql|gql)$/i.test(
      file,
    )
  );
}

// undefined means unsafe or outside the review scope. null means absent.
export function readVersion(
  root: string,
  file: string,
  limit = maxFile,
): Version | null | undefined {
  if (!eligible(file)) return;
  let dir = root;
  for (const part of file.split('/').slice(0, -1)) {
    dir = path.join(dir, part);
    const parent = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (!parent) return null;
    if (!parent.isDirectory()) return;
  }
  const target = path.join(root, file);
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || stat.mode & 0o7000) return;
  // Reject a file swapped between the path checks and opening the descriptor.
  const fd = fs.openSync(
    target,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
  );
  let bytes: Buffer;
  try {
    const opened = fs.fstatSync(fd);
    if (
      opened.dev !== stat.dev ||
      opened.ino !== stat.ino ||
      opened.nlink !== 1 ||
      opened.size > limit ||
      !opened.isFile()
    )
      return;
    bytes = fs.readFileSync(fd);
    if (bytes.length > limit) return;
  } finally {
    fs.closeSync(fd);
  }
  const text = bytes.toString('utf8');
  if (bytes.includes(0) || !Buffer.from(text).equals(bytes)) return;
  return { text, mode: stat.mode & 0o777 };
}

function inventory(root: string) {
  const names = git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '.')
    .split('\0')
    .filter(Boolean);
  if (names.length > 20000)
    throw new Error('Review exceeds 20000 files. Run in a smaller package.');
  const files = new Map<string, ReturnType<typeof readVersion>>();
  let total = 0;
  for (const file of names) {
    const version = readVersion(root, file);
    if (version) total += Buffer.byteLength(version.text);
    if (total > maxTotal) throw new Error('Review exceeds 32 MiB. Run in a smaller package.');
    files.set(file, version);
  }
  return files;
}

function diff(edits: Edit[]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-diff-'));
  try {
    for (const side of ['before', 'after'] as const) {
      fs.mkdirSync(path.join(tmp, side));
      for (const edit of edits) {
        const version = edit[side];
        if (!version) continue;
        const target = path.join(tmp, side, edit.file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, version.text, {
          flag: 'wx',
          mode: 0o600 | (version.mode & 0o100),
        });
      }
    }
    const result = runGit(
      tmp,
      '-c',
      'core.quotePath=false',
      'diff',
      '--no-index',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      '--no-prefix',
      '--no-renames',
      '--',
      'before',
      'after',
    );
    if (result.status !== 0 && result.status !== 1) return { diff: '', truncated: true };
    return { diff: result.stdout.slice(0, 65536), truncated: result.stdout.length > 65536 };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function recordPath(root: string, id: string, create = false) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid rollback ID.');
  const base = path.join(fs.realpathSync(os.homedir()), '.fe-kit');
  const dir = path.join(base, 'runs');
  const relative = path.relative(fs.realpathSync(root), dir);
  if (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
    throw new Error('Review storage must be outside the project.');
  for (const folder of [base, dir]) {
    if (!fs.lstatSync(folder, { throwIfNoEntry: false })) {
      if (!create) throw new Error('Review record not found.');
      fs.mkdirSync(folder, { mode: 0o700 });
    }
    if (!fs.lstatSync(folder).isDirectory()) throw new Error('Unsafe review storage directory.');
  }
  return path.join(dir, id + '.json');
}

export function saveRollback(root: string, initialState: string, edits: Edit[]) {
  const data = JSON.stringify({ root, state: initialState, edits });
  const id = hash(data);
  const target = recordPath(root, id, true);
  if (!fs.existsSync(target)) fs.writeFileSync(target, data, { flag: 'wx', mode: 0o600 });
  else if (!fs.lstatSync(target).isFile() || fs.readFileSync(target, 'utf8') !== data)
    throw new Error('Invalid existing review record.');
  return id;
}

export function startReview(root: string) {
  const initialState = reviewState(root);
  const original = inventory(root);
  const ignored = new Set(
    git(
      root,
      'ls-files',
      '--others',
      '--ignored',
      '--exclude-standard',
      '--directory',
      '-z',
      '--',
      '.',
    ).split('\0'),
  );
  return (changed: { file: string }[] | null) => {
    if (!changed) throw new Error('Git changes unavailable for review.');
    const changedFiles = new Set(changed.map((item) => item.file));
    const current = inventory(root);
    const edits: Edit[] = [];
    const skipped: string[] = [];
    for (const file of new Set([...original.keys(), ...current.keys(), ...changedFiles])) {
      const before = original.has(file) ? original.get(file) : null;
      const after = current.has(file) ? current.get(file) : readVersion(root, file);
      const hidden =
        !original.has(file) &&
        (ignored.has(file) ||
          file.split('/').some((_, i, parts) => ignored.has(parts.slice(0, i).join('/') + '/')));
      if (hidden || before === undefined || after === undefined || (!current.has(file) && after)) {
        if (changedFiles.has(file)) skipped.push(file);
        continue;
      }
      if (!same(before, after)) edits.push({ file, before, after });
    }
    const indexChanged = reviewState(root) !== initialState;
    let rollbackId: string | null = null;
    if (edits.length && !indexChanged) {
      rollbackId = saveRollback(root, initialState, edits);
    }
    return {
      files: edits.map((edit) => edit.file),
      skipped,
      indexChanged,
      rollbackId,
      ...diff(edits),
    };
  };
}

export function prepareRollback(root: string, id: string) {
  const source = recordPath(root, id);
  if (!fs.lstatSync(source, { throwIfNoEntry: false })?.isFile())
    throw new Error('Review record not found.');
  const data = fs.readFileSync(source, 'utf8');
  if (hash(data) !== id) throw new Error('Review record changed.');
  const record: RecordData = JSON.parse(data);
  function assertUnchanged({ file, after }: Edit) {
    const version = readVersion(root, file);
    if (version === undefined || !same(version, after))
      throw new Error('File changed or unsafe. Rollback refused: ' + file);
  }
  function check() {
    if (record.root !== root || record.state !== reviewState(root))
      throw new Error('Project, HEAD or index changed. Rollback refused.');
    for (const edit of record.edits) assertUnchanged(edit);
  }
  check();
  return {
    files: record.edits.map((edit) => edit.file),
    ...diff(
      record.edits.map(({ file, before, after }) => ({ file, before: after, after: before })),
    ),
    apply() {
      check();
      // Recheck after confirmation, and again immediately before each replace/remove.
      for (const edit of record.edits) {
        const { file, before, after } = edit;
        const target = path.join(root, file);
        if (!before) {
          assertUnchanged(edit);
          fs.unlinkSync(target);
          continue;
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        replaceVersion(target, before, Boolean(after), () => assertUnchanged(edit));
      }
    },
  };
}

export function replaceVersion(
  target: string,
  version: Version,
  existing: boolean,
  check: () => void,
) {
  const tmp = path.join(path.dirname(target), '.fe-kit-' + randomUUID() + '.tmp');
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, version.text);
      fs.fchmodSync(fd, version.mode);
    } finally {
      fs.closeSync(fd);
    }
    check();
    if (existing) fs.renameSync(tmp, target);
    else fs.linkSync(tmp, target);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
