// Regenerates examples/run-bundle.json, the reference test vector.
// It describes a run produced by some other evaluation platform,
// not Recensa, to show the format is platform-neutral.
//
//   node packages/run-record/examples/make-example.mjs

import { writeFile } from 'node:fs/promises';

import {
  buildRunBundle,
  buildRunRecord,
  casesRoot,
  digestJson,
  normalizeConfiguration
} from '../src/index.mjs';

const salt = n => n.toString(16).padStart(32, '0');

const agentConfig = { system_prompt: 'Answer with the number only.', temperature: 0 };
const harnessSettings = { epochs: 1, max_retries: 2, sandbox: 'none' };
const scorerConfigs = {
  'match': { ignore_case: true, location: 'exact' },
  'model_graded_qa:judge-lab/judge-large@2026-10': { template: 'default', grade_pattern: 'GRADE: ([CI])' }
};

const cases = [
  {
    key: 'arith-001', salt: salt(1), scorer_id: 'match',
    case: { input: [{ role: 'user', content: 'What is 17 + 25?' }], target: '42' }
  },
  {
    key: 'arith-002', salt: salt(2), scorer_id: 'match',
    case: { input: [{ role: 'user', content: 'What is 9 x 7?' }], target: '63' }
  },
  {
    key: 'explain-001', salt: salt(3), scorer_id: 'model_graded_qa:judge-lab/judge-large@2026-10',
    case: { input: [{ role: 'user', content: 'Explain carrying in addition to a child.' }], target: 'Mentions place value' }
  }
];

const configuration = normalizeConfiguration({
  subject: {
    model: {
      provider: 'self-hosted',
      name: 'open-model-70b-instruct',
      revision: 'v1.1',
      weights_digest: await digestJson({ example: 'weights manifest' })
    },
    agent: { id: null, version: null, config_digest: await digestJson(agentConfig) }
  },
  harness: {
    name: 'inspect_ai',
    version: '0.3.150',
    source: { repository: 'https://github.com/UKGovernmentBEIS/inspect_ai', commit: '0000000000000000000000000000000000000000' },
    settings_digest: await digestJson(harnessSettings)
  },
  scorers: [
    { id: 'match', type: 'deterministic', name: 'match', version: '0.3.150', model: null, config_digest: await digestJson(scorerConfigs.match) },
    {
      id: 'model_graded_qa:judge-lab/judge-large@2026-10', type: 'llm_judge', name: 'model_graded_qa', version: '0.3.150',
      model: { provider: 'judge-lab', name: 'judge-large', revision: '2026-10', weights_digest: null },
      config_digest: await digestJson(scorerConfigs['model_graded_qa:judge-lab/judge-large@2026-10'])
    }
  ],
  suite: { id: null, name: 'arithmetic-mini', version: '1', case_count: 3, cases_root: await casesRoot(cases) }
});

const results = [
  {
    case_key: 'arith-001', attempt: 1, status: 'completed',
    input: cases[0].case.input, output: [{ role: 'assistant', content: '42' }],
    passed: true, scores: [{ scorer_id: 'match', metric: 'accuracy', score: 1, threshold: null, passed: true }], error: null
  },
  {
    case_key: 'arith-002', attempt: 1, status: 'completed',
    input: cases[1].case.input, output: [{ role: 'assistant', content: '64' }],
    passed: false, scores: [{ scorer_id: 'match', metric: 'accuracy', score: 0, threshold: null, passed: false }], error: null
  },
  {
    case_key: 'explain-001', attempt: 1, status: 'completed',
    input: cases[2].case.input, output: [{ role: 'assistant', content: 'When a column adds up to ten or more...' }],
    passed: true,
    scores: [{ scorer_id: 'model_graded_qa:judge-lab/judge-large@2026-10', metric: 'accuracy', score: 1, threshold: null, passed: true }],
    error: null
  }
];

const { record } = await buildRunRecord({
  runId: 'example-platform/run/7f3c',
  producer: { name: 'example-eval-platform', version: '2.4.0' },
  status: 'completed',
  configuration,
  results,
  reportedScore: 0.6667,
  startedAt: '2026-12-01T09:00:00.000Z',
  completedAt: '2026-12-01T09:03:12.000Z'
});

const bundle = await buildRunBundle({
  record,
  anchors: [],
  agentConfig,
  harnessSettings,
  scorerConfigs,
  cases,
  results,
  discloseCases: ['arith-002'],
  discloseResults: 'all'
});

await writeFile(
  new URL('./run-bundle.json', import.meta.url),
  `${JSON.stringify(bundle, null, 2)}\n`
);

console.log(bundle.run_digest);
