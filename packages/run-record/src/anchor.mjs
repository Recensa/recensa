import { fromHex, toHex, HEX_DIGEST } from './digest.mjs';

// On-chain payload for one run: the ASCII magic "RCSA", a format
// version byte, then the 32-byte run digest. 37 bytes in all, so it
// fits in a Kaspa transaction payload, a Bitcoin OP_RETURN (80
// bytes) or an Ethereum calldata field. The same payload can be put
// on more than one chain.

const MAGIC = [0x52, 0x43, 0x53, 0x41];
const PAYLOAD_VERSION = 0x01;
const PAYLOAD_LENGTH = MAGIC.length + 1 + 32;

export const ANCHOR_CHAINS = Object.freeze(['kaspa']);
export const KASPA_NETWORKS = Object.freeze(['mainnet', 'testnet-10']);

export function encodeAnchorPayload(digest) {
  if (!HEX_DIGEST.test(digest)) {
    throw new TypeError('Run digest must be a lowercase hex SHA-256 digest');
  }

  return toHex(Uint8Array.from([...MAGIC, PAYLOAD_VERSION, ...fromHex(digest)]));
}

// Returns the run digest carried by a payload, or null when the
// payload is not a Recensa run anchor.
export function decodeAnchorPayload(payloadHex) {
  if (typeof payloadHex !== 'string') {
    return null;
  }

  let bytes;

  try {
    bytes = fromHex(payloadHex.toLowerCase());
  } catch {
    return null;
  }

  if (
    bytes.length !== PAYLOAD_LENGTH ||
    MAGIC.some((byte, index) => bytes[index] !== byte) ||
    bytes[MAGIC.length] !== PAYLOAD_VERSION
  ) {
    return null;
  }

  return toHex(bytes.slice(MAGIC.length + 1));
}

// Public Kaspa REST API (kaspa-rest-server). Anyone can run their own
// node and REST server and pass its URL instead; a verifier should
// not have to trust Recensa or any one API operator.
export const DEFAULT_KASPA_APIS = Object.freeze({
  mainnet: 'https://api.kaspa.org',
  'testnet-10': 'https://api-tn10.kaspa.org'
});

export function kaspaResolver({
  apis = DEFAULT_KASPA_APIS,
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = 15000
} = {}) {
  return async anchor => {
    const base = apis[anchor.network];

    if (!base) {
      throw new Error(`No Kaspa API configured for network ${anchor.network}`);
    }

    const url = `${base.replace(/\/+$/, '')}/transactions/${anchor.transaction_id}?inputs=false&outputs=false&resolve_previous_outpoints=no`;

    const response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (response.status === 404) {
      return { found: false };
    }

    if (!response.ok) {
      throw new Error(`Kaspa API returned HTTP ${response.status}`);
    }

    const transaction = await response.json();

    if (transaction?.transaction_id !== anchor.transaction_id) {
      throw new Error('Kaspa API returned a different transaction');
    }

    return {
      found: true,
      payload: typeof transaction.payload === 'string' ? transaction.payload : null,
      accepted: transaction.is_accepted === true,
      accepting_block_hash: transaction.accepting_block_hash ?? null,
      block_time:
        typeof transaction.block_time === 'number'
          ? new Date(transaction.block_time).toISOString()
          : null
    };
  };
}
