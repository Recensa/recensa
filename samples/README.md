# Platform samples

Two modules taken from the private Recensa platform, published with their tests.
They are copies of production code, kept as they are apart from naming, so they
show how the platform is built rather than serving as a supported library.

| Folder | What it does |
| --- | --- |
| [`provenance/`](provenance) | Turns a live evaluation run into an open [run record](../docs/run-record/v1.md). Before a run starts, it pins the harness, scorer and model identity and commits to the configuration and test cases. When the run finishes it rebuilds the record from that frozen snapshot, refuses any score that came from an undeclared scorer or scorer version, and seals it into a bundle that anyone can verify. Builds on [`packages/run-record`](../packages/run-record). |
| [`secure-egress/`](secure-egress) | Calls an agent endpoint that a customer registered without letting that endpoint reach anything private. It validates the URL, resolves DNS and refuses private, loopback, link-local and reserved addresses, pins the connection to the address it checked (so DNS rebinding can't swap it), requires TLS, never follows redirects, and caps time and response size. |

## Run the tests

Node 20 or newer, from the repository root:

```sh
npm install
npm run test-samples
```

The tests use local stubs and make no outside network calls.

Licensed under [Apache 2.0](../packages/run-record/LICENSE).
