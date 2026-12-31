# Medsis Phone, Part 1: The Daily Loop

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Android app that reads Maya's papers itself and lets her finish a day: organs turn green, the streak grows, warnings fit the risk.

**Architecture:** `phone/rules` is plain Kotlin: a port of the laptop's paper rules plus the new game. `phone/app` is Compose on top of it. The laptop's TypeScript writes its results to JSON once, and the Kotlin tests must match them.

**Tech Stack:** Kotlin 2.5.0, Android Gradle Plugin 9.5.3, Gradle 9.9.4, Java 17, Compose BOM 2026.12.00, kotlinx-serialization 1.13.0, PDFBox-Android 2.0.27.0.

**Spec:** `docs/superpowers/specs/2026-12-29-phone-app-design.md`

**Status, 29 December 2026:** built, together with parts 2 to 4 (reminders and widgets, all sections, sharing), at the user's request without separate plans. Not built: part 5, reading aloud, and the laptop change that stops double tablet reminders. How to build and test is in `phone/README.md`.

## Global Constraints

- Android 9 (`minSdk 28`) and newer. Everything lives in `phone/`; no file of the laptop app changes.
- No AI, analytics or adverts. Part 1 does not ask for network access.
- Green means "cared for today" and never replaces a real test result. Colour is never the only sign.
- One tick per dose. "Take your tablet" for at most 60 minutes; after that only "Did you take it?".
- A day counts when every tablet question is answered and at least two thirds of the goals are done.
- Colours and font are those in `src/renderer/src/styles.css`.
- The folder is not a git repository, so tasks end with passing tests, not a commit.

## Review Focus

- A person with no papers, or none that give a goal: a calm empty body, no streak lost. (Task 4)
- The clock or time zone moves backwards: a finished day is never settled twice. (Task 4)
- The phone restarts, which sets the step counter to 0: today's steps don't drop or go negative. (Task 5)
- A PDF that is a scan, locked or damaged: a plain message, and the app stays open. (Task 6)
- Text at the largest size on a 360 dp wide phone: nothing cut off, the tick button still reachable. (Task 7)

---

### Task 1: Project, and the laptop's results as test data

**Files:** Create `phone/settings.gradle.kts`, `phone/build.gradle.kts`, `phone/gradle.properties`, `phone/rules/build.gradle.kts`, `phone/golden.ts`, `phone/rules/src/test/resources/golden/*.json`

**Produces:** for each paper `<id>.lines.json` (`Doc` before sections) and `<id>.doc.json`; for `maya` and `hari`: `record`, `advice`, `slots`, `spots`, all worked out for 2026-12-29.

- [ ] Install the Android command-line tools, platform 36 and build tools in `~/Android/Sdk`, after the user accepts Google's licence.
- [x] Write `golden.ts`, which imports the laptop's rules, reads `resources/documents` and `tests/papers`, and writes the JSON with sorted keys. Run it twice: `git diff --no-index` between runs shows nothing.
- [ ] `./gradlew :rules:test` runs and passes with one test that loads every golden file.

### Task 2: Dates and papers

**Files:** Create `phone/rules/src/main/kotlin/app/medsis/rules/{Types,Dates,Papers}.kt`; test `GoldenPapersTest.kt`

**Produces:** `data class Doc`, `Line`, `Cell`, `Section`, `Passage`, `Table`, `Ref` with the laptop's field names; `fun datesIn(text: String): List<Found>`; `fun buildDoc(lines: List<Line>, pages: List<Page>, id: String, file: String): Doc`

- [x] Failing test: for all 14 papers, `buildDoc(lines) == doc.json`.
- [x] Port `src/shared/dates.ts` and `buildDoc` from `src/main/pdf.ts`. Run until all 14 match.

### Task 3: Medicines, results, advice and organs

**Files:** Create `.../rules/{Record,Advice,Slots,Spots}.kt`; test `GoldenRecordTest.kt`

**Produces:** `fun buildRecord(docs: List<Doc>): Record`; `fun readAdvice(r: Record, docs: List<Doc>, today: String, answers: Map<String, Answer>): List<Advice>`; `fun slots(r: Record, times: Times): Slots`; `fun spots(r: Record, docs: List<Doc>, today: String): List<Spot>`

- [x] Failing test: each result equals its golden file for `maya` and `hari`.
- [x] Port `record.ts`, `advice.ts`, `slots` from `reminders.ts`, and the spots and `mark` from `summary.ts`. Run until they match.

### Task 4: The game

**Files:** Create `.../rules/Game.kt`; test `GameTest.kt`

