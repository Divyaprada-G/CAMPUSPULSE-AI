# CampusPulse AI — Technical & QA Documentation

This document records the implemented architecture, IndexedDB schema, local NLP algorithms, dataset separation methodology, observed evaluation metrics, security safeguards, and verification results for **CampusPulse AI**.

---

## 1. System Architecture

CampusPulse AI follows a layered, browser-native TypeScript architecture with zero external inference dependencies:

1. **Presentation Layer (`src/pages`, `src/components`)**:
   - Responsive light enterprise SaaS dashboard (`AppShell`, `Sidebar`, `Header`), Tailwind CSS v4 styling, pure SVG data visualizations (`Charts.tsx`), printable 7-section reports, and real-time `dexie-react-hooks` subscriptions (`src/hooks/useCampusPulseData.ts`).
2. **Application Service Layer (`src/services`)**:
   - `complaintService.ts`: Input sanitization, submission validation, unique `CMP-YYYYMMDD-XXXX` ID generation, `runNlpPipelineWithFallback`, duplicate group creation/attachment, and transactional Dexie writes.
   - `adminService.ts`: Status transitions (`Pending -> Under Review -> In Progress -> Resolved / Rejected`), department/priority overrides, admin remarks, duplicate group confirm/unlink/merge/recalculate, classifier retraining from `admin_correction` samples, and editable phrase/lexicon updates.
   - `dataManagementService.ts`: Synthetic sample dataset loader & strict isolation (`isSample === true`), full JSON backup/restore, CSV import/export.
3. **Analytics Engine (`src/analytics/analyticsEngine.ts`)**:
   - Live KPI aggregation, SLA/resolution turnaround metrics, 14-day & 6-month timelines, campus hotspots, department workload matrices, and structured 7-section reporting.
4. **Local NLP Engine (`src/nlp`)**:
   - Modular, deterministic pipeline executing completely locally in `< 5 ms` per grievance.
5. **Persistence Layer (`src/database/db.ts`, `init.ts`, `defaults.ts`)**:
   - Dexie v3 IndexedDB database (`CampusPulseAIDB`) with non-destructive migrations (`v1 -> v2 -> v3`).

---

## 2. Database Schema (`CampusPulseAIDB`, Version 3)

| Store | Primary Key & Indexes | Purpose |
| :--- | :--- | :--- |
| `complaints` | `id, language, category, sentiment, urgency, priority, location, department, status, duplicateGroupId, createdAt, updatedAt, source, isSample` | Core grievance records, embedded summary NLP snapshot, status history, remarks |
| `processingResults` | `id, complaintId, detectedLanguage, predictedCategory, processedAt, isSample` | Detailed normalized tokens, sparse TF-IDF vectors, entity extraction, summaries |
| `duplicateGroups` | `id, category, primaryComplaintId, status, createdAt, isSample` | Similarity clusters, member IDs, pairwise cosine scores |
| `categories` | `id, name, active` | 5 grievance categories with default department routing and SLA hours |
| `departments` | `id, name, active` | University departments and contact metadata |
| `locations` | `id, name, zone, active` | Campus blocks, hostels, dining halls, labs, and gates |
| `activityLogs` | `id, complaintId, action, timestamp, isSample` | Timestamped audit events including fallback & data operations |
| `applicationSettings` | `id` | Thresholds (`duplicateSimilarityThreshold: 0.38`, `priorityThresholds: 82/54/32`), `ngramMax: 2` |
| `evaluationResults` | `id, evaluatedAt` | Logged local evaluation runs |
| `trainingExamples` | `id, category, source, complaintId, createdAt` | 100 base examples + admin correction retraining pool |
| `nlpModels` | `id, version, updatedAt` | Persisted active Naive Bayes and Logistic Regression models |
| `languageResources` | `id, updatedAt` | Editable `phrase_mappings` and `sentiment_lexicon` stores |

---

## 3. Local NLP Methodology & Algorithms

### 3.1 Language Identification (`src/nlp/languageDetector.ts`)
- Inspects Kannada Unicode block (`\u0C80–\u0CFF`) ratio, Latin word ratio, and curated `ROMAN_KANNADA_INDICATORS`.
- Distinguishes `English`, `Kannada`, `Roman Kannada`, `Mixed Kannada-English`, and `Unknown` (numeric/symbol-only or unsupported scripts such as Devanagari).

