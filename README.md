# CampusPulse AI — Multilingual Student Grievance Intelligence System

**CampusPulse AI** is an offline-first, local-NLP student grievance intake, classification, triage, duplicate intelligence, and analytics platform built with **React 19, TypeScript, Vite, Tailwind CSS v4, and Dexie (IndexedDB)**.

It processes student grievances written in **English**, **Kannada script** (`ಕನ್ನಡ`), **Roman Kannada**, and **Mixed Kannada–English** completely inside the browser using deterministic natural language processing and statistical models—with **zero external AI APIs, zero cloud inference, and zero API keys**.

---

## Core Capabilities

- **100% Local & Offline NLP Pipeline**: Runs entirely client-side after assets load; no Gemini, OpenAI, Hugging Face, or external API dependencies.
- **Multilingual Language Processing**:
  - Unicode script & phrase-indicator detection (`English`, `Kannada`, `Roman Kannada`, `Mixed Kannada-English`, `Unknown`).
  - NFC normalization, whitespace/punctuation cleanup, exaggerated repeated-character collapsing, student shorthand expansion, and configurable Kannada/Roman-Kannada phrase mapping.
  - Language-aware stop-word filtering that preserves negations (`not`, `never`, `no`, `illa`, `alla`, `ಇಲ್ಲ`, `ಅಲ್ಲ`).
- **Dual Local Classification + Retraining**:
  - Primary **Multinomial Naive Bayes** (Laplace smoothing `α = 1.0`, unigrams + bigrams) paired with **Multinomial Softmax Logistic Regression** (`35` epochs, `lr = 0.45`, L2 regularization `0.001` over L2-normalized TF-IDF vectors).
  - Supports administrator category corrections that persist to `trainingExamples` and retrain both classifiers locally.
- **Sentiment, Negation & Priority Triage**:
  - Lexicon-weighted sentiment analysis (`Positive`, `Neutral`, `Negative`) with 2-token backward/1-token forward negation-flip windows, intensifiers, and Kannada negative verbal suffix detection (`-ುತ್ತಿಲ್ಲ`, `-ಾಗಿಲ್ಲ`, `-ಕ್ಕಿಲ್ಲ`, `-ಡಿಲ್ಲ`, `-ಲಿಲ್ಲ`).
  - Calibrated rule-based urgency & priority scoring (`Low`, `Medium`, `High`, `Emergency`/`Urgent`) reserving `Emergency` for genuine safety, health, or critical facility hazards.
- **Duplicate Intelligence & Semantic Retrieval**:
  - L2-normalized TF-IDF + Cosine Similarity clustering across `155+` complaints without deleting original submissions.
  - Supports confirming duplicate groups, unlinking false matches, merging groups, recalculating similarity, and semantic search.
- **Full Administrative Lifecycle & Reporting**:
  - End-to-end complaint lifecycle (`Pending`, `Under Review`, `In Progress`, `Resolved`, `Rejected`), department routing, priority override, remarks, resolution notes, and immutable status history.
  - Live KPI dashboard, 14-day & 6-month trends, campus hotspots, department workload, 7-section printable reports, full JSON backup/restore, CSV import/export (with formula-injection neutralization), and isolated synthetic sample dataset management.

---

## Application Routes

| Route | View | Purpose |
| :--- | :--- | :--- |
| `/dashboard` | Administrator Overview | Executive KPIs, active urgent alerts, recent activity, quick navigation |
| `/student/submit` | Student Grievance Portal | Submission form, consent check, anonymity toggle, instant local NLP confirmation |
| `/student/my-complaints` | Student Tracker | Lookup by Complaint ID and track persisted local grievance statuses |
| `/complaints` | All Complaints | Search (keyword & semantic), multi-facet filters, sorting, pagination |
| `/complaints/:id` | Complaint Detail | Original vs normalized text, NLP signals, entities, status history, remarks, retraining |
| `/duplicates` | Duplicate Intelligence | TF-IDF similarity clusters, confirm/unlink/merge/recalculate controls |
| `/analytics` | Intelligence & Benchmarks | Distributions, trends, hotspots, workload, on-demand Held-Out Benchmark runner |
| `/reports` | Reports & Exports | 7-section printable governance report and filtered CSV/JSON exports |
| `/settings` | System Configuration | Thresholds, categories/SLAs, editable phrase/sentiment dictionaries, backup/restore, sample data |

---

## Architecture & Database Schema

CampusPulse AI uses a clean modular client architecture persisted in **IndexedDB** via **Dexie v3** (`CampusPulseAIDB`) across **12 object stores**:

1. `complaints` — Student & sample records, NLP predictions, status history, remarks (`isSample` flag isolates synthetic samples from real user submissions).
2. `processingResults` — Per-complaint token streams, L2-normalized TF-IDF vectors, entity extractions, and summaries.
3. `duplicateGroups` — Clustered related complaint references and pairwise cosine similarity maps.
4. `categories` — 5 grievance categories with default departments and SLA targets.
5. `departments` — Campus departments and routing contacts.
6. `locations` — Campus buildings, hostels, labs, and zones.
7. `activityLogs` — Audit trail for submissions, status changes, backups, CSV imports, and error fallbacks.
8. `applicationSettings` — Similarity threshold (`0.38`), priority cutoffs (`82 / 54 / 32`), N-gram max (`1` or `2`), and portal defaults.
9. `evaluationResults` — Stored local classifier benchmark summaries.
10. `trainingExamples` — Base `100` labeled examples + administrator classification corrections (`admin_correction`).
11. `nlpModels` — Serialized active Naive Bayes & Logistic Regression weights and vocabulary.
12. `languageResources` — Editable `phrase_mappings` and `sentiment_lexicon` entries.

