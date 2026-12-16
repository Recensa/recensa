import https from 'node:https';
import tls from 'node:tls';
import ipaddr from 'ipaddr.js';

import {
  validateEndpoint
} from './endpoint-validation.mjs';

import {
  resolvePublicAddresses,
  isPublicIPAddress
} from './public-dns.mjs';

const MAX_REQUEST_BYTES = 1024 * 1024;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_HEADER_BYTES = 16384;

function buildHeaders(credentials, bodyLength) {
  const headers = {
    'content-type': 'application/json',
    'accept': 'application/json',
    'accept-encoding': 'identity',
    'content-length': String(bodyLength),
    'user-agent': 'Recensa-Evaluation/1.0',
    'connection': 'close'
  };

  if (!credentials) {
    return headers;
  }

  if (credentials.type === 'bearer') {
    if (
      typeof credentials.token !== 'string' ||
      credentials.token.length > 8192 ||
      !/^[\x21-\x7e]+$/.test(credentials.token)
    ) {
      throw new Error('Invalid bearer credentials');
    }

    headers.authorization = `Bearer ${credentials.token}`;

    return headers;
  }

  if (credentials.type === 'api_key') {
    const header = credentials.header?.toLowerCase();

    if (
      typeof header !== 'string' ||
      !/^[a-z0-9-]{1,100}$/.test(header) ||
      typeof credentials.value !== 'string' ||
      credentials.value.length > 8192 ||
      !/^[\x20-\x7e]+$/.test(credentials.value) ||
      !credentials.value.trim()
    ) {
      throw new Error('Invalid API key credentials');
    }

    const forbidden = new Set([
      'host',
      'authorization',
      'content-length',
      'content-type',
      'transfer-encoding',
      'connection',
      'upgrade',
      'cookie',
      'set-cookie',
      'expect',
      'te',
      'trailer',
      'keep-alive',
      'accept',
      'accept-encoding',
      'origin',
      'referer',
      'forwarded',
      'user-agent',
      '__proto__',
      'constructor',
      'prototype'
    ]);

    if (
      forbidden.has(header) ||
      header.startsWith('proxy-') ||
      header.startsWith('x-forwarded-') ||
      header.startsWith('sec-')
    ) {
      throw new Error('Forbidden credential header');
    }

    headers[header] = credentials.value;

    return headers;
  }

  throw new Error('Unsupported authentication type');
}

function normalizeAddress(value) {
  const address = ipaddr.parse(value);

  if (
    address.kind() === 'ipv6' &&
    address.isIPv4MappedAddress()
  ) {
    return address.toIPv4Address().toString();
  }

  return address.toString();
}

