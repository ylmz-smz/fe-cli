import assert from 'node:assert/strict';
import test from 'node:test';
import { readEvidence, outcome } from '../src/core/acceptance-report.js';

test('successful exit, skipped tests and unrelated titles do not establish component coverage', () => {
  const file = 'tests/table.test.tsx';
  function read(status: string, fullName = '@pagination resets page', name = file) {
    return readEvidence(
      '/app',
      'component',
      file,
      'pagination',
      {
        success: true,
        testResults: [
          {
            name,
            assertionResults: [{ status, fullName, failureMessages: ['never expose details'] }],
          },
        ],
      },
      0,
    );
  }
  for (const status of ['skipped', 'pending', 'todo']) assert.equal(read(status).status, 'pending');
  assert.equal(read('passed', '@pagination-other').status, 'pending');
  assert.equal(read('passed', '@pagination', 'other.test.tsx').status, 'pending');
  assert.equal(read('passed').status, 'passed');
  assert.equal(read('failed').status, 'failed');
  assert.doesNotMatch(JSON.stringify(read('failed')), /never expose/);
  assert.equal(outcome([read('passed'), read('pending')]), 'pending');
  assert.equal(outcome([read('passed'), read('failed')]), 'failed');
  assert.equal(outcome([]), 'pending');
});

test('browser evidence requires the exact spec, an actual passing result and no runner errors', () => {
  const file = 'e2e/orders.spec.ts';
  function read(
    status: string,
    result: string,
    message = '',
    expectedStatus = 'passed',
    errors: string[] = [],
  ) {
    return readEvidence(
      '/app',
      'browser',
      file,
      'double-submit',
      {
        config: { rootDir: '/app/e2e' },
        errors,
        suites: [
          {
            title: 'orders',
            specs: [],
            suites: [
              {
                title: 'new',
                specs: [
                  {
                    title: '@double-submit saves once',
                    file: 'orders.spec.ts',
                    tests: [
                      {
                        projectName: 'chromium',
                        expectedStatus,
                        status,
                        results: [
                          {
                            status: result,
                            error: { message },
                            attachments: [{ body: 'raw-screenshot' }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      0,
    );
  }
  assert.equal(read('expected', 'passed').status, 'passed');
  assert.equal(read('unexpected', 'failed').status, 'failed');
  assert.equal(
    read('unexpected', 'failed', 'browserType.launch: missing executable').status,
    'pending',
  );
  assert.equal(read('expected', 'failed', '', 'failed').status, 'pending');
  assert.equal(read('flaky', 'passed').status, 'pending');
  assert.equal(read('skipped', 'skipped').status, 'pending');
  assert.equal(read('expected', 'passed', '', 'passed', ['setup failure']).status, 'pending');
  assert.doesNotMatch(
    JSON.stringify(read('unexpected', 'failed', 'raw-message')),
    /raw-message|raw-screenshot/,
  );
  assert.equal(readEvidence('/app', 'browser', file, undefined, {}, 0).status, 'pending');
});
