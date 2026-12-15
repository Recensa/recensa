#!/usr/bin/env node
// Verifies an recensa.run-bundle/v1 file: recomputes the run's
// digest from its record, checks every disclosure against the
// digests the record commits to, and looks the digest up on chain.
//
//   recensa-verify run-bundle.json
//   recensa-verify run-bundle.json --offline
//   recensa-verify run-bundle.json --kaspa-api mainnet=https://my-node.example
//   recensa-verify run-bundle.json --json
//
// Exit codes: 0 verified, 1 failed, 2 intact but not anchored.

import { readFile } from 'node:fs/promises';

import {
  DEFAULT_KASPA_APIS,
  kaspaResolver,
  verifyRunBundle
} from '../src/index.mjs';

const usage =
  'Usage: recensa-verify <run-bundle.json | -> [--offline] [--json] [--kaspa-api <network>=<url>]';

function parseArguments(argv) {
  const options = { file: null, offline: false, json: false, apis: { ...DEFAULT_KASPA_APIS } };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    if (argument === '--offline') {
      options.offline = true;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--kaspa-api') {
      const value = argv[++index] ?? '';
      const separator = value.indexOf('=');

      if (separator < 1) {
        throw new Error('--kaspa-api takes <network>=<url>');
      }

      options.apis[value.slice(0, separator)] = value.slice(separator + 1);
    } else if (argument === '--help' || argument === '-h') {
      console.log(usage);
      process.exit(0);
    } else if (options.file === null) {
      options.file = argument;
    } else {
      throw new Error(`Unexpected argument ${argument}`);
    }
  }

  if (options.file === null) {
    throw new Error(usage);
  }

  return options;
}

async function readInput(file) {
  if (file === '-') {
    let input = '';

    for await (const chunk of process.stdin) {
      input += chunk;
    }

    return input;
  }

  return readFile(file, 'utf8');
}

const SYMBOLS = { pass: 'PASS ', fail: 'FAIL ', skip: 'SKIP ', error: 'ERROR' };

try {
  const options = parseArguments(process.argv.slice(2));
  const bundle = JSON.parse(await readInput(options.file));

  const report = await verifyRunBundle(bundle, {
    resolveAnchor: options.offline ? null : kaspaResolver({ apis: options.apis })
  });

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const item of report.checks) {
      console.log(`${SYMBOLS[item.status]}  ${item.name}: ${item.detail}`);
    }

    console.log(`\nRun digest: ${report.run_digest ?? 'unknown'}`);
    console.log(`Verdict:    ${report.verdict.toUpperCase()}`);
  }

  process.exit(report.verdict === 'verified' ? 0 : report.verdict === 'failed' ? 1 : 2);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
