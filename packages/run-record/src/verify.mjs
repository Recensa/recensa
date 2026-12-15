import { canonicalize } from './canonical-json.mjs';
import { digestJson, HEX_DIGEST } from './digest.mjs';
import { merkleRoot, verifyInclusion } from './merkle.mjs';
import { decodeAnchorPayload, KASPA_NETWORKS } from './anchor.mjs';
import { RUN_BUNDLE_SPEC } from './bundle.mjs';
import {
  configurationCommitment,
  normalizeCaseLeaf,
  normalizeResultLeaf,
  normalizeRunRecord,
  runDigest,
  summarizeResults
} from './record.mjs';

// Verdicts, from strongest to weakest:
//   verified    the record is intact and at least one anchor on a
//               public chain carries its digest
//   unanchored  the record is internally consistent, but no anchor
//               could be confirmed (none given, or chain unreachable)
//   failed      something does not match; do not trust the scores

function check(name, status, detail) {
  return { name, status, detail };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function digestCheck(name, disclosed, committed, label) {
  if (disclosed === undefined) {
    return check(name, 'skip', `${label} not disclosed`);
  }

  try {
    const actual = await digestJson(disclosed);

    return actual === committed
      ? check(name, 'pass', `${label} matches its committed digest`)
      : check(name, 'fail', `${label} does not match: committed ${committed}, disclosed ${actual}`);
  } catch (error) {
    return check(name, 'fail', `${label} cannot be hashed: ${error.message}`);
  }
}

function sameNormalForm(value, normalized) {
  return canonicalize(value) === canonicalize(normalized);
}

async function verifyLeaves(name, disclosed, { normalize, root, size, label }) {
  if (disclosed === undefined) {
    return { result: check(name, 'skip', `${label} not disclosed`), leaves: [] };
  }

  if (!isObject(disclosed) || !Array.isArray(disclosed.leaves)) {
    return { result: check(name, 'fail', `${label} disclosure is malformed`), leaves: [] };
  }

  let leaves;

  try {
    leaves = disclosed.leaves.map((leaf, index) => {
      const normalized = normalize(leaf, `${name}[${index}]`);

      if (!sameNormalForm(leaf, normalized)) {
        throw new Error(`${name}[${index}] is not in normal form`);
      }

      return normalized;
    });
  } catch (error) {
    return { result: check(name, 'fail', error.message), leaves: [] };
  }

  if (disclosed.proofs === undefined) {
    if (leaves.length !== size) {
      return {
        result: check(name, 'fail', `${leaves.length} ${label} disclosed, record commits to ${size}`),
        leaves
      };
    }

    const actual = await merkleRoot(leaves);

    return {
      result:
        actual === root
          ? check(name, 'pass', `all ${size} ${label} match the committed root`)
          : check(name, 'fail', `${label} do not match the committed root`),
      leaves,
      complete: actual === root
    };
  }

  if (!Array.isArray(disclosed.proofs) || disclosed.proofs.length !== leaves.length) {
    return { result: check(name, 'fail', `each disclosed ${label.replace(/s$/, '')} needs one proof`), leaves };
  }

  for (let index = 0; index < leaves.length; index++) {
    const proof = disclosed.proofs[index];

    if (proof?.size !== size || !(await verifyInclusion(leaves[index], proof, root))) {
      return {
        result: check(name, 'fail', `${name}[${index}] is not included in the committed root`),
        leaves
      };
    }
  }

  return {
    result: check(name, 'pass', `${leaves.length} of ${size} ${label} proven to belong to the run`),
    leaves
  };
}

async function verifyAnchor(anchor, digest, resolveAnchor) {
  const label = `${anchor?.chain ?? '?'} ${anchor?.network ?? '?'} ${anchor?.transaction_id ?? '?'}`;

  if (
    !isObject(anchor) ||
    anchor.chain !== 'kaspa' ||
    !KASPA_NETWORKS.includes(anchor.network) ||
    !HEX_DIGEST.test(anchor.transaction_id ?? '')
  ) {
    return check('anchor', 'fail', `unsupported or malformed anchor: ${label}`);
  }

  if (!resolveAnchor) {
    return check('anchor', 'skip', `${label}: not looked up (offline)`);
  }

  let transaction;

  try {
    transaction = await resolveAnchor(anchor);
  } catch (error) {
    return check('anchor', 'error', `${label}: lookup failed: ${error.message}`);
  }

  if (!transaction?.found) {
    return check('anchor', 'fail', `${label}: transaction not found`);
  }

  const anchored = decodeAnchorPayload(transaction.payload);

  if (anchored === null) {
    return check('anchor', 'fail', `${label}: payload is not a Recensa run anchor`);
  }

  if (anchored !== digest) {
    return check('anchor', 'fail', `${label}: anchors ${anchored}, not this run`);
  }

  if (!transaction.accepted) {
    return check('anchor', 'error', `${label}: carries this digest but is not yet accepted by the chain`);
  }

  return check(
    'anchor',
    'pass',
    `${label}: carries this run's digest${transaction.block_time ? `, accepted by ${transaction.block_time}` : ''}`
  );
}

export async function verifyRunBundle(bundle, { resolveAnchor = null } = {}) {
  const checks = [];

  if (!isObject(bundle) || bundle.spec !== RUN_BUNDLE_SPEC) {
    return {
      verdict: 'failed',
      run_digest: null,
      checks: [check('bundle', 'fail', `not an ${RUN_BUNDLE_SPEC} bundle`)]
    };
  }

  let record;

  try {
    record = normalizeRunRecord(bundle.record);

    if (!sameNormalForm(bundle.record, record)) {
      throw new Error('record is not in normal form');
    }

    checks.push(check('record_format', 'pass', `valid ${record.spec} record`));
  } catch (error) {
    return {
      verdict: 'failed',
      run_digest: null,
      checks: [check('record_format', 'fail', error.message)]
    };
  }

  const digest = await runDigest(record);

  checks.push(
    bundle.run_digest === digest
      ? check('run_digest', 'pass', `record hashes to ${digest}`)
      : check('run_digest', 'fail', `record hashes to ${digest}, bundle claims ${bundle.run_digest}`)
  );

  const commitment = await configurationCommitment(record.configuration);

  checks.push(
    commitment === record.configuration_commitment
      ? check('configuration_commitment', 'pass', 'configuration matches its commitment')
      : check('configuration_commitment', 'fail', 'configuration does not match its commitment')
  );

  const disclosures = isObject(bundle.disclosures) ? bundle.disclosures : {};
  const { configuration } = record;

  checks.push(
    await digestCheck(
      'agent_config',
      disclosures.agent_config,
      configuration.subject.agent.config_digest,
      'agent configuration'
    )
  );

  checks.push(
    await digestCheck(
      'harness_settings',
      disclosures.harness_settings,
      configuration.harness.settings_digest,
      'harness settings'
    )
  );

  if (disclosures.scorer_configs === undefined) {
    checks.push(check('scorer_configs', 'skip', 'scorer settings not disclosed'));
  } else if (!isObject(disclosures.scorer_configs)) {
    checks.push(check('scorer_configs', 'fail', 'scorer settings disclosure is malformed'));
  } else {
    for (const scorer of configuration.scorers) {
      checks.push(
        await digestCheck(
          'scorer_config',
          disclosures.scorer_configs[scorer.id],
          scorer.config_digest,
          `settings of scorer ${scorer.id} ${scorer.version}`
        )
      );
    }
  }

  const declaredScorers = new Set(configuration.scorers.map(scorer => scorer.id));

  const cases = await verifyLeaves('cases', disclosures.cases, {
    normalize: normalizeCaseLeaf,
    root: configuration.suite.cases_root,
    size: configuration.suite.case_count,
    label: 'test cases'
  });

  checks.push(cases.result);

  const undeclaredCase = cases.leaves.find(leaf => !declaredScorers.has(leaf.scorer_id));

  if (undeclaredCase) {
    checks.push(
      check('case_scorers', 'fail', `case ${undeclaredCase.key} uses undeclared scorer ${undeclaredCase.scorer_id}`)
    );
  }

  const results = await verifyLeaves('results', disclosures.results, {
    normalize: normalizeResultLeaf,
    root: record.results.root,
    size: record.results.count,
    label: 'results'
  });

  checks.push(results.result);

  const undeclaredScore = results.leaves
    .flatMap(leaf => leaf.scores.map(score => ({ leaf, score })))
    .find(({ score }) => !declaredScorers.has(score.scorer_id));

  if (undeclaredScore) {
    checks.push(
      check(
        'result_scorers',
        'fail',
        `a score for case ${undeclaredScore.leaf.case_key} comes from undeclared scorer ${undeclaredScore.score.scorer_id}`
      )
    );
  } else if (results.leaves.length > 0) {
    checks.push(check('result_scorers', 'pass', 'every disclosed score comes from a declared scorer'));
  }

  if (cases.complete) {
    const caseKeys = new Set(cases.leaves.map(leaf => leaf.key));
    const stray = results.leaves.find(leaf => !caseKeys.has(leaf.case_key));

    if (stray) {
      checks.push(check('result_cases', 'fail', `result for case ${stray.case_key} is not in the suite`));
    }
  }

  if (results.complete) {
    const summary = summarizeResults(results.leaves, configuration.suite.case_count);

    checks.push(
      canonicalize(summary) === canonicalize(record.results.summary)
        ? check('summary', 'pass', `summary recomputed from results: ${summary.passed} passed, ${summary.failed} failed, ${summary.errored} errored of ${summary.total_cases}`)
        : check('summary', 'fail', 'summary in the record does not match its results')
    );
  }

  const anchors = Array.isArray(bundle.anchors) ? bundle.anchors : [];

  if (anchors.length === 0) {
    checks.push(check('anchor', 'skip', 'no anchors listed'));
  }

  for (const anchor of anchors) {
    checks.push(await verifyAnchor(anchor, digest, resolveAnchor));
  }

  const failed = checks.some(item => item.status === 'fail');
  const anchored = checks.some(item => item.name === 'anchor' && item.status === 'pass');

  return {
    verdict: failed ? 'failed' : anchored ? 'verified' : 'unanchored',
    run_digest: digest,
    checks
  };
}
