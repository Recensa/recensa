import { canonicalBytes } from './canonical-json.mjs';
import { sha256, toHex, fromHex, HEX_DIGEST } from './digest.mjs';

// Merkle tree hash as defined in RFC 9162 section 2.1 (Certificate
// Transparency v2): leaves are hashed with a 0x00 prefix and interior
// nodes with a 0x01 prefix, so a leaf can never be passed off as a
// node. Inclusion proofs let a lab disclose one test case or result,
// and a buyer check it belongs to an anchored run, without the lab
// revealing the rest of the suite.

const LEAF_PREFIX = 0x00;
const NODE_PREFIX = 0x01;

function concat(prefix, ...parts) {
  const length = 1 + parts.reduce((sum, part) => sum + part.length, 0);
  const bytes = new Uint8Array(length);
  let offset = 1;

  bytes[0] = prefix;

  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }

  return bytes;
}

export async function leafHash(leaf) {
  return sha256(concat(LEAF_PREFIX, canonicalBytes(leaf)));
}

async function nodeHash(left, right) {
  return sha256(concat(NODE_PREFIX, left, right));
}

function largestPowerOfTwoBelow(n) {
  let k = 1;

  while (k * 2 < n) {
    k *= 2;
  }

  return k;
}

async function rootOfHashes(hashes) {
  if (hashes.length === 0) {
    return sha256(new Uint8Array());
  }

  if (hashes.length === 1) {
    return hashes[0];
  }

  const k = largestPowerOfTwoBelow(hashes.length);

  return nodeHash(
    await rootOfHashes(hashes.slice(0, k)),
    await rootOfHashes(hashes.slice(k))
  );
}

export async function merkleRoot(leaves) {
  const hashes = await Promise.all(leaves.map(leafHash));

  return toHex(await rootOfHashes(hashes));
}

async function auditPath(index, hashes) {
  if (hashes.length <= 1) {
    return [];
  }

  const k = largestPowerOfTwoBelow(hashes.length);

  if (index < k) {
    return [
      ...(await auditPath(index, hashes.slice(0, k))),
      await rootOfHashes(hashes.slice(k))
    ];
  }

  return [
    ...(await auditPath(index - k, hashes.slice(k))),
    await rootOfHashes(hashes.slice(0, k))
  ];
}

export async function inclusionProof(leaves, index) {
  if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
    throw new RangeError('Leaf index is out of range');
  }

  const hashes = await Promise.all(leaves.map(leafHash));

  return {
    index,
    size: leaves.length,
    path: (await auditPath(index, hashes)).map(toHex)
  };
}

// RFC 9162 section 2.1.3.2.
export async function verifyInclusion(leaf, proof, expectedRoot) {
  const { index, size, path } = proof ?? {};

  if (
    !Number.isInteger(index) ||
    !Number.isInteger(size) ||
    index < 0 ||
    index >= size ||
    !Array.isArray(path) ||
    !path.every(item => HEX_DIGEST.test(item)) ||
    !HEX_DIGEST.test(expectedRoot)
  ) {
    return false;
  }

  let fn = index;
  let sn = size - 1;
  let r = await leafHash(leaf);

  for (const item of path) {
    if (sn === 0) {
      return false;
    }

    const p = fromHex(item);

    if (fn % 2 === 1 || fn === sn) {
      r = await nodeHash(p, r);

      if (fn % 2 === 0) {
        while (fn % 2 === 0 && fn !== 0) {
          fn = Math.floor(fn / 2);
          sn = Math.floor(sn / 2);
        }
      }
    } else {
      r = await nodeHash(r, p);
    }

    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }

  return sn === 0 && toHex(r) === expectedRoot;
}