### 3.2 Normalization & Negation-Preserving Tokenization (`src/nlp/normalizer.ts`)
1. Unicode NFC normalization, quote/dash standardization, and Latin lowercasing (preserving Kannada script intact).
2. Repeated-character collapsing (`{3,}` -> single letter, e.g., `workkkkk` -> `work`, preserving `oo`/`ee`/`ll`).
3. Longest-first application of enabled Kannada, Roman Kannada, and student shorthand phrase mappings (`work agtilla -> not working`, `neeru -> water`, `wrking -> working`, `projctor -> projector`).
4. Tokenization (`/[\u0C80-\u0CFF]+|[a-z0-9]+/gi`) and stop-word filtering that explicitly retains negation cues (`PRESERVED_NEGATIONS`: `not`, `no`, `never`, `cannot`, `illa`, `alla`, `ಇಲ್ಲ`, `ಅಲ್ಲ`, `ಬೇಡ`).

### 3.3 Feature Extraction (`src/nlp/tfidf.ts`)
- Term Frequency (`TF`), Smooth Inverse Document Frequency `idf(t) = log((N + 1) / (df(t) + 1)) + 1`, and unit L2 vector normalization.

### 3.4 Classification Models (`src/nlp/classifier.ts`)
- **Multinomial Naive Bayes (`nb-v2.0.0`)**: Unigrams + bigrams, Laplace smoothing `α = 1.0`, temperature-scaled softmax (`0.55`) over log-posteriors.
- **Multinomial Softmax Logistic Regression (`lr-v2.0.0`)**: Trained with SGD (`35` epochs, learning rate `0.45`, L2 penalty `0.001`) over L2-normalized TF-IDF unigram+bigram vectors.

### 3.5 Sentiment Analysis (`src/nlp/sentimentAnalyzer.ts`)
- Multilingual weighted lexicon (`English`, `Kannada`, `Roman Kannada`) with 2-token backward / 1-token forward negation flipping, intensifier boosting (`1.4x`), standalone unavailability phrase checks (`not downloadable`, `no hot water`, `did not ring`), and morphological Kannada negative verbal suffix matching (`-ುತ್ತಿಲ್ಲ`, `-ಾಗಿಲ್ಲ`, `-ಕ್ಕಿಲ್ಲ`, `-ಡಿಲ್ಲ`, `-ಲಿಲ್ಲ`).

### 3.6 Priority & Urgency Calibration (`src/nlp/priorityEngine.ts`)
- Weighted additive scoring from base `20`:
  - Strict safety/medical/hazard terms (`electric shock`, `ragging`, `food poisoning`, `ಕಿರುಕುಳ`, `ಅಪಾಯ`) immediately elevate to `Emergency` (`Urgent`).
  - Facility severity (`unsafe`, `no water`, `hall ticket`) and explicit time urgency (`exam tomorrow`, `naale exam`, `ತಕ್ಷಣ`) add calibrated points.
  - Duplicate cluster recurrence adds up to `+20` points.
  - Positive sentiment lowers score (`-12`) to prevent misclassifying appreciative feedback as urgent.

### 3.7 Duplicate Detection & Semantic Retrieval (`src/nlp/duplicateDetector.ts`, `src/nlp/searchEngine.ts`)
- `buildDuplicateFeatureTerms` weights canonical unigrams `2x` relative to bigrams so rare `df = 1` bigrams across `150+` complaints do not dilute shared core concepts.
- Pairwise Cosine Similarity with subtle contextual boosts (`+0.03` same category, `+0.05` same campus location when base cosine `> 0.12`).

### 3.8 Information Extraction & Extractive Summarization (`src/nlp/informationExtractor.ts`, `src/nlp/summarizer.ts`)
- Regex and gazetteer extraction for campus locations, room/block identifiers, departments, facilities, and dates (strictly returning `null` when absent).
- Frequency-weighted sentence scoring with lead bias (`1.15x`) and Jaccard redundancy suppression (`> 0.65` overlap skipped) capped cleanly to `maxSentences` and `maxLength`.

---

## 4. Datasets & Train/Test Separation

| Dataset | Count | Purpose | Separation Policy |
| :--- | :---: | :--- | :--- |
| `BASE_TRAINING_DATASET` (`trainingDataset.ts`) | 100 | Model training (`20` per category across 5 classes) | Never used as held-out evaluation |
| `SEED_COMPLAINTS` (`seedDataset.ts`) | 155 | Synthetic sample UI demonstration (`isSample: true`) | Isolated from real submissions & held-out set |
| `HELD_OUT_TEST_SET` (`heldOutDataset.ts`) | 60 | Unseen classification & sentiment evaluation (`12` per category) | Verified disjoint (`disjointVerified: true`) |
| `HELD_OUT_DUPLICATE_PAIRS` (`heldOutDataset.ts`) | 28 | Binary duplicate detection evaluation (`14` true / `14` hard false) | Disjoint pair benchmark |
| `HELD_OUT_RETRIEVAL_CORPUS` & `QUERIES` | 15 docs / 10 queries | Ranked `Precision@K` retrieval evaluation | Disjoint query benchmark |

---

## 5. Observed Held-Out Evaluation Metrics

### 5.1 Category Classification (`N = 60`, 5 Classes)