**Produces:**
- `enum class Organ { EYES, THYROID, LUNGS, HEART, LIVER, SUGAR, FATS, KIDNEYS, FEET }`
- `data class Goal(val id: String, val title: String, val helps: Set<Organ>, val slots: List<String>, val general: Boolean, val ref: Ref?)`
- `fun goalsFor(r: Record, advice: List<Advice>, docs: List<Doc>, slots: Slots): List<Goal>`
- `data class Day(val date: String, val taken: Set<String>, val answers: Map<String, String>)`
- `fun green(organ: Organ, goals: List<Goal>, day: Day): Share` (`done`, `of`)
- `fun settle(goals: List<Goal>, day: Day, before: Map<String, End>): End` with `End { KEPT, REST, FORGIVEN, MISSED }`
- `fun streak(ends: Map<String, End>, today: String): Int`
- `fun warnings(goals: List<Goal>, spots: List<Spot>, days: List<Day>, now: String): List<Warning>`

- [x] Failing tests, with Maya's record:
  - `goalsFor` gives 8 goals; metformin is one goal with slots `meal1`, `meal2`; walk helps HEART, SUGAR, FATS; vegetables and feet are `general`.
  - EYES mirrors HEART and SUGAR together; LUNGS has 0 of 0.
  - 6 of 8 with every tablet answered is KEPT; 5 of 8 is MISSED; 7 of 8 with one tablet unanswered is MISSED; a tablet answered "no" with 6 of 8 is KEPT.
  - `feel:<day> = bad` is REST; REST and FORGIVEN neither add to nor end a streak; a second miss within 7 days is MISSED.
  - No goals at all is REST. Settling an already settled day returns the same end.
  - At 60 minutes past, a dose may be ticked from "take"; at 61 only the question is offered; a day that has ended can't be ticked.
  - One missed dose is blue; the same slot missed two days running is amber; walking missed 3 days running is blue; nothing in the game gives red. An organ outside its range sorts first.
- [x] Implement until they pass.

### Task 5: Steps

**Files:** Create `.../rules/Steps.kt`; test `StepsTest.kt`

**Produces:** `fun stepGoal(days: List<Int>, last: Int?): Int?` (null for the first 7 days); `class StepCount(base, soFar) { fun read(sensor: Long): StepCount }`

- [x] Failing tests: under 7 days gives null; the median day 4,000 gives 4,200; never more than 500 above `last`; never above 8,000; sensor going 5,000 to 120 after a restart adds 120 and never goes down.
- [x] Implement until they pass.

### Task 6: Storage and reading PDFs

**Files:** Create `phone/app/build.gradle.kts`, `AndroidManifest.xml`, `phone/app/src/main/kotlin/app/medsis/phone/{Vault,Store,Pdf,Home}.kt`; assets: the ten sample PDFs, font, icon

**Produces:** `class Store` with `taken(day)`, `setTaken(day, slot, yes)`, `answer(key)`, `saveAnswer(key, value)`, `papers()`, `addPaper(name, bytes)`; tables `taken` and `care` with the laptop's columns; `fun readLines(bytes: ByteArray): Pair<List<Line>, List<Page>>`

- [ ] Device test: all 14 PDFs, read by PDFBox and put through `buildRecord`, give the same medicines, doses, results and dates as the golden files. Positions may differ slightly; meaning may not.
- [ ] Device test: a scan, a locked PDF and a cut-off file each give a plain message.
- [ ] Device test: the stored file contains neither "Metformin" nor "Maya", and opens again after a restart.
- [ ] Implement until they pass.

### Task 7: The Today window

**Files:** Create `phone/app/src/main/kotlin/app/medsis/phone/ui/{Theme,Body,Today,OrganSheet,Unwell,Welcome}.kt`, `Walk.kt`, `MainActivity.kt`

**Consumes:** everything above. **Produces:** the running app.

- [ ] Body: the paths of `src/renderer/src/Body.tsx`, filled from pale to green by `green()`, with TalkBack text such as "Blood vessels, 2 of 3 done today, LDL 109, higher".
- [ ] Today: streak, body, the next goal with one Tick button, steps, one warning at most, "Not feeling well?", "Upload a document", "Call for help". The help button opens the dialler with 102 or the family number and never calls by itself.
- [ ] Organ sheet: goals, the real result, and "Why?" with the paper line and its date, or "General advice, not from your papers".
- [ ] "Not feeling well?" sets a rest day. Chest pain and hard to breathe show the numbers first and stop a walk being timed.
- [ ] Timed walk: large Stop button; 10 minutes completes the walking goal. Without permission to count steps, walking can be ticked by hand.
- [ ] On a phone: finish Maya's day from first start, restart the app, and see the same day. Check light, dark, largest text on a 360 dp screen, TalkBack and reduced motion, with screenshots.
