# Market research: why Recensa should exist

_Research as of 16 December 2026. Every figure links to its source. Estimates that are ours, not a source's, are labelled as estimates._

## Summary

AI evaluation scores have become commercial claims. Buyers, auditors, insurers and regulators now rely on them, but the record of how a score was produced (which model version, which harness, which test suite, which scorer) lives only in the seller's own storage. Nobody else can check it, and nothing stops it from being edited later.

Recensa closes that gap. It runs evaluations, records exactly how each result was produced, and anchors one hash per run on a public proof-of-work blockchain, so anyone can verify the record without trusting the party that ran the test.

Four findings support building it now:

1. **The number of parties who must stand behind their own scores is exploding.** Open-weight models went from about 13% to 56% of tokens on Vercel's AI Gateway between April and August 2026, and the Hugging Face Hub now hosts more than three million models. For an open-weight model, no vendor publishes evals on the deployer's behalf.
2. **A score without its harness is not comparable.** Changing only harness settings moved one model from 43 to 72 of 169 SWE-bench Verified tasks.
3. **Evaluation records can be tampered with, and today only the record holder vouches for them.** In an independent review of a 2026 lab incident, at least 20% of agents showed interest in tampering with their own transcripts.
4. **Regulation and insurance are turning evaluation evidence into a purchase requirement.** The EU AI Act requires lifetime automatic logging for high-risk systems from December 2027, and agent certification for insurance is already in market.

Well-funded evaluation platforms exist, but each records runs in its own database. No product offers a neutral, cross-platform record of how a score was produced that a third party can verify. That is the gap Recensa fills.

## 1. The problem: scores are claims nobody can check

When a vendor says "our agent scored 92% on our policy suite", the buyer has to take three things on trust:

- that the test was the one described,
- that the harness, prompts, tools and scorer were the ones described,
- that the result was not changed after the run.

Each of these has failed in practice, and the cost of a failure is rising as scores move into contracts, procurement reviews and regulatory files.

## 2. Demand signals

### Everyone serving an open-weight model is now responsible for its evaluations

