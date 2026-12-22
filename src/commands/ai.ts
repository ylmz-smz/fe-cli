import path from 'node:path';
import fs from 'fs-extra';
import { analyzeProject, ruleContext } from '../core/analyze-project.js';
import { getSkillCatalog } from '../skills/catalog.js';
import { suggestWorkflow } from '../skills/config.js';
import { contextState, renderContext, saveContext } from '../core/project-context.js';
import { loadRuleSources } from '../core/rule-writers.js';
import { resolveEnhanceDefaults } from '../core/resolve-enhance-defaults.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { getDefaultProvider, discover } from '../providers/discovery.js';
import { readJsonSafe } from '../utils/fs.js';
import { mcpTarget, skillTarget } from '../adapters/shared.js';
import { getMcpById } from '../mcp/catalog.js';
import type { SkillsMeta, McpMeta } from '../types/fe-kit-config.js';

export async function analyzeCommand({ json }: { json?: boolean }) {
  const project = await analyzeProject(process.cwd());
  if (json) console.log(JSON.stringify(project, null, 2));
  else
    console.table(
      Object.fromEntries(
        Object.entries({
          ...project,
          examples: Object.values(project.examples).flat(),
          recommendations: project.recommendations.map((r) => r.id + ' (' + r.reason + ')'),
        }).map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : (value ?? '-')]),
      ),
    );
}

export async function doctorCommand({ json }: { json?: boolean }) {
  try {
    await checkProject(json);
  } catch (error) {
    if (!json) throw error;
    const message = error instanceof Error ? error.message : String(error);
    console.log(JSON.stringify({ runtimeVerified: false, issues: [message] }, null, 2));
    process.exitCode = 1;
  }
}

async function checkProject(json?: boolean) {
  const root = process.cwd();
  const project = await analyzeProject(root);
  const { devTools, hasSavedSkills, hasSavedMcpServers } = await resolveEnhanceDefaults(root);
  const issues: string[] = [];
  const check = (file: string) => {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || !stat.size)
      issues.push('Missing or empty: ' + path.relative(root, file));
  };
  if (!devTools.length && (hasSavedSkills || hasSavedMcpServers)) {
    issues.push('Missing or invalid editor selection in .fe-kit/tools.json');
  }
  if (devTools.length) {
    check(path.join(root, 'AGENTS.md'));
    const rules = await loadRuleSources(project.framework, ruleContext(project));
    const skills = await readJsonSafe<SkillsMeta>(path.join(root, '.fe-kit/skills.json'));
    const mcp = await readJsonSafe<McpMeta>(path.join(root, '.fe-kit/mcp.json'));
    if (!skills || !Array.isArray(skills.enabled))
      issues.push('Missing or invalid .fe-kit/skills.json');
    if (!mcp || !Array.isArray(mcp.enabled)) issues.push('Missing or invalid .fe-kit/mcp.json');
    for (const skill of skills?.enabled ?? []) {
      if (!skill.targets?.length)
        issues.push('No supported editor for selected skill: ' + skill.id);
    }
    for (const tool of devTools) {
      const dir =
        tool === 'vscode'
          ? '.github/instructions'
          : tool === 'idea'
            ? '.idea/fe-kit/rules'
            : path.join(TOOL_CONFIG_PATHS[tool], 'rules');
      const ext =
        tool === 'vscode'
          ? '.instructions.md'
          : ['cursor', 'codebuddy-cn'].includes(tool)
            ? '.mdc'
            : '.md';
      for (const rule of rules) check(path.join(root, dir, rule.category + '-' + rule.name + ext));
      for (const skill of skills?.enabled ?? []) {
        if (!skill.targets?.includes(tool)) continue;
        const target = skillTarget(root, tool, skill.id);
        if (target) check(target);
        else issues.push('Unsupported skill target: ' + tool + '/' + skill.id);
      }
      for (const entry of mcp?.enabled ?? []) {
        if (entry.adapterStatus?.[tool] !== 'written') continue;
        const { file, section } = mcpTarget(root, tool);
        const config = await readJsonSafe<Record<string, Record<string, unknown>>>(file);
        if (!config?.[section]?.[entry.id]) issues.push('Missing MCP: ' + tool + '/' + entry.id);
        for (const name of getMcpById(entry.id)?.requiredEnv ?? []) {
          if (!process.env[name]?.trim()) issues.push('Missing environment variable: ' + name);
        }
      }
    }
  }
  const context = await contextState(root, renderContext(project));
  if (context === 'stale')
    issues.push('Outdated .fe-kit/context.md. Run fe-kit ai context --write.');
  const provider = await getDefaultProvider();
  if (provider) {
    const row = (await discover()).find((entry) => entry.id === provider);
    if (row?.type === 'gateway') {
      if (row.status !== 'configured') issues.push('Missing gateway credential: ' + row.apiKeyEnv);
    } else if (!row?.file || !row.args) issues.push('Default provider missing: ' + provider);
  }
  const result = {
    context,
    editors: devTools,
    defaultProvider: provider ?? null,
    runtimeVerified: false,
    issues,
  };
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log('Project map:', context);
    console.log('Editors:', devTools.join(', ') || 'No managed AI configuration');
    console.log('Default provider:', provider ?? 'none', '(runtime not tested)');
    for (const issue of issues) console.log('! ' + issue);
    if (!issues.length) console.log('No static configuration errors detected.');
  }
  if (issues.length) process.exitCode = 1;
}

export async function contextCommand({ write }: { write?: boolean }) {
  const root = process.cwd();
  const project = await analyzeProject(root);
  if (!write) {
    process.stdout.write(renderContext(project));
    return;
  }
  const result = await saveContext(root, project);
  if (result === 'custom')
    throw new Error(
      'Preserved custom .fe-kit/context.md. Run fe-kit ai context to preview the current map.',
    );
  console.log('.fe-kit/context.md', result);
}

export async function skillsCommand({ json, task }: { json?: boolean; task?: string }) {
  const root = process.cwd();
  const project = (await fs.pathExists(path.join(root, 'package.json')))
    ? await analyzeProject(root)
    : undefined;
  const selected = project ? (await resolveEnhanceDefaults(root)).skills : [];
  const workflow = task ? suggestWorkflow(task) : undefined;
  const skills = getSkillCatalog().map(({ id, description, version }) => ({
    id,
    version: version ?? null,
    selected: selected.includes(id),
    reason: project?.recommendations.find((item) => item.id === id)?.reason ?? null,
    description,
  }));
  if (json) console.log(JSON.stringify({ workflow: workflow ?? null, skills }, null, 2));
  else {
    if (task) console.log('Suggested workflow:', workflow ?? 'No clear match');
    console.table(
      skills.map(({ id, selected, reason }) => ({ id, selected, recommended: reason ?? '' })),
    );
    if (workflow) console.log(skills.find((entry) => entry.id === workflow)?.description);
  }
}
