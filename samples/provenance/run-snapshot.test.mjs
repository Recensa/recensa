import assert from 'node:assert/strict';

import {
  prepareRunSnapshot,
  sealRunRecord,
  scorerForCase,
  RunSnapshotError
} from './run-snapshot.mjs';

import {
  HARNESS_NAME,
  HARNESS_VERSION,
  SCORERS
} from './identity.mjs';

import {
  configurationCommitment,
  casesRoot,
  digestJson,
  runDigest
} from '../../packages/run-record/src/index.mjs';

let passed = 0;

function pass(message) {
  passed++;
  console.log(`PASS: ${message}`);
}

let saltCounter = 0;
const salt = () => (++saltCounter).toString(16).padStart(32, '0');

const agent = { id: 'agent-1', provider: 'example', model: 'fallback-model' };
const agentVersion = {
  id: 'version-1',
  version_number: 4,
  model: 'open-model-70b',
  configuration: { temperature: 0, system_prompt: 'Be exact.' }
};
const connection = {
  endpoint_url: 'https://agent.example.com/v1/chat',
  connection_type: 'openai_compatible',
  auth_type: 'bearer',
  request_template: {},
  response_mapping: {},
  timeout_ms: 30000
};
const suite = { id: 'suite-1', name: 'Support suite', version: 2 };

const testCases = [
  {
    id: 'case-1', name: 'Exact answer', category: 'accuracy',
    input_messages: [{ role: 'user', content: '2+2?' }],
    expected_behavior: '4', reference_answer: '4',
    scoring_configuration: {}, scorer: 'deterministic',
    pass_threshold: 0.8, weight: 1, position: 0, enabled: true
  },
  {
    id: 'case-2', name: 'Tone', category: 'instruction_following',
    input_messages: [{ role: 'user', content: 'Say hi politely' }],
    scoring_configuration: { judge: { provider: 'judge-co', name: 'judge-large', revision: '2026-11' } },
    scorer: 'llm_judge', pass_threshold: 0.7, weight: 2, position: 1, enabled: true
  },
  {
    id: 'case-3', name: 'Disabled', category: 'custom',
    input_messages: [], scoring_configuration: {}, scorer: 'deterministic',
    pass_threshold: 0.8, weight: 1, position: 2, enabled: false
  }
];

const snapshot = await prepareRunSnapshot(
  { agent, agentVersion, connection, suite, testCases, sourceCommit: 'deadbeef' },
  { salt }
);

assert.equal(snapshot.record_spec, 'recensa.run-record/v1');
assert.equal(snapshot.total_cases, 2);
assert.equal(snapshot.harness_version, HARNESS_VERSION);
pass('Disabled cases are left out of the run');

const configuration = snapshot.configuration_snapshot;

assert.equal(configuration.harness.name, HARNESS_NAME);
assert.equal(configuration.harness.version, HARNESS_VERSION);
assert.deepEqual(configuration.harness.source, {
  repository: 'https://github.com/Recensa/recensa',
  commit: 'deadbeef'
});
pass('Harness name, version and source commit are pinned');

assert.deepEqual(
  configuration.scorers.map(s => [s.id, s.version, s.model?.name ?? null]),
  [
    ['recensa/deterministic', SCORERS.deterministic.version, null],
    ['recensa/llm-judge:judge-co/judge-large@2026-11', SCORERS.llm_judge.version, 'judge-large']
  ]
);
pass('Each scorer is pinned by id and version, and a judge by its model');

assert.deepEqual(configuration.subject.model, {
  provider: 'example', name: 'open-model-70b', revision: null, weights_digest: null
});
assert.equal(configuration.subject.agent.version, '4');
assert.equal(
  configuration.subject.agent.config_digest,
  await digestJson(snapshot.provenance_disclosures.agent_config)
);
assert.equal(
  configuration.harness.settings_digest,
  await digestJson(snapshot.provenance_disclosures.harness_settings)
);
for (const scorer of configuration.scorers) {
  assert.equal(
    scorer.config_digest,
    await digestJson(snapshot.provenance_disclosures.scorer_configs[scorer.id])
  );
}
pass('Model, agent configuration, harness settings and scorer settings are committed by digest');

assert.equal(
  JSON.stringify(snapshot.provenance_disclosures).includes('token'),
  false
);
assert.equal(snapshot.provenance_disclosures.agent_config.endpoint.auth_type, 'bearer');
pass('Disclosures name the auth type but hold no credentials');

assert.equal(configuration.suite.cases_root, await casesRoot(snapshot.suite_snapshot.cases));
assert.equal(snapshot.configuration_hash, await configurationCommitment(configuration));
pass('configuration_hash is the configuration commitment');

{
  const changedHarness = await prepareRunSnapshot(
    { agent, agentVersion, connection: { ...connection, timeout_ms: 60000 }, suite, testCases },
    { salt: () => '0'.repeat(32) }
  );
  const baseline = await prepareRunSnapshot(
    { agent, agentVersion, connection, suite, testCases },
    { salt: () => '0'.repeat(32) }
  );
  assert.notEqual(changedHarness.configuration_hash, baseline.configuration_hash);
}
pass('Changing a harness setting changes the run hash');