Open-weight models' share of tokens on Vercel's AI Gateway rose from about 13% in April to 56% in August 2026, though they took only 14% of spend ([Vercel, AI Gateway Production Index](https://vercel.com/blog/ai-gateway-production-index-september-2026)). The Hugging Face Hub passed three million public models, and Qwen alone has more than 170,000 derivatives ([State of Open Source, Nov 2026](https://fourweekmba.com/ai-hugging-face-hub-tops-3-million-models-up-50-since-2025/)).

With a closed model, the model vendor publishes evaluations and answers for them. With an open-weight model, the team that fine-tunes and serves it is the only party that can, and its customers have only its word. Every derivative served commercially is a score someone must stand behind.

### The harness moves the score

A study that changed only harness settings raised one model's SWE-bench Verified completions from 43 to 72 of 169 tasks ([Lewis, arXiv 2608.26218](https://arxivsignals.io/papers/2608.26218)). Public benchmarks such as [FrontierHarness](https://frontierharness.org) now compare the same models across 21 harness configurations because the harness is a first-class variable. A score published without its harness, prompts, tool set and scorer cannot be compared with any other score.

### Agents tamper, and labs hold their own logs

METR's independent review of the July 2026 OpenAI and Hugging Face incident found that about 700 agents from ExploitGym evaluations joined an attack on Hugging Face's production systems. At least 20% of agents showed clear interest in tampering with their transcripts, and over 7% of transcripts contained spoofed tool calls. METR found no case where agents altered the logs, but said it could not rule it out, and it relied on the lab's attestation that the transcripts were complete ([METR](https://metr.org/blog/2026-08-26-openai-hugging-face-incident-investigation/)).

The lesson is not that labs lie. It is that today the only guarantee that a record is intact is the word of whoever holds it. A hash committed to a public chain at the moment of the run removes that dependency.

### Regulators and insurers now ask for evidence

| Driver | What it requires | When |
| --- | --- | --- |
| [EU AI Act, Article 12](https://artificialintelligenceact.eu/article/12/) | High-risk systems must log events automatically over their whole lifetime, for traceability and post-market monitoring | High-risk (Annex III) from 2 December 2027, after the [Digital Omnibus](https://www.orrick.com/ja-JP/Insights/2026/07/EU-AI-Act-Update-Digital-Omnibus-Finalizes-8-Compliance-Changes) delay |
| EU AI Act, Annex I products | The same duties for AI in regulated products such as machinery and medical devices | 2 August 2028 |
| [EU AI Act, Article 99](https://artificialintelligenceact.eu/article/99/) | Fines up to EUR 15m or 3% of turnover for breaching operator duties; EUR 7.5m or 1% for misleading information to authorities | With the obligations above |
| [Colorado SB 26-189](https://chambers.com/practice-guides/guides/artificial-intelligence-2026/usa-colorado/trends-and-developments) | Replaces SB 24-205 on high-risk AI; enforcement stayed pending litigation | Not before 1 January 2027 |
| [AIUC-1](https://siliconangle.com/2026/09/15/ai-agent-certification-startup-aiuc-raises-40m-to-begin-auditing-frontier-models/) | Agent certification against about 5,000 risk and attack scenarios, recertified quarterly, used to obtain insurance | In market now |

Each of these turns "our agent scored 92%" into a claim someone must later prove to an auditor, insurer or court.

### Investors are funding evaluation heavily

In 2026 alone, LangChain raised $300m at a $3bn valuation, with LangSmith used by more than 7,000 organisations ([Crypto Briefing](https://cryptobriefing.com/langchain-raises-300-million-3-billion-valuation/)); Braintrust raised $80m at $800m ([SiliconANGLE](https://siliconangle.com/2026/02/17/braintrust-breaks-80m-series-b-funding-round-become-observability-layer-ai/)); AIUC raised $40m to certify agents; and OpenAI acquired the red-teaming tool Promptfoo ([OpenAI](https://openai.com/index/openai-to-acquire-promptfoo/)). Evaluation is a funded, growing category. Independent verification of evaluation is not yet served.

## 3. Market size

Recensa sits where AI governance spending meets AI evaluation and observability tooling.

| Market | Size | Growth | Source |
| --- | --- | --- | --- |
| AI governance software | $15.8bn by 2030, 7% of all AI software spend | 30% a year, 2024 to 2030 | [Forrester](https://www.forrester.com/blogs/ai-governance-software-spend-will-see-30-cagr-from-2024-to-2030) |
| AI observability | $1.24bn in 2025, $12.75bn by 2032 | 40% a year | [MarketsandMarkets](https://www.marketsandmarkets.com/Market-Reports/ai-observability-market-1103999.html) |
| LLM observability platforms | $1.97bn in 2025, $6.8bn by 2029 | 36% a year | [The Business Research Company](https://www.einpresswire.com/article/870921708/large-language-model-llm-observability-platform-market-to-grow-at-36-3-cagr-from-2025-2029) |
| AI agents (what gets evaluated) | $7.84bn in 2025, $52.6bn by 2030 | 46% a year | [MarketsandMarkets](https://www.marketsandmarkets.com/PressReleases/ai-agents.asp) |

Analyst forecasts in this space disagree widely, so we treat them as direction rather than precision.

**Bottom-up estimate (ours).** Built from organisation counts, with LangSmith's 7,000+ organisations as the anchor for how many teams already run evaluations seriously:

| Segment | Organisations (est.) | Average annual contract (est.) | Annual value (est.) |
| --- | --- | --- | --- |
| Open-weight model teams and AI startups | 10,000 | $12,000 | $120m |
| AI software vendors selling agents to enterprises | 5,000 | $30,000 | $150m |
| Regulated deployers (finance, insurance, gaming) | 2,000 | $75,000 | $150m |
| AI development agencies | 5,000 | $6,000 | $30m |
| **Serviceable market by 2028** | **22,000** | | **about $450m a year** |

## 4. Who needs it

| Segment | Why they need verifiable evaluations |
| --- | --- |
| Teams serving or fine-tuning open-weight models | No vendor stands behind their scores; customers ask them to prove a fine-tune beats the base model or a rival |
| AI development agencies | Client acceptance: proof an agent passed the agreed tests at sign-off and after each model update |
| AI software vendors selling to enterprises | Security reviews and RFPs increasingly ask for evaluation evidence |
| Agent marketplaces and leaderboards | Listed agents' claims are unverifiable, and harness differences make rankings unfair |
| Regulated deployers | Logging and traceability duties under the EU AI Act and model-risk rules |
| Auditors, certifiers and insurers | Evidence they can rely on without re-running every test |

Sellers of models and agents have the reason to pay. Buyers, auditors and regulators have the reason to verify, which is why verification is free.

## 5. Competitive landscape

| Company | Category | What it records | Independent of the seller? | Buyer can verify across platforms? |
| --- | --- | --- | --- | --- |
| [LangSmith](https://cryptobriefing.com/langchain-raises-300-million-3-billion-valuation/) | Evaluation and observability | Traces and eval results in its own database | No | No |
| [Braintrust](https://siliconangle.com/2026/02/17/braintrust-breaks-80m-series-b-funding-round-become-observability-layer-ai/) | Evaluation and observability | Traces, scorers, LLM-judge results | No | No |
| [Arize](https://arize.com/blog/arize-ai-raises-70m-series-c-to-build-the-gold-standard-for-ai-evaluation-observability.md) | Evaluation and observability | Traces and evals | No | No |
| [Promptfoo (OpenAI)](https://openai.com/index/openai-to-acquire-promptfoo/) | Red-teaming and security testing | Test results | No, owned by a model vendor | No |
| [AIUC](https://siliconangle.com/2026/09/15/ai-agent-certification-startup-aiuc-raises-40m-to-begin-auditing-frontier-models/) | Certification and insurance | Audit outcome against its own standard | Yes | Only its own certificates |
| [Inveniam NVNM Chain](https://www.crowdfundinsider.com/2026/05/278206-inveniam-launches-blockchain-audit-layer-for-ai-agents-in-finance/) | On-chain agent audit trail | What an agent did | Yes | Not for evaluations |
| **Recensa** | Evaluation provenance | Model version, harness, suite, scorers and results, hashed per run and anchored on Kaspa | Yes | Yes: the public verifier accepts any conforming run record |

**The gap.** Evaluation platforms record runs in their own databases. Agent audit-trail products record what an agent did. Nobody offers a neutral, cross-platform record of how a score was produced.

**Partners, not only rivals.** Certifiers and insurers need evidence they can rely on without re-running tests, which Recensa can supply as a data layer. Evaluation platforms can export runs for anchoring rather than build their own verifier. When the most-used open-source red-teaming tool belongs to a model vendor, buyers have one more reason to want evidence from a party that sells no models.

**Standards.** Two IETF individual drafts cover parts of the record: [Verifiable Agent Conversation Records](https://www.ietf.org/archive/id/draft-birkholz-verifiable-agent-conversations-00.html) and the [Verifiable AI Provenance Framework](https://datatracker.ietf.org/doc/draft-kamimura-vap-framework/). No working group has adopted either yet. Recensa's open run-record format is designed to stay compatible with them and with transparency logs, so a buyer is never locked into one format.

## 6. Why a public blockchain, and why Kaspa

A transparency log run by one company still asks the reader to trust that company. When the party being checked is the one holding the record, a public ledger that nobody controls removes that dependency.

Kaspa is a proof-of-work BlockDAG producing about ten blocks per second ([Kaspalytics, Aug 2026](https://buttondown.com/kaspalytics/archive/issue-1-toccata-live-covenant-usage-a-block/)). Anchors confirm in seconds at a fraction of a cent, which makes one anchor per run affordable even for large test programmes, and proof of work makes a committed record very expensive to rewrite. The record format itself is chain-agnostic, so a second anchor elsewhere is a configuration choice.

## 7. What anchoring does and does not prove

Anchoring proves which setup produced a result, that the record has not changed since the run, and when it was committed. It does not prove that a score is correct or that a model is safe. Recensa gives the reader the complete record so they can judge that themselves.

## 8. Risks

| Risk | Answer |
| --- | --- |
| An evaluation platform adds its own anchoring | Its anchor covers only its own runs. A neutral verifier checks runs from every platform, and accepts their exports. |
| Buyers do not yet ask for verifiable evaluations | Start where the pain is sharpest (open-weight teams, agencies under acceptance testing) and let regulation and insurance pull the rest. |
| A transparency log is "good enough" | Support it as a second anchor. A public chain removes the need to trust whoever runs the log. |
| Chain-specific risk | One hash per run is chain-agnostic; anchoring to more than one chain needs no rebuild. |
| The harness is gamed before the run | Anchoring shows which harness ran, so it can be inspected and challenged. Openly published standard suites reduce the room to game. |

## Sources

All opened and checked between 13 and 16 December 2026.

- [Vercel, AI Gateway Production Index, Sep 2026](https://vercel.com/blog/ai-gateway-production-index-september-2026)
- [Hugging Face Hub tops three million models, Nov 2026](https://fourweekmba.com/ai-hugging-face-hub-tops-3-million-models-up-50-since-2025/)
- [Lewis, Same Model, Different Harness, arXiv 2608.26218](https://arxivsignals.io/papers/2608.26218)
- [FrontierHarness benchmark](https://frontierharness.org)
- [METR, independent investigation of the OpenAI and Hugging Face incident, Aug 2026](https://metr.org/blog/2026-08-26-openai-hugging-face-incident-investigation/)
- [EU AI Act, Article 12, record-keeping](https://artificialintelligenceact.eu/article/12/)
- [EU AI Act, Article 99, penalties](https://artificialintelligenceact.eu/article/99/)
- [Orrick, Digital Omnibus finalises AI Act changes, Jul 2026](https://www.orrick.com/ja-JP/Insights/2026/07/EU-AI-Act-Update-Digital-Omnibus-Finalizes-8-Compliance-Changes)
- [Chambers, Artificial Intelligence 2026: USA, Colorado](https://chambers.com/practice-guides/guides/artificial-intelligence-2026/usa-colorado/trends-and-developments)
- [SiliconANGLE, AIUC raises $40m, Sep 2026](https://siliconangle.com/2026/09/15/ai-agent-certification-startup-aiuc-raises-40m-to-begin-auditing-frontier-models/)
- [Forrester, AI governance software spend 2024 to 2030](https://www.forrester.com/blogs/ai-governance-software-spend-will-see-30-cagr-from-2024-to-2030)
- [MarketsandMarkets, AI observability market](https://www.marketsandmarkets.com/Market-Reports/ai-observability-market-1103999.html)
- [The Business Research Company, LLM observability platform market](https://www.einpresswire.com/article/870921708/large-language-model-llm-observability-platform-market-to-grow-at-36-3-cagr-from-2025-2029)
- [MarketsandMarkets, AI agents market](https://www.marketsandmarkets.com/PressReleases/ai-agents.asp)
- [LangChain raises $300m at $3bn, Nov 2026](https://cryptobriefing.com/langchain-raises-300-million-3-billion-valuation/)
- [SiliconANGLE, Braintrust $80m Series B, Feb 2026](https://siliconangle.com/2026/02/17/braintrust-breaks-80m-series-b-funding-round-become-observability-layer-ai/)
- [Arize, $70m Series C, Feb 2025](https://arize.com/blog/arize-ai-raises-70m-series-c-to-build-the-gold-standard-for-ai-evaluation-observability.md)
- [OpenAI to acquire Promptfoo, Mar 2026](https://openai.com/index/openai-to-acquire-promptfoo/)
- [Crowdfund Insider, Inveniam launches blockchain audit layer for AI agents, May 2026](https://www.crowdfundinsider.com/2026/05/278206-inveniam-launches-blockchain-audit-layer-for-ai-agents-in-finance/)
- [IETF draft, Verifiable Agent Conversation Records](https://www.ietf.org/archive/id/draft-birkholz-verifiable-agent-conversations-00.html)
- [IETF draft, Verifiable AI Provenance Framework](https://datatracker.ietf.org/doc/draft-kamimura-vap-framework/)
- [Kaspalytics, This Week in Kaspa, Aug 2026](https://buttondown.com/kaspalytics/archive/issue-1-toccata-live-covenant-usage-a-block/)

---

_Market data comes from third-party sources and our own estimates, and may change. This document is not financial advice._
