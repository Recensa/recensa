import { canonicalize } from './canonical-json.mjs';
import { digestJson, HEX_DIGEST } from './digest.mjs';
import { merkleRoot } from './merkle.mjs';

export const RUN_RECORD_SPEC = 'recensa.run-record/v1';

export const RUN_STATUSES = Object.freeze([
  'completed',
  'partial',
  'failed',
  'cancelled'
]);

export const RESULT_STATUSES = Object.freeze([
  'completed',
  'error',
  'cancelled'
]);

const MAX_TEXT = 512;
const SALT = /^[a-f0-9]{32}$/;
// Timestamps are UTC with millisecond precision, exactly as
// Date.prototype.toISOString() writes them, so every producer
// serializes the same instant to the same bytes.
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class RunRecordError extends Error {
  constructor(path, message) {
    super(`${path}: ${message}`);
    this.name = 'RunRecordError';
    this.path = path;
  }
}

// ---------------------------------------------------------------
// Field validators. Each returns the value in its normalized form
// or throws a RunRecordError naming the offending path.
// ---------------------------------------------------------------

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function object(value, path) {
  if (!isObject(value)) {
    throw new RunRecordError(path, 'must be an object');
  }

  return value;
}

function onlyKeys(value, path, allowed) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new RunRecordError(`${path}.${key}`, 'is not part of the record format');
    }
  }
}

function text(value, path) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RunRecordError(path, 'must be a non-empty string');
  }

  if (value.length > MAX_TEXT) {
    throw new RunRecordError(path, `must be at most ${MAX_TEXT} characters`);
  }

  return value;
}

function optionalText(value, path) {
  return value === undefined || value === null ? null : text(value, path);
}

function digest(value, path) {
  if (typeof value !== 'string' || !HEX_DIGEST.test(value)) {
    throw new RunRecordError(path, 'must be a lowercase hex SHA-256 digest');
  }

  return value;
}

function optionalDigest(value, path) {
  return value === undefined || value === null ? null : digest(value, path);
}

function count(value, path) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RunRecordError(path, 'must be a non-negative integer');
  }

  return value;
}

function unitInterval(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new RunRecordError(path, 'must be a number between 0 and 1');
  }

  return value;
}

function optionalUnitInterval(value, path) {
  return value === undefined || value === null ? null : unitInterval(value, path);
}

function optionalBoolean(value, path) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'boolean') {
    throw new RunRecordError(path, 'must be a boolean or null');
  }

  return value;
}

function oneOf(value, path, allowed) {
  if (!allowed.includes(value)) {
    throw new RunRecordError(path, `must be one of ${allowed.join(', ')}`);
  }

  return value;
}

function optionalTimestamp(value, path) {
  if (value === undefined || value === null) {
    return null;
  }

  if (
    typeof value !== 'string' ||
    !ISO_TIMESTAMP.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  ) {
    throw new RunRecordError(path, 'must be a UTC timestamp like 2026-12-15T18:26:29.000Z');
  }

  return value;
}

function toTimestamp(value, path) {
  if (value === undefined || value === null) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new RunRecordError(path, 'is not a valid date');
  }

  return date.toISOString();
}

