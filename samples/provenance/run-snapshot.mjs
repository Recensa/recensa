import {
  RUN_RECORD_SPEC,
  RunRecordError,
  buildRunBundle,
  buildRunRecord,
  casesRoot,
  configurationCommitment,
  digestJson,
  normalizeConfiguration
} from '../../packages/run-record/src/index.mjs';

import {
  HARNESS_DEFAULTS,
  HARNESS_NAME,
  HARNESS_REPOSITORY,
  HARNESS_VERSION,
  PRODUCER_NAME,
  SCORERS
} from './identity.mjs';

export class RunSnapshotError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RunSnapshotError';
    this.code = code;
  }
}

function randomSalt() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function plainJson(value) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

function judgeModel(testCase) {
  const judge = testCase.scoring_configuration?.judge;

  if (!judge || typeof judge.name !== 'string' || judge.name.trim() === '') {
    throw new RunSnapshotError(
      'judge_model_required',
      `Test case "${testCase.name}" uses an LLM judge but names no judge model`
    );
  }

  return {
    provider: typeof judge.provider === 'string' && judge.provider ? judge.provider : null,
    name: judge.name,
    revision: typeof judge.revision === 'string' && judge.revision ? judge.revision : null,
    weights_digest: null
  };
}

// One scorer identity per distinct scorer the suite uses. An LLM
// judge is a different scorer for each judge model.
export function scorerForCase(testCase) {
  const definition = SCORERS[testCase.scorer];

  if (!definition) {
    throw new RunSnapshotError(
      'unknown_scorer',
      `Test case "${testCase.name}" uses an unknown scorer`
    );
  }

  const model = definition.requiresModel ? judgeModel(testCase) : null;

  const id = model
    ? `${definition.idPrefix}:${model.provider ?? 'unknown'}/${model.name}${model.revision ? `@${model.revision}` : ''}`
    : definition.idPrefix;

  return {
    id,
    type: testCase.scorer,
    name: definition.name,
    version: definition.version,
    model,
    settings: { scorer: definition.idPrefix, version: definition.version }
  };
}

function caseContent(testCase) {
  return plainJson({
    name: testCase.name,
    description: testCase.description ?? null,
    category: testCase.category,
    input_messages: testCase.input_messages ?? [],
    expected_behavior: testCase.expected_behavior ?? null,
    reference_answer: testCase.reference_answer ?? null,
    scoring_configuration: testCase.scoring_configuration ?? {},
    pass_threshold: testCase.pass_threshold,
    weight: testCase.weight,
    position: testCase.position
  });
}

// Builds the immutable inputs of a new evaluation run: everything a
// buyer needs to know about what ran, under which harness, against
// which scorers. The returned row fields go straight into
// public.evaluation_runs.
export async function prepareRunSnapshot(
  {
    agent,
    agentVersion,
    connection,
    suite,
    testCases,
    sourceCommit = null
  },
  { salt = randomSalt } = {}
) {
  const cases = (testCases ?? []).filter(testCase => testCase.enabled !== false);

  if (cases.length === 0) {
    throw new RunSnapshotError('empty_suite', 'The test suite has no enabled test cases');
  }

  const modelName = agentVersion.model ?? agent.model;

  if (!modelName) {
    throw new RunSnapshotError(
      'model_required',
      'The agent version names no model, so the run could not say what ran'
    );
  }

  const scorers = new Map();
  const caseLeaves = [];

  for (const testCase of cases) {
    const scorer = scorerForCase(testCase);
    scorers.set(scorer.id, scorer);

    caseLeaves.push({
      key: testCase.id,
      salt: salt(),
      scorer_id: scorer.id,
      case: caseContent(testCase)
    });
  }

  const agentConfig = plainJson({
    agent_id: agent.id,
    agent_version_id: agentVersion.id,
    version_number: agentVersion.version_number,
    model: modelName,
    configuration: agentVersion.configuration ?? {},
    endpoint: {
      url: connection.endpoint_url,
      connection_type: connection.connection_type,
      auth_type: connection.auth_type,
      request_template: connection.request_template ?? {},
      response_mapping: connection.response_mapping ?? {}
    }
  });

  const harnessSettings = plainJson({
    ...HARNESS_DEFAULTS,
    timeout_ms: connection.timeout_ms
  });

  const scorerConfigs = {};

  for (const scorer of scorers.values()) {
    scorerConfigs[scorer.id] = scorer.settings;
  }

  const configuration = normalizeConfiguration({
    subject: {
      model: {
        provider: agent.provider ?? null,
        name: modelName,
        revision: null,
        weights_digest: null
      },
      agent: {
        id: agent.id,
        version: String(agentVersion.version_number),
        config_digest: await digestJson(agentConfig)
      }
    },
    harness: {
      name: HARNESS_NAME,
      version: HARNESS_VERSION,
      source: sourceCommit
        ? { repository: HARNESS_REPOSITORY, commit: sourceCommit }
        : null,
      settings_digest: await digestJson(harnessSettings)
    },
    scorers: await Promise.all(
      [...scorers.values()].map(async scorer => ({
        id: scorer.id,
        type: scorer.type,
        name: scorer.name,
        version: scorer.version,
        model: scorer.model,
        config_digest: await digestJson(scorer.settings)
      }))
    ),
    suite: {
      id: suite.id,
      name: suite.name,
      version: String(suite.version),
      case_count: caseLeaves.length,
      cases_root: await casesRoot(caseLeaves)
    }
  });

  return {
    record_spec: RUN_RECORD_SPEC,
    configuration_snapshot: configuration,
    suite_snapshot: { cases: caseLeaves },
    provenance_disclosures: {
      agent_config: agentConfig,
      harness_settings: harnessSettings,
      scorer_configs: scorerConfigs
    },
    harness_version: HARNESS_VERSION,
    configuration_hash: await configurationCommitment(configuration),
    total_cases: caseLeaves.length
  };
}

