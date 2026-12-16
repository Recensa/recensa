// Identity of the Recensa harness and its scorers.
//
// Bump a version whenever the code it names changes how a case is
// run or scored. The version is part of every run's configuration
// commitment, so a score can always be traced to the exact harness
// and scorer that produced it.

export const HARNESS_NAME = 'recensa-harness';
export const HARNESS_VERSION = '0.1.0';
export const HARNESS_REPOSITORY = 'https://github.com/Recensa/recensa';

export const PRODUCER_NAME = 'recensa';

// Settings the harness applies to every case, beyond what the
// connection defines. Frozen into each run's disclosures.
export const HARNESS_DEFAULTS = Object.freeze({
  executor: 'execute-agent',
  max_attempts: 3,
  transport: 'secure-http'
});

export const SCORERS = Object.freeze({
  deterministic: Object.freeze({
    idPrefix: 'recensa/deterministic',
    name: 'Recensa deterministic scorer',
    version: '0.1.0',
    requiresModel: false
  }),
  llm_judge: Object.freeze({
    idPrefix: 'recensa/llm-judge',
    name: 'Recensa LLM judge',
    version: '0.1.0',
    requiresModel: true
  }),
  human: Object.freeze({
    idPrefix: 'recensa/human-review',
    name: 'Recensa human review',
    version: '0.1.0',
    requiresModel: false
  })
});
