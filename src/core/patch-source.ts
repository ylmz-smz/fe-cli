import fs from 'node:fs';
import path from 'node:path';
import type { Analysis } from './analyze-project.js';
import { sourceGroups } from './project-files.js';
import { runGit } from './run-report.js';
import { readVersion } from './run-review.js';

const roots = new Set([
  'src',
  ...Object.values(sourceGroups)
    .flat()
    .map((dir) => dir.split('/')[0]),
]);
export const maxPatchFile = 128 * 1024;
const maxSelection = 32 * 1024;
const maxFiles = 6;

function eligible(file: string, directory = false) {
  const parts = file.split('/');
  return (
    file.length <= 512 &&
    (directory || parts.length > 1) &&
    roots.has(parts[0]) &&
    parts.every(
      (part) =>
        /^[\p{L}\p{N}_()[\].@-]+$/u.test(part) &&
        !part.startsWith('.') &&
        !part.endsWith('.') &&
        !/(?:secret|credential|password|passwd|private[-_]?key|api[-_]?key|token|config|\.min\.|\.d\.ts$)/i.test(
          part,
        ) &&
        !/(^|[-_.])(env|keys?|certs?|node_modules|vendor|dist|coverage|build|generated|fixtures?|mocks?|lock)([-_.]|$)/i.test(
          part,
        ),
    ) &&
    (directory || /\.(?:[cm]?[jt]sx?|vue|s?css|less)$/i.test(file))
  );
}

function sensitive(text: string) {
  return /-----BEGIN [\w ]*PRIVATE KEY-----|(?:api[-_]?key|passw(?:or)?d|secret|token|authorization)["']?\s*[:=]\s*["'\x60][^"'\x60\n]+|bearer\s+[\w.-]{8,}|(?:sk-|gh[pousr]_|github_pat_|AKIA)[\w-]{12,}|:\/\/[^/\s]+:[^/\s]+@/i.test(
    text,
  );
}

// Only use Git's inventory when inside a work tree. No repository is required for a preview.
function inventory(root: string) {
  let dir = root;
  while (!fs.lstatSync(path.join(dir, '.git'), { throwIfNoEntry: false })) {
    const parent = path.dirname(dir);
    if (dir === parent) return;
    dir = parent;
  }
  const result = runGit(
    root,
    'ls-files',
    '-z',
    '--cached',
    '--others',
    '--exclude-standard',
    '--',
    '.',
  );
  if (result.status !== 0 || result.stdout.includes('\uFFFD'))
    throw new Error('Cannot safely list project files for patch preview.');
  return new Set(result.stdout.split('\0').filter((file) => eligible(file)));
}

function packageDirectory(root: string, relative: string) {
  let dir = root;
  for (const part of relative.split('/')) {
    dir = path.join(dir, part);
    if (
      !fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() ||
      fs.lstatSync(path.join(dir, 'package.json'), { throwIfNoEntry: false }) ||
      fs.lstatSync(path.join(dir, '.git'), { throwIfNoEntry: false })
    )
      return;
  }
  return dir;
}

function localNames(root: string) {
  const queue = [...roots];
  const names: string[] = [];
  for (let i = 0; i < queue.length && names.length < 512; i++) {
    const dir = packageDirectory(root, queue[i]);
    if (!dir) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = queue[i] + '/' + entry.name;
      if (entry.isDirectory() && queue.length < 64 && eligible(file, true)) queue.push(file);
      if (entry.isFile() && eligible(file)) names.push(file);
      if (names.length >= 512) break;
    }
  }
  return names;
}

function source(root: string, file: string, files?: Set<string>) {
  if (
    !eligible(file) ||
    (files && !files.has(file)) ||
    !packageDirectory(root, path.posix.dirname(file))
  )
    return;
  const version = readVersion(root, file, maxPatchFile);
  if (!version) return;
  const text = version.text.replaceAll('\r\n', '\n');
  if (!text?.trim() || /[^\P{Cc}\t\n]|\p{Cf}/u.test(text) || sensitive(text)) return;
  return { version, text };
}

export function linesOf(text: string) {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

export function selectSources(root: string, specs: string[]) {
  if (!specs.length || specs.length > maxFiles) throw new Error('Select 1 to 6 source files.');
  const files = inventory(root);
  const seen = new Set<string>();
  let bytes = 0;
  return specs.map((spec) => {
    const match = /^([^:]+)(?::([1-9]\d*)-([1-9]\d*))?$/.exec(spec);
    if (!match) throw new Error('Use --source file or --source file:start-end.');
    const file = match[1];
    if (seen.has(file)) throw new Error('Select one range per file.');
    seen.add(file);
    const input = source(root, file, files);
    if (!input)
      throw new Error(
        'Source unavailable, unsafe, sensitive or over 128 KiB. Choose another --source.',
      );
    const { text: original, version } = input;
    const lines = linesOf(original);
    const start = Number(match[2] ?? 1);
    const end = Number(match[3] ?? lines.length);
    if (end < start || end > lines.length) throw new Error('Invalid source line range.');
    const text = lines.slice(start - 1, end).join('');
    bytes += Buffer.byteLength(text);
    if (!text.trim() || bytes > maxSelection)
      throw new Error('Select non-empty snippets totaling at most 32 KiB.');
    return {
      file,
      start,
      end,
      text,
      original,
      version,
      offset: lines.slice(0, start - 1).join('').length,
    };
  });
}

export type Selection = ReturnType<typeof selectSources>;

// A bounded local search. Unselected candidates never enter the model request.
export function suggestSources(root: string, project: Analysis, task: string) {
  const files = inventory(root);
  const mapped = [
    ...project.entrypoints,
    ...project.requestFiles,
    ...Object.values(project.examples).flat(),
  ];
  const names = new Set(
    [...mapped, ...(files ?? localNames(root))].filter((file) => eligible(file)),
  );
  const terms: string[] = task.toLowerCase().match(/[a-z0-9_]{2,}/g) ?? [];
  for (const m of task.matchAll(/(?=(\p{Script=Han}{2}))/gu)) terms.push(m[1]);
  const keywords = [...new Set(terms)].slice(0, 16);
  const score = (value: string) => keywords.filter((word) => value.includes(word)).length;
  const ranked = [...names]
    .map((file) => ({ file, rank: score(file.toLowerCase()) * 3 }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 128);
  const candidates = [];
  for (const { file, rank } of ranked) {
    const text = source(root, file, files)?.text;
    if (!text) continue;
    const lines = linesOf(text);
    const hit = lines.findIndex((line) => score(line.toLowerCase()) > 0);
    const start = Math.max(1, hit + 1 - 20);
    const end = Math.min(lines.length, start + 59);
    const snippet = lines.slice(start - 1, end).join('');
    if (!snippet.trim() || Buffer.byteLength(snippet) > maxSelection) continue;
    candidates.push({
      source: file + ':' + start + '-' + end,
      rank: rank + score(text.toLowerCase()),
    });
  }
  return candidates
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 12)
    .map((c) => c.source);
}