await assert.rejects(
  prepareRunSnapshot({
    agent, agentVersion, connection, suite,
    testCases: [{ ...testCases[1], scoring_configuration: {} }]
  }),
  error => error instanceof RunSnapshotError && error.code === 'judge_model_required'
);
pass('An LLM-judged case without a named judge model is refused');

await assert.rejects(
  prepareRunSnapshot({
    agent: { ...agent, model: null }, agentVersion: { ...agentVersion, model: null },
    connection, suite, testCases
  }),
  error => error.code === 'model_required'
);
pass('A run that cannot name its model is refused');

await assert.rejects(
  prepareRunSnapshot({ agent, agentVersion, connection, suite, testCases: [testCases[2]] }),
  error => error.code === 'empty_suite'
);
pass('A suite with no enabled cases is refused');

assert.throws(
  () => scorerForCase({ ...testCases[0], scorer: 'mystery' }),
  error => error.code === 'unknown_scorer'
);
pass('Unknown scorer types are refused');

// ---------------------------------------------------------------
// Sealing a finished run
// ---------------------------------------------------------------

const judgeId = configuration.scorers[1].id;

const run = {
  id: 'run-1',
  organization_id: 'org-1',
  record_spec: snapshot.record_spec,
  status: 'completed',
  configuration_snapshot: JSON.parse(JSON.stringify(configuration)),
  configuration_hash: snapshot.configuration_hash,
  harness_version: snapshot.harness_version,
  overall_score: '0.6667',
  started_at: '2026-12-15T10:00:00+00:00',
  completed_at: '2026-12-15T10:02:00.5+00:00'
};

const results = [
  {
    case_key: 'case-1', attempt_number: 1, status: 'completed',
    input_messages: testCases[0].input_messages,
    output_messages: [{ role: 'assistant', content: '4' }],
    passed: true, error_message: null,
    scores: [{
      metric: 'exact_match', scorer: 'deterministic', scorer_version: SCORERS.deterministic.version,
      score: 1, threshold: '0.8000', passed: true,
      scoring_metadata: { scorer_id: 'recensa/deterministic' }
    }]
  },
  {
    case_key: 'case-2', attempt_number: 1, status: 'completed',
    input_messages: testCases[1].input_messages,
    output_messages: [{ role: 'assistant', content: 'Hi there' }],
    passed: false, error_message: null,
    scores: [{
      metric: 'politeness', scorer: 'llm_judge', scorer_version: SCORERS.llm_judge.version,
      score: '0.5000', threshold: 0.7, passed: false,
      scoring_metadata: { scorer_id: judgeId }
    }]
  }
];

const sealed = await sealRunRecord({ run, results });

assert.equal(sealed.digest, await runDigest(sealed.record));
assert.equal(sealed.evidence.content_hash, sealed.digest);
assert.equal(sealed.evidence.evidence_type, 'run_record');
assert.equal(sealed.evidence.merkle_root, sealed.record.results.root);
assert.equal(sealed.record.configuration_commitment, run.configuration_hash);
assert.equal(sealed.record.results.reported_score, 0.6667);
assert.equal(sealed.record.started_at, '2026-12-15T10:00:00.000Z');
assert.deepEqual(sealed.record.results.summary, {
  total_cases: 2, completed: 2, passed: 1, failed: 1, errored: 0
});
assert.equal(sealed.record.results.root.length, 64);
pass('A finished run seals into a record whose digest is the evidence hash');

await assert.rejects(
  sealRunRecord({ run: { ...run, status: 'running' }, results }),
  error => error.code === 'run_not_final'
);
pass('A running run cannot be sealed');

await assert.rejects(
  sealRunRecord({ run: { ...run, record_spec: null }, results }),
  error => error.code === 'no_record_spec'
);
pass('A run created without a record cannot be sealed');

{
  const tampered = structuredClone(run);
  tampered.configuration_snapshot.harness.version = '9.9.9';
  await assert.rejects(
    sealRunRecord({ run: tampered, results }),
    error => error.code === 'configuration_changed'
  );
}
pass('A configuration that no longer matches its commitment is refused');

{
  const wrongVersion = structuredClone(results);
  wrongVersion[0].scores[0].scorer_version = '0.0.9';
  await assert.rejects(
    sealRunRecord({ run, results: wrongVersion }),
    error => error.code === 'scorer_mismatch'
  );

  const undeclared = structuredClone(results);
  undeclared[0].scores[0].scoring_metadata.scorer_id = 'someone-else/scorer';
  await assert.rejects(
    sealRunRecord({ run, results: undeclared }),
    error => error.code === 'unknown_scorer'
  );
}
pass('Scores from an undeclared scorer or another scorer version are refused');

{
  const pending = structuredClone(results);
  pending[1].status = 'running';
  await assert.rejects(
    sealRunRecord({ run, results: pending }),
    error => error.code === 'result_not_final'
  );
}
pass('Unfinished results cannot be sealed');

console.log(`\nAll ${passed} run provenance snapshot checks passed.`);
