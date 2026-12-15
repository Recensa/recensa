# @recensa/run-record

A tamper-evident record of one AI evaluation run: what ran, under
which harness, against which scorer, for every score. One SHA-256 digest
per run goes on a public chain, and anyone can check a run's record
against it.

No dependencies. Node 20+ or any browser with WebCrypto.

- Format: [docs/run-record/v1.md](../../docs/run-record/v1.md)
- Test vector: [examples/run-bundle.json](examples/run-bundle.json)

## Verify a run

```sh
node bin/recensa-verify.mjs run-bundle.json           # looks up anchors on Kaspa
node bin/recensa-verify.mjs run-bundle.json --offline # record and disclosures only
```

Exit code 0 means verified, 1 failed, 2 intact but not anchored.

## Produce records from any harness

```js
import {
  normalizeConfiguration, casesRoot, digestJson,
  buildRunRecord, buildRunBundle, encodeAnchorPayload
} from '@recensa/run-record';

const configuration = normalizeConfiguration({
  subject: { model: { provider, name, revision, weights_digest }, agent: { id, version, config_digest } },
  harness: { name, version, source, settings_digest: await digestJson(harnessSettings) },
  scorers: [{ id, type, name, version, model, config_digest }],
  suite: { id, name, version, case_count, cases_root: await casesRoot(caseLeaves) }
});

// ...run the cases...

const { record, digest } = await buildRunRecord({
  runId, producer, status, configuration, results, reportedScore, startedAt, completedAt
});

const payload = encodeAnchorPayload(digest); // put this in a Kaspa transaction payload
```
