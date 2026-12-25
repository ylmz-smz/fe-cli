import path from 'node:path';
import { linesOf, maxPatchFile, selectSources, type Selection } from './patch-source.js';
import {
  readVersion,
  replaceVersion,
  reviewState,
  saveRollback,
  type Version,
} from './run-review.js';
import { runGit } from './run-report.js';

// Track only the approved files. Script output and concurrent edits never become rollback targets.
export function startPatch(root: string, initial: Selection) {
  if (runGit(root, 'rev-parse', '--is-inside-work-tree').stdout?.trim() !== 'true')
    throw new Error('--apply requires a trusted Git working tree.');
  const state = reviewState(root);
  const expected = new Map(initial.map((s) => [s.file, s.version]));
  let specs = initial.map((s) => s.file + ':' + s.start + '-' + s.end);
  let rollbackId: string | null = null;
  const written = new Set<string>();

  function assertCurrent() {
    if (reviewState(root) !== state)
      throw new Error('Git HEAD or index changed. Stop and review before retrying.');
    for (const [file, version] of expected) {
      const current = readVersion(root, file);
      if (current?.text !== version.text || current.mode !== version.mode)
        throw new Error('File changed or unsafe. Stopping: ' + file);
    }
  }

  function currentSelection() {
    assertCurrent();
    const selection = selectSources(root, specs);
    for (const { file, version } of selection) {
      if (version.text !== expected.get(file)?.text || version.mode !== expected.get(file)?.mode)
        throw new Error('Source changed during selection: ' + file);
    }
    return selection;
  }

  function apply(snippets: Map<string, string>) {
    const selection = currentSelection();
    const updates = new Map<string, Version>();
    const nextSpecs = selection.map(({ file, start, end, original, version, text, offset }) => {
      const next = snippets.get(file);
      if (next === undefined) return file + ':' + start + '-' + end;
      const crlf = version.text.includes('\r\n');
      if (crlf && version.text.replaceAll('\r\n', '').includes('\n'))
        throw new Error('Mixed line endings. Cannot safely apply: ' + file);
      const result = original.slice(0, offset) + next + original.slice(offset + text.length);
      const raw = crlf ? result.replaceAll('\n', '\r\n') : result;
      if (Buffer.byteLength(raw) > maxPatchFile)
        throw new Error('Patched file exceeds 128 KiB: ' + file);
      updates.set(file, { text: raw, mode: version.mode });
      // Follow line additions and removals without pulling adjacent source into repairs.
      return file + ':' + start + '-' + (start + linesOf(next).length - 1);
    });
    if (!updates.size || updates.size !== snippets.size) throw new Error('Patch scope changed.');
    for (const [file, version] of updates) {
      assertCurrent();
      // Prepare recovery before each rename, but only advertise a successfully written prefix.
      const edits = initial.flatMap(({ file: name, version: before }) => {
        const after = name === file ? version : expected.get(name)!;
        return before.text === after.text ? [] : [{ file: name, before, after }];
      });
      const id = edits.length ? saveRollback(root, state, edits) : null;
      replaceVersion(path.join(root, file), version, true, assertCurrent);
      expected.set(file, version);
      written.add(file);
      rollbackId = id;
    }
    specs = nextSpecs;
    assertCurrent();
  }

  return {
    apply,
    assertCurrent,
    currentSelection,
    report: () => ({ files: [...written], rollbackId }),
  };
}
