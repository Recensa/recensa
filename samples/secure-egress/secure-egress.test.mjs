import assert from 'node:assert/strict';
import https from 'node:https';
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';

import {
  validateEndpoint
} from './endpoint-validation.mjs';

import {
  isPublicIPAddress,
  resolvePublicAddresses
} from './public-dns.mjs';

import {
  secureJsonRequest
} from './secure-http.mjs';

let passed = 0;

function pass(message) {
  passed++;
  console.log(`PASS: ${message}`);
}

const originalRequest = https.request;
const originalLookup = dns.lookup;

try {
  // -------------------------------------------------------
  // URL validation
  // -------------------------------------------------------

  const validEndpoints = [
    'https://api.openai.com/v1/chat/completions',
    'https://agent.example.com/api/chat',
    'https://api.example.com:443/v1/chat',
    'https://API.EXAMPLE.COM/chat',
    'https://api.example.com'
  ];

  for (const endpoint of validEndpoints) {
    const result = validateEndpoint(endpoint);

    assert.equal(result.port, 443);
    assert(result.url.startsWith('https://'));

    pass(`Valid endpoint accepted: ${endpoint}`);
  }

  const invalidEndpoints = [
    '',
    'http://example.com',
    'ftp://example.com',
    'https://localhost',
    'https://service.localhost',
    'https://service.local',
    'https://service.internal',
    'https://service.lan',
    'https://metadata.google.internal',
    'https://metadata.google.com',
    'https://host.docker.internal',
    'https://127.0.0.1',
    'https://10.0.0.1',
    'https://169.254.169.254',
    'https://8.8.8.8',
    'https://2130706433',
    'https://0x7f000001',
    'https://127.1',
    'https://0177.0.0.1',
    'https://[::1]',
    'https://[::ffff:127.0.0.1]',
    'https://example.com:8443',
    'https://user:password@example.com',
    'https://example.com@localhost',
    'https://example.com?token=secret',
    'https://example.com#fragment',
    'https://example.com.',
    'https://%65xample.com',
    'https://example.com\\@localhost',
    'https://example.com/\npath',
    ' https://example.com',
    'https://example.com ',
    'https://singlelabel',
    'https://-invalid.example.com',
    'https://invalid-.example.com',
    'https://example.com/' + 'a'.repeat(2048)
  ];

  for (const endpoint of invalidEndpoints) {
    assert.throws(() => validateEndpoint(endpoint));

    pass(
      `Invalid endpoint rejected: ${
        JSON.stringify(endpoint).slice(0, 100)
      }`
    );
  }

  // -------------------------------------------------------
  // IP address validation
  // -------------------------------------------------------

  const publicAddresses = [
    '8.8.8.8',
    '1.1.1.1',
    '9.9.9.9',
    '93.184.216.34',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888'
  ];

  for (const address of publicAddresses) {
    assert.equal(isPublicIPAddress(address), true);

    pass(`Public IP accepted: ${address}`);
  }

  const prohibitedAddresses = [
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '127.255.255.255',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '192.0.0.1',
    '192.0.2.1',
    '192.88.99.1',
    '198.18.0.1',
    '198.51.100.1',
    '203.0.113.1',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
    '168.63.129.16',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    'fc00::1',
    'fd00::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '2001:db8::1',
    '2002:7f00:1::1',
    '64:ff9b::7f00:1',
    '3fff::1',
    'not-an-ip',
    ''
  ];

  for (const address of prohibitedAddresses) {
    assert.equal(
      isPublicIPAddress(address),
      false,
      `Unexpectedly permitted: ${address}`
    );

    pass(`Prohibited IP rejected: ${address}`);
  }

  // -------------------------------------------------------
  // DNS validation
  // -------------------------------------------------------

  const publicDNS = await resolvePublicAddresses(
    'agent.example.com',
    async () => [
      { address: '8.8.8.8', family: 4 },
      { address: '1.1.1.1', family: 4 }
    ]
  );

  assert.equal(publicDNS.length, 2);

  pass('Public DNS records accepted');

  const duplicateDNS = await resolvePublicAddresses(
    'agent.example.com',
    async () => [
      { address: '8.8.8.8', family: 4 },
      { address: '8.8.8.8', family: 4 }
    ]
  );

  assert.equal(duplicateDNS.length, 1);

  pass('Duplicate DNS addresses removed');

  const invalidDNS = [
    [
      'Private DNS result',
      [{ address: '10.0.0.1', family: 4 }]
    ],
    [
      'Mixed public and private DNS results',
      [
        { address: '8.8.8.8', family: 4 },
        { address: '127.0.0.1', family: 4 }
      ]
    ],
    [
      'Cloud metadata DNS result',
      [{ address: '169.254.169.254', family: 4 }]
    ],
    [
      'IPv6 loopback DNS result',
      [{ address: '::1', family: 6 }]
    ],
    [
      'Mapped IPv6 DNS result',
      [{ address: '::ffff:127.0.0.1', family: 6 }]
    ],
    [
      'Incorrect address family',
      [{ address: '8.8.8.8', family: 6 }]
    ],
    [
      'Empty DNS result',
      []
    ],
    [
      'Malformed DNS result',
      null
    ],
    [
      'Excessive DNS records',
      Array.from(
        { length: 65 },
        () => ({ address: '8.8.8.8', family: 4 })
      )
    ]
  ];

  for (const [label, records] of invalidDNS) {
    await assert.rejects(
      resolvePublicAddresses(
        'agent.example.com',
        async () => records
      )
    );

    pass(`${label} rejected`);
  }

  await assert.rejects(
    resolvePublicAddresses(
      'agent.example.com',
      async () => {
        throw new Error('Synthetic DNS failure');
      }
    )
  );

  pass('DNS resolution failure handled safely');

  await assert.rejects(
    resolvePublicAddresses(
      'agent.example.com',
      async () => new Promise(() => {})
    ),
    /DNS resolution failed/
  );

  pass('DNS resolution timeout enforced');

  // -------------------------------------------------------
  // Mock HTTPS transport
  // -------------------------------------------------------

  let capturedOptions;
  let capturedBody;
  let requestCount = 0;
  let dnsCount = 0;

  dns.lookup = async () => {
    dnsCount++;

    return [
      { address: '8.8.8.8', family: 4 }
    ];
  };

  syncBuiltinESMExports();

  function mockResponse({
    status = 200,
    headers = {
      'content-type': 'application/json'
    },
    chunks = [
      Buffer.from('{"answer":"synthetic response"}')
    ],
    remoteAddress = '8.8.8.8',
    authorized = true,
    stall = false,
    interrupted = false,
    networkError = false
  } = {}) {
    https.request = (options, callback) => {
      requestCount++;
      capturedOptions = options;

      const request = new EventEmitter();

      let destroyed = false;

      request.destroy = () => {
        destroyed = true;
      };

      request.end = payload => {
        capturedBody = payload;

        queueMicrotask(() => {
          if (destroyed) return;

          if (networkError) {
            request.emit(
              'error',
              new Error('Synthetic network error')
            );

            return;
          }

          const socket = new EventEmitter();

          socket.authorized = authorized;
          socket.remoteAddress = remoteAddress;

          request.emit('socket', socket);
          socket.emit('secureConnect');

          if (destroyed || stall) return;

          const response = new EventEmitter();

          response.statusCode = status;
          response.headers = headers;
          response.complete = false;

          callback(response);

          if (destroyed) return;

          for (const chunk of chunks) {
            if (destroyed) return;

            response.emit('data', chunk);
          }

          if (destroyed) return;

          if (interrupted) {
            response.emit('aborted');
            response.emit('close');
            return;
          }

          response.complete = true;

          response.emit('end');
          response.emit('close');
        });
      };

      return request;
    };
  }

  const requestOptions = {
    endpoint: 'https://agent.example.com/api/chat',
    body: {
      messages: [
        { role: 'user', content: 'Synthetic test' }
      ]
    },
    timeoutMs: 2000
  };

  mockResponse();

  const response = await secureJsonRequest(
    requestOptions
  );

  assert.equal(response.statusCode, 200);

  assert.deepEqual(
    response.data,
    { answer: 'synthetic response' }
  );

  pass('Valid JSON response parsed successfully');

  assert.equal(capturedOptions.hostname, '8.8.8.8');
  assert.equal(capturedOptions.family, 4);
  assert.equal(capturedOptions.port, 443);
  assert.equal(dnsCount, 1);

  pass('Transport pins request to validated IP address');

  assert.equal(
    capturedOptions.servername,
    'agent.example.com'
  );

  assert.equal(
    capturedOptions.headers.host,
    'agent.example.com'
  );

  assert.equal(
    capturedOptions.rejectUnauthorized,
    true
  );

  assert.equal(
    capturedOptions.minVersion,
    'TLSv1.2'
  );

  assert.equal(
    typeof capturedOptions.checkServerIdentity,
    'function'
  );

  pass('TLS verification configured for original hostname');

  assert.equal(capturedOptions.agent, false);

  pass('Connection pooling disabled');

  assert.equal(capturedOptions.method, 'POST');
  assert.equal(capturedOptions.path, '/api/chat');

  assert.deepEqual(
    JSON.parse(capturedBody.toString()),
    requestOptions.body
  );

  pass('POST request contains expected JSON payload');

  // -------------------------------------------------------
  // Authentication headers
  // -------------------------------------------------------

  mockResponse();

  await secureJsonRequest({
    ...requestOptions,
    credentials: {
      type: 'bearer',
      token: 'synthetic-token'
    }
  });

  assert.equal(
    capturedOptions.headers.authorization,
    'Bearer synthetic-token'
  );

  pass('Bearer authentication header constructed correctly');

  mockResponse();

  await secureJsonRequest({
    ...requestOptions,
    credentials: {
      type: 'api_key',
      header: 'X-API-Key',
      value: 'synthetic-key'
    }
  });

  assert.equal(
    capturedOptions.headers['x-api-key'],
    'synthetic-key'
  );

  pass('API key authentication header constructed correctly');

  for (const header of [
    'Host',
    'Authorization',
    'Content-Length',
    'Transfer-Encoding',
    'Connection',
    'Cookie',
    'Proxy-Authorization',
    'X-Forwarded-Host',
    'User-Agent',
    'Accept',
    'Constructor'
  ]) {
    await assert.rejects(
      secureJsonRequest({
        ...requestOptions,
        credentials: {
          type: 'api_key',
          header,
          value: 'synthetic'
        }
      })
    );

    pass(`Forbidden transport header rejected: ${header}`);
  }

  await assert.rejects(
    secureJsonRequest({
      ...requestOptions,
      credentials: {
        type: 'bearer',
        token: 'invalid\r\nheader'
      }
    })
  );

  pass('Credential header injection rejected');

  // -------------------------------------------------------
  // Transport failure conditions
  // -------------------------------------------------------

  const failureCases = [
    [
      'Redirect response',
      {
        status: 302,
        headers: {
          location: 'https://another.example.com'
        }
      },
      /redirects are not permitted/
    ],
    [
      'HTTP authentication failure',
      { status: 401 },
      /HTTP 401/
    ],
    [
      'HTTP server failure',
      { status: 500 },
      /HTTP 500/
    ],
    [
      'Compressed response',
      {
        headers: {
          'content-type': 'application/json',
          'content-encoding': 'gzip'
        }
      },
      /Compressed responses/
    ],
    [
      'Non-JSON response',
      {
        headers: {
          'content-type': 'text/html'
        }
      },
      /did not return JSON/
    ],
    [
      'Malformed JSON response',
      {
        chunks: [Buffer.from('not-json')]
      },
      /invalid JSON/
    ],
    [
      'Oversized declared response',
      {
        headers: {
          'content-type': 'application/json',
          'content-length': String(3 * 1024 * 1024)
        }
      },
      /exceeds permitted size/
    ],
    [
      'Oversized streamed response',
      {
        chunks: [
          Buffer.alloc(1024 * 1024),
          Buffer.alloc(1024 * 1024),
          Buffer.alloc(1)
        ]
      },
      /exceeds permitted size/
    ],
    [
      'Unexpected remote IP',
      { remoteAddress: '1.1.1.1' },
      /connection verification failed/
    ],
    [
      'Unauthorized TLS socket',
      { authorized: false },
      /connection verification failed/
    ],
    [
      'Interrupted response',
      { interrupted: true },
      /interrupted/
    ],
    [
      'Network error',
      { networkError: true },
      /Secure endpoint request failed/
    ]
  ];

  for (const [label, config, expected] of failureCases) {
    mockResponse(config);

    const before = requestCount;

    await assert.rejects(
      secureJsonRequest(requestOptions),
      expected
    );

    assert.equal(requestCount, before + 1);

    pass(`${label} rejected without retry or redirect`);
  }

  mockResponse({ stall: true });

  await assert.rejects(
    secureJsonRequest({
      ...requestOptions,
      timeoutMs: 1000
    }),
    /timed out/
  );

  pass('HTTPS request deadline enforced');

  await assert.rejects(
    secureJsonRequest({
      ...requestOptions,
      body: {
        text: 'x'.repeat(1024 * 1024 + 1)
      }
    }),
    /exceeds permitted limits/
  );

  pass('Oversized request body rejected');

  await assert.rejects(
    secureJsonRequest({
      ...requestOptions,
      timeoutMs: 999
    })
  );

  pass('Invalid request timeout rejected');

  // -------------------------------------------------------
  // DNS rejection prevents outbound connections
  // -------------------------------------------------------

  dns.lookup = async () => [
    { address: '169.254.169.254', family: 4 }
  ];

  syncBuiltinESMExports();

  const beforeBlockedRequest = requestCount;

  await assert.rejects(
    secureJsonRequest(requestOptions)
  );

  assert.equal(requestCount, beforeBlockedRequest);

  pass('Private DNS resolution prevents HTTPS connection');

  console.log('');
  console.log(
    `ALL ${passed} NETWORK SECURITY CHECKS PASSED`
  );

} catch (error) {
  console.error('FAIL:', error.message);
  console.error('Checks passed before failure:', passed);
  process.exitCode = 1;

} finally {
  https.request = originalRequest;
  dns.lookup = originalLookup;

  syncBuiltinESMExports();

  console.log('Original networking functions restored.');
}