Non-destructive Dexie `.upgrade()` handlers migrate `v1 -> v2 -> v3` cleanly without dropping user records.

---

## Held-Out NLP Evaluation & Algorithm Comparison

To prevent data leakage, evaluation metrics are computed strictly on a **disjoint held-out test suite** (`disjointVerified: true`) separate from `BASE_TRAINING_DATASET` (100 examples) and `SEED_COMPLAINTS` (155 synthetic records):

- **Classification & Sentiment Held-Out Set**: `60` unseen complaints (`12` per category; `25` English, `15` Kannada script, `10` Mixed Kannada–English, `10` Roman Kannada; `50` Negative, `5` Neutral, `5` Positive; includes spelling typos and negations).
- **Duplicate Detection Benchmark**: `28` held-out pairs (`14` true paraphrases/cross-lingual duplicates + `14` hard non-duplicates sharing location or category).
- **Retrieval Benchmark**: `15` corpus documents queried with `10` multilingual/code-mixed queries.

### Observed Benchmark Results (Vitest Suite Run)

| Task & Algorithm | Accuracy / P@1 | Precision / P@3 | Recall / P@5 | Macro F1 / F1 |
| :--- | :---: | :---: | :---: | :---: |
| **Classification: TF-IDF + Naive Bayes** | 93.3% | 94.1% | 93.3% | **93.4%** |
| **Classification: TF-IDF + Logistic Regression** | **95.0%** | **95.1%** | **95.0%** | **94.9%** |
| **Sentiment: Lexicon + Negation Window** | **98.3%** | 94.4% | 99.3% | **96.6%** |
| **Duplicates: Raw Keyword Jaccard (Baseline)** | 92.9% | 100.0% | 85.7% | 92.3% |
| **Duplicates: Phrase-Normalized TF-IDF Cosine** | **100.0%** | **100.0%** | **100.0%** | **100.0%** |
| **Retrieval: Raw Keyword Overlap (`P@1 / P@3 / P@5`)** | 90.0% | 90.0% | 90.0% | — |
| **Retrieval: Phrase-Normalized TF-IDF (`P@1 / P@3 / P@5`)** | **100.0%** | **100.0%** | **100.0%** | — |

### Performance Measurements (155+ Records)

- **155-record multilingual NLP batch + IndexedDB write (`loadSampleDataset`)**: **287.0 ms**
- **Filter + TF-IDF Semantic Search + Dashboard KPIs across 156 records**: **58.1 ms**
- **Full Held-Out Evaluation Benchmark (60 samples + 28 pairs + 10 queries)**: **377.49 ms**

---

## Security, Privacy & Access Model

- **Input Sanitization**: Strips unsafe ASCII control characters and invisible zero-width characters while preserving English and Kannada (`U+0C80–U+0CFF`) text; rejects empty or symbol-only spam payloads.
- **Spreadsheet Formula Neutralization**: Prefixes leading `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` on CSV export.
- **Safe Backup Restoration**: Enforces file-size/record limits (`15 MB` / `10,000` records), strips dangerous object keys (`__proto__`, `constructor`, `prototype`), validates schema headers, and aborts invalid imports without corrupting existing IndexedDB data.
- **Resilient Error Fallback**: If NLP processing encounters a runtime error, `runNlpPipelineWithFallback` logs the issue and still persists the original student complaint with `fallback-safe-v1` metadata so grievances are never lost.
- **Anonymous Privacy & Demo Role Notice**: Anonymous submissions record `"Anonymous Student"` without personal attribution. The sidebar **Admin Demo / Student Demo** toggle switches local UI views for demonstration convenience and is **not** authenticated server-side RBAC.

---

## Known Limitations

1. **Compact Vocabulary & Training Corpus**: With `100` base training samples, unseen campus jargon or highly specific academic terminology can occasionally confuse closely related categories (e.g., `Infrastructure` vs `Laboratory and Equipment`) until admins submit corrections and retrain locally.
2. **Dictionary-Guided Multilingual Support**: Roman Kannada spelling varies widely (`agtilla`, `aagthilla`, `agthilla`); unknown regional slang outside `languageResources` falls back cleanly without failing, though adding custom phrase mappings in Settings improves recall.
3. **Browser-Local Persistence**: Data resides in the user's browser IndexedDB; clearing site storage deletes records unless exported via JSON backup or CSV.
4. **No Server Authentication**: Intended for offline academic demonstration; production multi-user deployment requires institutional SSO/backend APIs.

---

## Installation & Verification Commands

```bash
# Install dependencies
npm install

# Run local development server on port 3000
npm run dev

# Run full automated functional, NLP, held-out benchmark, security & performance tests
npm test

# Type-check with TypeScript
npm run lint

# Build production bundle
npm run build
```

For full module-by-module formulas, confusion matrices, and QA evidence, see [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md).