// A record is hashed exactly as written. It must already be in
// normal form (sorted lists, explicit nulls, no extra fields), so
// that any implementation hashing the same JSON gets the same
// digest without needing this library's normalization rules.
function assertNormalForm(value, normalized, path) {
  if (canonicalize(value) !== canonicalize(normalized)) {
    throw new RunRecordError(
      path,
      'is not in normal form: lists must be sorted, optional fields written as null, and no other fields present'
    );
  }

  return normalized;
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ---------------------------------------------------------------
// Configuration: what ran. Model, agent configuration, harness,
// scorers and test suite, each pinned by name, version and digest.
// ---------------------------------------------------------------

function normalizeModel(value, path) {
  object(value, path);
  onlyKeys(value, path, ['provider', 'name', 'revision', 'weights_digest']);

  return {
    provider: optionalText(value.provider, `${path}.provider`),
    name: text(value.name, `${path}.name`),
    revision: optionalText(value.revision, `${path}.revision`),
    weights_digest: optionalDigest(value.weights_digest, `${path}.weights_digest`)
  };
}

function normalizeSource(value, path) {
  if (value === undefined || value === null) {
    return null;
  }

  object(value, path);
  onlyKeys(value, path, ['repository', 'commit']);

  return {
    repository: text(value.repository, `${path}.repository`),
    commit: text(value.commit, `${path}.commit`)
  };
}

function normalizeScorer(value, path) {
  object(value, path);
  onlyKeys(value, path, ['id', 'type', 'name', 'version', 'model', 'config_digest']);

  return {
    id: text(value.id, `${path}.id`),
    type: text(value.type, `${path}.type`),
    name: text(value.name, `${path}.name`),
    version: text(value.version, `${path}.version`),
    model:
      value.model === undefined || value.model === null
        ? null
        : normalizeModel(value.model, `${path}.model`),
    config_digest: digest(value.config_digest, `${path}.config_digest`)
  };
}

export function normalizeConfiguration(value, path = 'configuration') {
  object(value, path);
  onlyKeys(value, path, ['subject', 'harness', 'scorers', 'suite']);

  const subject = object(value.subject, `${path}.subject`);
  onlyKeys(subject, `${path}.subject`, ['model', 'agent']);

  const agent = object(subject.agent, `${path}.subject.agent`);
  onlyKeys(agent, `${path}.subject.agent`, ['id', 'version', 'config_digest']);

  const harness = object(value.harness, `${path}.harness`);
  onlyKeys(harness, `${path}.harness`, ['name', 'version', 'source', 'settings_digest']);

  const suite = object(value.suite, `${path}.suite`);
  onlyKeys(suite, `${path}.suite`, ['id', 'name', 'version', 'case_count', 'cases_root']);

  if (!Array.isArray(value.scorers) || value.scorers.length === 0) {
    throw new RunRecordError(`${path}.scorers`, 'must list at least one scorer');
  }

  const scorers = value.scorers
    .map((scorer, index) => normalizeScorer(scorer, `${path}.scorers[${index}]`))
    .sort((a, b) => compareText(a.id, b.id));

  for (let index = 1; index < scorers.length; index++) {
    if (scorers[index].id === scorers[index - 1].id) {
      throw new RunRecordError(`${path}.scorers`, `scorer id ${scorers[index].id} is listed twice`);
    }
  }

  return {
    subject: {
      model: normalizeModel(subject.model, `${path}.subject.model`),
      agent: {
        id: optionalText(agent.id, `${path}.subject.agent.id`),
        version: optionalText(agent.version, `${path}.subject.agent.version`),
        config_digest: digest(agent.config_digest, `${path}.subject.agent.config_digest`)
      }
    },
    harness: {
      name: text(harness.name, `${path}.harness.name`),
      version: text(harness.version, `${path}.harness.version`),
      source: normalizeSource(harness.source, `${path}.harness.source`),
      settings_digest: digest(harness.settings_digest, `${path}.harness.settings_digest`)
    },
    scorers,
    suite: {
      id: optionalText(suite.id, `${path}.suite.id`),
      name: text(suite.name, `${path}.suite.name`),
      version: text(suite.version, `${path}.suite.version`),
      case_count: count(suite.case_count, `${path}.suite.case_count`),
      cases_root: digest(suite.cases_root, `${path}.suite.cases_root`)
    }
  };
}

export async function configurationCommitment(configuration) {
  return digestJson({
    spec: RUN_RECORD_SPEC,
    configuration: assertNormalForm(
      configuration,
      normalizeConfiguration(configuration),
      'configuration'
    )
  });
}

// ---------------------------------------------------------------
// Test case leaves. Each case carries a random salt, so a lab can
// anchor a private test set: the root reveals nothing about a case
// until the lab discloses it together with its salt.
// ---------------------------------------------------------------

export function normalizeCaseLeaf(value, path = 'case') {
  object(value, path);
  onlyKeys(value, path, ['key', 'salt', 'scorer_id', 'case']);

  if (typeof value.salt !== 'string' || !SALT.test(value.salt)) {
    throw new RunRecordError(`${path}.salt`, 'must be 16 random bytes as lowercase hex');
  }

  return {
    key: text(value.key, `${path}.key`),
    salt: value.salt,
    scorer_id: text(value.scorer_id, `${path}.scorer_id`),
    case: object(value.case, `${path}.case`)
  };
}

function sortCaseLeaves(leaves) {
  const sorted = leaves
    .map((leaf, index) => normalizeCaseLeaf(leaf, `cases[${index}]`))
    .sort((a, b) => compareText(a.key, b.key));

  for (let index = 1; index < sorted.length; index++) {
    if (sorted[index].key === sorted[index - 1].key) {
      throw new RunRecordError('cases', `case key ${sorted[index].key} is listed twice`);
    }
  }

  return sorted;
}

export async function casesRoot(leaves) {
  return merkleRoot(sortCaseLeaves(leaves));
}

// ---------------------------------------------------------------
// Result leaves: what the subject returned for each case attempt,
// and every score each scorer gave it.
// ---------------------------------------------------------------

function normalizeScore(value, path) {
  object(value, path);
  onlyKeys(value, path, ['scorer_id', 'metric', 'score', 'threshold', 'passed']);

  return {
    scorer_id: text(value.scorer_id, `${path}.scorer_id`),
    metric: text(value.metric, `${path}.metric`),
    score: unitInterval(value.score, `${path}.score`),
    threshold: optionalUnitInterval(value.threshold, `${path}.threshold`),
    passed: optionalBoolean(value.passed, `${path}.passed`)
  };
}

export function normalizeResultLeaf(value, path = 'result') {
  object(value, path);
  onlyKeys(value, path, [
    'case_key',
    'attempt',
    'status',
    'input',
    'output',
    'passed',
    'scores',
    'error'
  ]);

  if (!Number.isSafeInteger(value.attempt) || value.attempt < 1) {
    throw new RunRecordError(`${path}.attempt`, 'must be a positive integer');
  }

  if (!Array.isArray(value.input)) {
    throw new RunRecordError(`${path}.input`, 'must be an array of messages');
  }

  if (!Array.isArray(value.output)) {
    throw new RunRecordError(`${path}.output`, 'must be an array of messages');
  }

  if (!Array.isArray(value.scores)) {
    throw new RunRecordError(`${path}.scores`, 'must be an array');
  }

  const scores = value.scores
    .map((score, index) => normalizeScore(score, `${path}.scores[${index}]`))
    .sort(
      (a, b) =>
        compareText(a.scorer_id, b.scorer_id) || compareText(a.metric, b.metric)
    );

  return {
    case_key: text(value.case_key, `${path}.case_key`),
    attempt: value.attempt,
    status: oneOf(value.status, `${path}.status`, RESULT_STATUSES),
    input: value.input,
    output: value.output,
    passed: optionalBoolean(value.passed, `${path}.passed`),
    scores,
    error:
      value.error === undefined || value.error === null
        ? null
        : typeof value.error === 'string'
          ? value.error
          : (() => {
              throw new RunRecordError(`${path}.error`, 'must be a string or null');
            })()
  };
}

function sortResultLeaves(leaves) {
  const sorted = leaves
    .map((leaf, index) => normalizeResultLeaf(leaf, `results[${index}]`))
    .sort((a, b) => compareText(a.case_key, b.case_key) || a.attempt - b.attempt);

  for (let index = 1; index < sorted.length; index++) {
    if (
      sorted[index].case_key === sorted[index - 1].case_key &&
      sorted[index].attempt === sorted[index - 1].attempt
    ) {
      throw new RunRecordError(
        'results',
        `case ${sorted[index].case_key} attempt ${sorted[index].attempt} is listed twice`
      );
    }
  }

  return sorted;
}

// The summary counts each case once, by its last attempt.
export function summarizeResults(leaves, totalCases) {
  const last = new Map();

  for (const leaf of sortResultLeaves(leaves)) {
    last.set(leaf.case_key, leaf);
  }

  let passed = 0;
  let failed = 0;
  let errored = 0;

  for (const leaf of last.values()) {
    if (leaf.status === 'error') {
      errored++;
    } else if (leaf.status === 'completed' && leaf.passed === true) {
      passed++;
    } else if (leaf.status === 'completed' && leaf.passed === false) {
      failed++;
    }
  }

  return {
    total_cases: totalCases,
    completed: passed + failed + errored,
    passed,
    failed,
    errored
  };
}

export async function resultsRoot(leaves) {
  return merkleRoot(sortResultLeaves(leaves));
}

// ---------------------------------------------------------------
// The run record and its digest. The digest is the one value per
// run that goes on a public chain.
// ---------------------------------------------------------------

export function normalizeRunRecord(value, path = 'record') {
  object(value, path);
  onlyKeys(value, path, [
    'spec',
    'run_id',
    'producer',
    'status',
    'configuration',
    'configuration_commitment',
    'results',
    'started_at',
    'completed_at'
  ]);

  if (value.spec !== RUN_RECORD_SPEC) {
    throw new RunRecordError(`${path}.spec`, `must be ${RUN_RECORD_SPEC}`);
  }

  const producer = object(value.producer, `${path}.producer`);
  onlyKeys(producer, `${path}.producer`, ['name', 'version']);

  const results = object(value.results, `${path}.results`);
  onlyKeys(results, `${path}.results`, ['count', 'root', 'summary', 'reported_score']);

  const summary = object(results.summary, `${path}.results.summary`);
  onlyKeys(summary, `${path}.results.summary`, [
    'total_cases',
    'completed',
    'passed',
    'failed',
    'errored'
  ]);

  const configuration = normalizeConfiguration(value.configuration, `${path}.configuration`);

  const normalizedSummary = {
    total_cases: count(summary.total_cases, `${path}.results.summary.total_cases`),
    completed: count(summary.completed, `${path}.results.summary.completed`),
    passed: count(summary.passed, `${path}.results.summary.passed`),
    failed: count(summary.failed, `${path}.results.summary.failed`),
    errored: count(summary.errored, `${path}.results.summary.errored`)
  };

  if (normalizedSummary.total_cases !== configuration.suite.case_count) {
    throw new RunRecordError(
      `${path}.results.summary.total_cases`,
      'must equal configuration.suite.case_count'
    );
  }

  if (
    normalizedSummary.passed + normalizedSummary.failed + normalizedSummary.errored !==
      normalizedSummary.completed ||
    normalizedSummary.completed > normalizedSummary.total_cases
  ) {
    throw new RunRecordError(`${path}.results.summary`, 'counts are inconsistent');
  }

  return {
    spec: RUN_RECORD_SPEC,
    run_id: text(value.run_id, `${path}.run_id`),
    producer: {
      name: text(producer.name, `${path}.producer.name`),
      version: text(producer.version, `${path}.producer.version`)
    },
    status: oneOf(value.status, `${path}.status`, RUN_STATUSES),
    configuration,
    configuration_commitment: digest(
      value.configuration_commitment,
      `${path}.configuration_commitment`
    ),
    results: {
      count: count(results.count, `${path}.results.count`),
      root: digest(results.root, `${path}.results.root`),
      summary: normalizedSummary,
      reported_score: optionalUnitInterval(
        results.reported_score,
        `${path}.results.reported_score`
      )
    },
    started_at: optionalTimestamp(value.started_at, `${path}.started_at`),
    completed_at: optionalTimestamp(value.completed_at, `${path}.completed_at`)
  };
}

export async function runDigest(record) {
  return digestJson(assertNormalForm(record, normalizeRunRecord(record), 'record'));
}

// Builds a complete record from a frozen configuration and the
// run's result leaves. Counts are derived from the leaves, never
// taken from a platform's own counters.
export async function buildRunRecord({
  runId,
  producer,
  status,
  configuration,
  results,
  reportedScore = null,
  startedAt = null,
  completedAt = null
}) {
  const normalizedConfiguration = normalizeConfiguration(configuration);

  if (!Array.isArray(results)) {
    throw new RunRecordError('results', 'must be an array');
  }

  const record = normalizeRunRecord({
    spec: RUN_RECORD_SPEC,
    run_id: runId,
    producer,
    status,
    configuration: normalizedConfiguration,
    configuration_commitment: await configurationCommitment(normalizedConfiguration),
    results: {
      count: results.length,
      root: await resultsRoot(results),
      summary: summarizeResults(results, normalizedConfiguration.suite.case_count),
      reported_score: reportedScore
    },
    started_at: toTimestamp(startedAt, 'startedAt'),
    completed_at: toTimestamp(completedAt, 'completedAt')
  });

  return {
    record,
    digest: await digestJson(record)
  };
}