const TERMINAL_RUN_STATUSES = ['completed', 'partial', 'failed', 'cancelled'];

function resultLeaf(result, scorersById) {
  if (!['completed', 'error', 'cancelled'].includes(result.status)) {
    throw new RunSnapshotError(
      'result_not_final',
      `Result for case ${result.case_key} is still ${result.status}`
    );
  }

  const scores = (result.scores ?? []).map(score => {
    const scorerId = score.scoring_metadata?.scorer_id;
    const scorer = scorersById.get(scorerId);

    if (!scorer) {
      throw new RunSnapshotError(
        'unknown_scorer',
        `A score for case ${result.case_key} names a scorer this run did not declare`
      );
    }

    if (score.scorer_version !== scorer.version || score.scorer !== scorer.type) {
      throw new RunSnapshotError(
        'scorer_mismatch',
        `A score for case ${result.case_key} came from ${score.scorer} ${score.scorer_version}, not the declared ${scorer.type} ${scorer.version}`
      );
    }

    return {
      scorer_id: scorer.id,
      metric: score.metric,
      score: Number(score.score),
      threshold: score.threshold === null || score.threshold === undefined ? null : Number(score.threshold),
      passed: score.passed ?? null
    };
  });

  return {
    case_key: result.case_key,
    attempt: result.attempt_number,
    status: result.status,
    input: plainJson(result.input_messages ?? []),
    output: plainJson(result.output_messages ?? []),
    passed: result.passed ?? null,
    scores,
    error: result.error_message ?? null
  };
}

// Seals a finished run: rebuilds its record from the frozen
// configuration and its results, and returns the evidence row whose
// content_hash is the run's digest, the value to anchor on chain.
export async function sealRunRecord({ run, results }) {
  if (run.record_spec !== RUN_RECORD_SPEC) {
    throw new RunSnapshotError(
      'no_record_spec',
      'This run was created before run records existed and cannot be sealed'
    );
  }

  if (!TERMINAL_RUN_STATUSES.includes(run.status)) {
    throw new RunSnapshotError('run_not_final', `The run is still ${run.status}`);
  }

  const configuration = normalizeConfiguration(run.configuration_snapshot);

  if ((await configurationCommitment(configuration)) !== run.configuration_hash) {
    throw new RunSnapshotError(
      'configuration_changed',
      'The run configuration no longer matches its commitment'
    );
  }

  const scorersById = new Map(configuration.scorers.map(scorer => [scorer.id, scorer]));

  let record;
  let digest;

  try {
    ({ record, digest } = await buildRunRecord({
      runId: run.id,
      producer: { name: PRODUCER_NAME, version: run.harness_version },
      status: run.status,
      configuration,
      results: results.map(result => resultLeaf(result, scorersById)),
      reportedScore:
        run.overall_score === null || run.overall_score === undefined
          ? null
          : Number(run.overall_score),
      startedAt: run.started_at,
      completedAt: run.completed_at
    }));
  } catch (error) {
    if (error instanceof RunRecordError) {
      throw new RunSnapshotError('invalid_record', error.message);
    }

    throw error;
  }

  return {
    record,
    digest,
    evidence: {
      organization_id: run.organization_id,
      run_id: run.id,
      evidence_type: 'run_record',
      schema_version: RUN_RECORD_SPEC,
      hash_algorithm: 'sha256',
      content_hash: digest,
      merkle_root: record.results.root,
      manifest: record,
      record_count: record.results.count
    }
  };
}

// Packages a sealed run for a buyer: the record from the evidence
// row, its confirmed anchors, the configuration the record's digests
// commit to, and the chosen cases and results. Test cases default to
// undisclosed, so a private test set stays private.
export async function exportRunBundle({
  run,
  evidence,
  results,
  anchors = [],
  discloseCases = 'none',
  discloseResults = 'all',
  discloseConfiguration = true
}) {
  if (evidence?.evidence_type !== 'run_record' || evidence.run_id !== run.id) {
    throw new RunSnapshotError('not_sealed', 'This run has no sealed run record');
  }

  const record = evidence.manifest;
  const scorersById = new Map(
    record.configuration.scorers.map(scorer => [scorer.id, scorer])
  );

  const bundle = await buildRunBundle({
    record,
    anchors: anchors
      .filter(anchor => anchor.status === 'confirmed' && anchor.commitment_hash === evidence.content_hash)
      .map(anchor => ({
        chain: 'kaspa',
        network: anchor.network,
        transaction_id: anchor.transaction_id
      })),
    ...(discloseConfiguration
      ? {
          agentConfig: run.provenance_disclosures.agent_config,
          harnessSettings: run.provenance_disclosures.harness_settings,
          scorerConfigs: run.provenance_disclosures.scorer_configs
        }
      : {}),
    cases: run.suite_snapshot.cases,
    results: results.map(result => resultLeaf(result, scorersById)),
    discloseCases,
    discloseResults
  });

  if (bundle.run_digest !== evidence.content_hash) {
    throw new RunSnapshotError(
      'record_changed',
      'The sealed record no longer hashes to its evidence digest'
    );
  }

  return bundle;
}