export async function secureJsonRequest({
  endpoint,
  body,
  credentials = null,
  timeoutMs = 30000
}) {
  const startedAt = performance.now();

  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1000 ||
    timeoutMs > 120000
  ) {
    throw new Error('Invalid request timeout');
  }

  const validated = validateEndpoint(endpoint);
  const url = new URL(validated.url);

  let serialized;

  try {
    serialized = JSON.stringify(body);
  } catch {
    throw new Error('Invalid JSON request body');
  }

  if (typeof serialized !== 'string') {
    throw new Error('Invalid JSON request body');
  }

  const payload = Buffer.from(serialized, 'utf8');

  if (
    payload.length === 0 ||
    payload.length > MAX_REQUEST_BYTES
  ) {
    throw new Error('Request body exceeds permitted limits');
  }

  const headers = buildHeaders(
    credentials,
    payload.length
  );

  let dnsTimer;

  const addresses = await Promise.race([
    resolvePublicAddresses(validated.hostname),
    new Promise((_, reject) => {
      dnsTimer = setTimeout(
        () => reject(new Error('Request timed out')),
        Math.max(
          1,
          timeoutMs - (performance.now() - startedAt)
        )
      );
    })
  ]).finally(() => clearTimeout(dnsTimer));

  // Prefer IPv4 for initial hosting compatibility.
  const pinned =
    addresses.find(address => address.family === 4) ??
    addresses[0];

  if (
    !pinned ||
    !isPublicIPAddress(pinned.address)
  ) {
    throw new Error('No permitted endpoint address');
  }

  const remainingMs = Math.floor(
    timeoutMs - (performance.now() - startedAt)
  );

  if (remainingMs <= 0) {
    throw new Error('Request timed out');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    let request;

    function fail(message) {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      request?.destroy();

      reject(new Error(message));
    }

    function complete(result) {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      resolve(result);
    }

    try {
      request = https.request({
        protocol: 'https:',
        hostname: pinned.address,
        family: pinned.family,
        port: 443,
        method: 'POST',
        path: url.pathname,
        servername: validated.hostname,
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        agent: false,
        maxHeaderSize: MAX_HEADER_BYTES,

        checkServerIdentity: (_hostname, certificate) =>
          tls.checkServerIdentity(
            validated.hostname,
            certificate
          ),

        headers: {
          ...headers,
          host: validated.hostname
        }

      }, response => {
        const statusCode = response.statusCode ?? 0;

        if (
          statusCode >= 300 &&
          statusCode < 400
        ) {
          fail('Endpoint redirects are not permitted');
          return;
        }

        if (
          statusCode < 200 ||
          statusCode >= 300
        ) {
          fail(`Endpoint returned HTTP ${statusCode}`);
          return;
        }

        const encoding =
          response.headers['content-encoding'];

        if (
          encoding &&
          encoding.toLowerCase() !== 'identity'
        ) {
          fail('Compressed responses are not supported');
          return;
        }

        const contentType = String(
          response.headers['content-type'] ?? ''
        ).split(';')[0].trim().toLowerCase();

        if (
          contentType !== 'application/json' &&
          !/^application\/[a-z0-9.+-]+\+json$/.test(
            contentType
          )
        ) {
          fail('Endpoint did not return JSON');
          return;
        }

        const contentLength =
          response.headers['content-length'];

        if (contentLength !== undefined) {
          const length = Number(contentLength);

          if (
            !Number.isSafeInteger(length) ||
            length < 0 ||
            length > MAX_RESPONSE_BYTES
          ) {
            fail('Response exceeds permitted size');
            return;
          }
        }

        const chunks = [];
        let receivedBytes = 0;

        response.on('data', chunk => {
          if (settled) return;

          receivedBytes += chunk.length;

          if (receivedBytes > MAX_RESPONSE_BYTES) {
            fail('Response exceeds permitted size');
            return;
          }

          chunks.push(chunk);
        });

        response.on('aborted', () => {
          fail('Endpoint response was interrupted');
        });

        response.on('error', () => {
          fail('Endpoint response failed');
        });

        response.on('close', () => {
          if (!response.complete) {
            fail('Endpoint response was incomplete');
          }
        });

        response.on('end', () => {
          if (settled) return;

          let data;

          try {
            data = JSON.parse(
              Buffer.concat(chunks).toString('utf8')
            );
          } catch {
            fail('Endpoint returned invalid JSON');
            return;
          }

          complete({
            statusCode,
            data,
            latencyMs: Math.round(
              performance.now() - startedAt
            ),
            responseBytes: receivedBytes
          });
        });
      });

      request.on('socket', socket => {
        socket.once('secureConnect', () => {
          try {
            if (
              !socket.authorized ||
              !socket.remoteAddress ||
              normalizeAddress(socket.remoteAddress) !==
                normalizeAddress(pinned.address)
            ) {
              fail('Endpoint connection verification failed');
            }
          } catch {
            fail('Endpoint connection verification failed');
          }
        });
      });

      request.on('error', () => {
        fail('Secure endpoint request failed');
      });

      timer = setTimeout(() => {
        fail('Endpoint request timed out');
      }, remainingMs);

      request.end(payload);

    } catch {
      fail('Unable to initialize secure request');
    }
  });
}
