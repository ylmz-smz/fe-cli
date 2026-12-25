import { stripVTControlCharacters } from 'node:util';
import { baseline, type Acceptance } from '../core/acceptance.js';
import { startPatch } from '../core/patch-apply.js';
import { compilePatch, patchRequest } from '../core/patch-preview.js';
import type { Selection } from '../core/patch-source.js';
import { repairTask, type CheckResult, type planCheck } from '../core/run-report.js';
import { askGateway } from '../providers/gateway.js';
import type { Gateway } from '../providers/registry.js';

interface ApplyOptions {
  root: string;
  gateway: Gateway;
  selection: Selection;
  basePrompt: string;
  check: ReturnType<typeof planCheck>;
  acceptance?: Acceptance;
  retries: number;
  signal: AbortSignal;
  confirm: (question: string, signal: AbortSignal) => Promise<boolean>;
  log: (message: string) => void;
}

export async function runApprovedPatch(options: ApplyOptions) {
  const { root, gateway, basePrompt, check, retries, signal, confirm, log } = options;
  const workspace = startPatch(root, options.selection);
  let diagnostic = '';
  let status = 'not run';
  try {
    if (options.acceptance) {
      log('Run before sending source and again after each write: ' + options.acceptance.command);
      if (
        !(await confirm(
          'Run baseline tests with your environment and permissions, including any configured web server?',
          signal,
        ))
      )
        return;
      await baseline(options.acceptance, signal, log);
      workspace.assertCurrent();
    }
    for (let turn = 0; turn <= retries; turn++) {
      signal.throwIfAborted();
      check?.assertManifest();
      const selection = workspace.currentSelection();
      const request = patchRequest(gateway, basePrompt + diagnostic, selection);
      log(turn ? 'Repair ' + turn + ' of ' + retries : 'Patch proposal');
      for (const { file, start, end, text } of selection)
        log('--- ' + file + ':' + start + '-' + end + ' ---\n' + text);
      if (diagnostic) log(diagnostic);
      const destination = gateway.baseUrl + ' (' + gateway.model + ')';
      if (
        !(await confirm(
          'Send these snippets, task, stack and fix-bug Skill' +
            (turn ? ' with displayed diagnostics' : '') +
            ' to ' +
            destination +
            '?',
          signal,
        ))
      ) {
        if (turn) throw new Error('Repair cancelled. Verification still failed.');
        return;
      }
      signal.throwIfAborted();
      workspace.assertCurrent();
      const reply = await askGateway(gateway, request.prompt, signal);
      signal.throwIfAborted();
      const { proposal, snippets } = compilePatch(root, selection, reply);
      for (const edit of proposal.edits) log(edit.file + ' — ' + edit.reason);
      log(proposal.diff);
      log(
        'Apply all listed changes. Local rollback stores full before/after files in ~/.fe-kit/runs/.',
      );
      if (check)
        log(
          'Then run ' +
            check.command +
            ' with your environment and local permissions. Scripts can execute project code, access the network and modify files.',
        );
      else log('No verification requested.');
      if (
        !(await confirm(
          'Apply this entire patch' + (check ? ' and run the listed checks' : '') + '?',
          signal,
        ))
      ) {
        if (turn) throw new Error('Repair declined. Verification still failed.');
        log('Patch declined. No files changed.');
        return;
      }

      signal.throwIfAborted();
      check?.assertManifest();
      status = 'not run';
      workspace.apply(snippets);
      if (!check) return;
      status = 'incomplete';
      const results: CheckResult[] = [];
      await check.run(signal, results, (command) => {
        workspace.assertCurrent();
        log(options.acceptance ? command : 'Running ' + command);
      });
      for (const result of results)
        log(
          result.command +
            ' exit ' +
            result.exitCode +
            '\n' +
            stripVTControlCharacters(result.tail),
        );
      workspace.assertCurrent();
      const failed = results.at(-1);
      if (failed?.exitCode === 0) {
        status = 'passed';
        return;
      }
      status = 'failed';
      if (!failed || failed.exitCode === null || turn === retries)
        throw new Error('Verification failed: ' + check.command);
      diagnostic = repairTask('', failed);
    }
  } finally {
    const { files, rollbackId } = workspace.report();
    if (options.acceptance)
      log(
        'Acceptance: ' +
          options.acceptance.report.status +
          ' ' +
          options.acceptance.report.regression,
      );
    if (files.length) {
      log('Files written by fe-kit: ' + files.join(', '));
      log('Verification: ' + status);
      if (rollbackId) log('Preview rollback: fe-kit ai rollback ' + rollbackId + ' --dry-run');
      else log('No remaining patch changes to restore.');
    }
  }
}