**Multinomial Naive Bayes** — Accuracy: **93.3%** | Macro Precision: **94.1%** | Macro Recall: **93.3%** | Macro F1: **93.4%**

Confusion Matrix (`[Infrastructure, Academics, Hostel and Food, Laboratory and Equipment, Placement and Administration]`):
```
[11,  0,  1,  0,  0]  Infrastructure            (P: 84.6%, R: 91.7%, F1: 88.0%)
[ 0, 12,  0,  0,  0]  Academics                 (P: 100%,  R: 100%,  F1: 100%)
[ 0,  0, 12,  0,  0]  Hostel and Food           (P: 85.7%, R: 100%,  F1: 92.3%)
[ 2,  0,  0, 10,  0]  Laboratory and Equipment  (P: 100%,  R: 83.3%, F1: 90.9%)
[ 0,  0,  1,  0, 11]  Placement & Admin         (P: 100%,  R: 91.7%, F1: 95.7%)
```

**Logistic Regression (SGD + L2)** — Accuracy: **95.0%** | Macro Precision: **95.1%** | Macro Recall: **95.0%** | Macro F1: **94.9%**

Confusion Matrix:
```
[10,  1,  1,  0,  0]  Infrastructure            (P: 90.9%, R: 83.3%, F1: 87.0%)
[ 0, 12,  0,  0,  0]  Academics                 (P: 92.3%, R: 100%,  F1: 96.0%)
[ 0,  0, 12,  0,  0]  Hostel and Food           (P: 92.3%, R: 100%,  F1: 96.0%)
[ 1,  0,  0, 11,  0]  Laboratory and Equipment  (P: 100%,  R: 91.7%, F1: 95.7%)
[ 0,  0,  0,  0, 12]  Placement & Admin         (P: 100%,  R: 100%,  F1: 100%)
```

### 5.2 Sentiment Analysis (`N = 60`: 50 Negative, 5 Neutral, 5 Positive)

Accuracy: **98.3%** | Macro Precision: **94.4%** | Macro Recall: **99.3%** | Macro F1: **96.6%**

Confusion Matrix (`[Negative, Neutral, Positive]`):
```
[49,  1,  0]  Negative  (P: 100%,  R: 98.0%, F1: 99.0%)
[ 0,  5,  0]  Neutral   (P: 83.3%, R: 100%,  F1: 90.9%)
[ 0,  0,  5]  Positive  (P: 100%,  R: 100%,  F1: 100%)
```

### 5.3 Duplicate Detection & Semantic Retrieval Algorithm Comparisons

- **Duplicate Detection (`28` pairs)**:
  - Raw Keyword Jaccard: `TP=12, FP=0, FN=2, TN=14` -> Accuracy **92.9%**, Precision **100.0%**, Recall **85.7%**, F1 **92.3%** (missed cross-lingual Kannada/Roman-Kannada pairs).
  - Phrase-Normalized TF-IDF Cosine: `TP=14, FP=0, FN=0, TN=14` -> Accuracy **100.0%**, Precision **100.0%**, Recall **100.0%**, F1 **100.0%**.
- **Retrieval (`10` queries over `15` documents)**:
  - Raw Keyword Overlap: `P@1: 90.0%`, `P@3: 90.0%`, `P@5: 90.0%`.
  - Phrase-Normalized TF-IDF Semantic Retrieval: `P@1: 100.0%`, `P@3: 100.0%`, `P@5: 100.0%`.

---

## 6. Automated QA Suite Coverage (`npm test`)

All **4 test suites (`22` tests)** execute via Vitest with `fake-indexeddb`:
1. `src/nlp/__tests__/nlp.test.ts` (12 tests): Normalization, language detection, Kannada phrase mappings, negation preservation, TF-IDF L2 vectors, Naive Bayes + Logistic Regression + retraining, sentiment/negation flips, priority calibration, cosine similarity, duplicate matching, entity extraction, summarization.
2. `src/nlp/__tests__/evaluation.test.ts` (2 tests): Full disjoint held-out benchmark assertions + edge-case battery (empty/whitespace rejection, symbol/Devanagari `Unknown` detection, spelling typos, short inputs, long summarization, ambiguous neutral inquiries).
3. `src/integration/__tests__/endToEnd.test.ts` (4 tests): Submission validation, multilingual persistence, full admin lifecycle, duplicate confirm/unlink/merge/recalculate without deletion, analytics, 7-section reports, CSV round-trip preserving duplicates, and lexicon/settings updates.
4. `src/integration/__tests__/qaSecurityAndPerformance.test.ts` (4 tests): Sanitization + Kannada preservation, OWASP CSV formula neutralization, malformed/polluted JSON backup rejection, NLP fallback error safety (`fallback-safe-v1`), 155-record batch performance & sample isolation, and complete simulated page-reload acceptance flow.
