import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'fs-extra';
import type { Analysis } from './analyze-project.js';

export const contextPath = '.fe-kit/context.md';

export function renderContext(project: Analysis) {
  const lines = [
    '# Frontend project map',
    '',
    'Read AGENTS.md and nearby implementations first. These are static hints from package.json and file names. Confirm conventions in source before editing.',
    '',
    '## Detected stack',
    '',
  ];
  const list = (label: string, items: (string | undefined)[]) => {
    const values = items.filter(Boolean);
    if (values.length)
      lines.push('- ' + label + ' — ' + values.map((value) => '`' + value + '`').join(', '));
  };
  list('Application', [
    project.appType,
    [project.framework, project.version].filter(Boolean).join(' '),
    project.bundler,
    project.hasTypeScript ? 'TypeScript' : undefined,
    project.router,
    project.stateManagement,
  ]);
  list('Package manager', [project.packageManager]);
  if (project.lockfiles.length > 1) list('Multiple lockfiles', project.lockfiles);
  list('UI', project.uiLibraries);
  list('Styles', project.styles);
  list('Requests and data', [...project.http, ...project.data]);
  list('Forms', project.forms);
  list('Tests', project.testing);
  if (project.vue2) lines.push('- Follow the existing Vue 2 component API and plugin versions.');
  lines.push('', '## Where to look', '');
  list('Entry points', project.entrypoints);
  list('Route registration', project.routeFiles);
  list('Request helpers', project.requestFiles);
  list('Configuration', project.configs);
  list('Existing directories', project.directories);
  for (const [group, files] of Object.entries(project.examples))
    list('Examples in ' + group, files);
  if (!project.directories.length && !project.entrypoints.length)
    lines.push(
      'No conventional source root found. Locate the frontend package before creating files.',
    );
  lines.push('', '## Available validation scripts', '');
  if (project.checks.length) {
    list(
      project.packageManager ? 'Commands' : 'Script names',
      project.checks.map((key) =>
        project.packageManager ? project.packageManager + ' run ' + key : key,
      ),
    );
    lines.push(
      '',
      'Inspect the scripts and select checks relevant to the change. Only report checks actually run.',
    );
  } else
    lines.push(
      'No standard validation scripts detected. Check the package or workspace instructions.',
    );
  if (project.recommendations.length) {
    lines.push('', '## Suggested skills', '');
    for (const { id, reason } of project.recommendations) lines.push('- `' + id + '` — ' + reason);
  }
  return lines.join('\n') + '\n';
}

function marked(body: string) {
  return (
    '<!-- fe-kit context v1 ' + createHash('sha256').update(body).digest('hex') + ' -->\n' + body
  );
}

export async function contextState(root: string, body: string) {
  const file = path.join(root, contextPath);
  const dir = fs.lstatSync(path.dirname(file), { throwIfNoEntry: false });
  if (dir && !dir.isDirectory()) throw new Error('Expected a project directory at .fe-kit');
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return 'missing';
  if (!stat.isFile() || stat.size > 128 * 1024) return 'custom';
  const saved = (await fs.readFile(file, 'utf8')).replaceAll('\r\n', '\n');
  if (saved === marked(body)) return 'current';
  return saved === marked(saved.slice(saved.indexOf('\n') + 1)) ? 'stale' : 'custom';
}

export async function saveContext(root: string, project: Analysis) {
  const body = renderContext(project);
  const state = await contextState(root, body);
  if (state === 'custom' || state === 'current') return state;
  const file = path.join(root, contextPath);
  await fs.ensureDir(path.dirname(file));
  if (state === 'missing') {
    await fs.writeFile(file, marked(body), { flag: 'wx' });
    return 'created';
  }
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temp, marked(body), { flag: 'wx' });
    if ((await contextState(root, body)) !== 'stale') return 'custom';
    await fs.rename(temp, file);
    return 'updated';
  } finally {
    await fs.remove(temp);
  }
}
