import { inclusionProof } from './merkle.mjs';
import {
  RUN_RECORD_SPEC,
  normalizeCaseLeaf,
  normalizeResultLeaf,
  runDigest
} from './record.mjs';

export const RUN_BUNDLE_SPEC = 'recensa.run-bundle/v1';

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Selects leaves to disclose. 'all' discloses the full list, so a
// verifier can recompute the root and the summary. A list of keys
// discloses only those leaves, each with an inclusion proof against
// the anchored root. 'none' discloses nothing.
async function disclose(sortedLeaves, selection, keyOf) {
  if (selection === 'none' || selection === undefined) {
    return undefined;
  }

  if (selection === 'all') {
    return { leaves: sortedLeaves };
  }

  if (!Array.isArray(selection)) {
    throw new TypeError("Disclosure must be 'all', 'none' or a list of keys");
  }

  const wanted = new Set(selection);
  const leaves = [];
  const proofs = [];

  for (let index = 0; index < sortedLeaves.length; index++) {
    if (wanted.has(keyOf(sortedLeaves[index]))) {
      leaves.push(sortedLeaves[index]);
      proofs.push(await inclusionProof(sortedLeaves, index));
    }
  }

  return { leaves, proofs };
}

// Packages a sealed run for a buyer or auditor: the record, its
// digest, where it is anchored, and whatever the producer chooses
// to disclose. Everything disclosed is checked against digests the
// record already commits to, so disclosure cannot change the record.
export async function buildRunBundle({
  record,
  anchors = [],
  agentConfig,
  harnessSettings,
  scorerConfigs,
  cases = [],
  results = [],
  discloseCases = 'none',
  discloseResults = 'none'
}) {
  if (record?.spec !== RUN_RECORD_SPEC) {
    throw new TypeError(`Record must be ${RUN_RECORD_SPEC}`);
  }

  const sortedCases = cases
    .map((leaf, index) => normalizeCaseLeaf(leaf, `cases[${index}]`))
    .sort((a, b) => compareText(a.key, b.key));

  const sortedResults = results
    .map((leaf, index) => normalizeResultLeaf(leaf, `results[${index}]`))
    .sort((a, b) => compareText(a.case_key, b.case_key) || a.attempt - b.attempt);

  const disclosures = {};

  if (agentConfig !== undefined) disclosures.agent_config = agentConfig;
  if (harnessSettings !== undefined) disclosures.harness_settings = harnessSettings;
  if (scorerConfigs !== undefined) disclosures.scorer_configs = scorerConfigs;

  const disclosedCases = await disclose(sortedCases, discloseCases, leaf => leaf.key);
  const disclosedResults = await disclose(sortedResults, discloseResults, leaf => leaf.case_key);

  if (disclosedCases) disclosures.cases = disclosedCases;
  if (disclosedResults) disclosures.results = disclosedResults;

  return {
    spec: RUN_BUNDLE_SPEC,
    run_digest: await runDigest(record),
    record,
    anchors,
    disclosures
  };
}
