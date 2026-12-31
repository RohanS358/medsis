# Medsis

A desktop app that helps people understand their medical papers. It works fully on their own laptop with the internet off. An online half exists, for a second laptop and for family far away, but it is switched off in this version.

Anyone can use it with their own papers. **Maya** is the sample: "Just try it, with sample papers" on the first screen opens her ten papers, and the examples below use them.

**The rule it is built on: the model picks a tool, and rules do the rest.** Looking things up, storing, changing, comparing papers and timing reminders are ordinary tested code. Nothing the model writes is shown as an answer. Every medical line is copied from a paper, worked out from the papers by rules, or taken from what she typed, and each has a button that opens its source.

![An answer beside the paper it came from](docs/screenshots/2-answer.png)

A few things are general knowledge rather than from her papers: what a medicine is usually for, word meanings, and which antibiotics belong to the penicillin family. The word meanings and medicine uses say so when she points at them.

Maya is fictional and all documents are synthetic, including those of Hari, whose papers in `tests/papers` are laid out like other clinics'. This is not medical advice.

## Run it

**From an installer, nothing else is needed.** The AI is part of Medsis: its backend starts it, and stops it when Medsis closes. No Ollama, no download, no internet.

To run it from the code you need [Node 24+](https://nodejs.org). Do this once while online:

```bash
npm install
npm run ai
npm run build
```

`npm run ai` puts the engine and the model (2.7 GB) in `resources/ai`. It fetches about 4 GB, and goes on where it stopped if the connection drops. Both are pinned to the builds tested here.

For spoken questions, which are optional, also run `npm run ear` once (660 MB). Her words appear as she says them, and it stops when she goes quiet. Without it there is no microphone button, and everything else works.

Then, with the internet off:

```bash
npm start
```

**A laptop with 8 GB of memory and no graphics card is enough.** The AI takes about 3 GB while in use and leaves memory after ten quiet minutes. If memory is short, it steps aside while she speaks and comes back when she has finished. It is not loaded while Medsis starts hidden with the laptop.

Rust is not needed: the compiled core is included as `resources/core.wasm`. To rebuild it, run `rustup target add wasm32-unknown-unknown` and `npm run core`.

Installers: `npm run dist` builds for the system it runs on (`.deb` and AppImage, Windows `.exe`, macOS `.dmg`). On GitHub, `build.yml` builds all three, for a tag such as `v1.0.1` or when started by hand. They are unsigned. Run `npm run ai` and `npm run ear` first; the build stops if either is missing. To build for Windows on another system, run `npm run ai -- win` as well.

**Windows: give people two things together,** the `.exe` and the folder `ai-model` beside it in `dist`. A Windows installer can't hold more than 2 GB, so it copies the model from that folder. Without the folder, Medsis installs but can't chat.

The installed app takes about 4 GB. It includes only the engine's processor part, so on Windows and Linux it does not use a graphics card.

## What is in it

Maya can run all of it by talking. One sentence sets off everything that should follow, and she sees what was done.

| She says | What happens, without the AI |
|---|---|
| "I have pain in my chest" | Numbers to call come first. It is written down, put on the doctor's page, and offered to the family members she shares warnings with. Then one-tap questions: is help coming, how strong, how long, doing what, before? It asks again after 10 minutes. If she does not answer, her family sees that. |
| "I feel dizzy" | Written down with what her papers say, a question or two, and asked about again that evening. Three times in a week, and it asks her to phone the clinic. |
| "I took my tablets, my pressure was 172/98" | Both done, each with Undo. The reading is compared with her papers. A very low or high one says what to do first. |
| "I took my tablets twice", "I took amlodipine" | Never ticked. Too many brings up help. If it is not clear, Medsis asks. A stopped medicine is named, with the paper that stopped it. |
| "Ask Asha to call me" | Sent after a "Yes". Asha can answer with one tap, and Maya sees it. |
| "hi", "I feel lonely", "what is next today?", "make the letters bigger", "open settings" | A friend answers, or the app does it. |

Three buttons are always under the talk box:

- **Not feeling well?** offers what she had lately first, then what her papers warn about. **Pain** opens the body, front and back: she presses the place, then the kind of pain. Rules decide what comes next. Chest pain, or sudden strong pain in the head, belly or back, goes straight to help. For places like the left arm it asks about the chest too, and says that this is general advice.
- **Upload a document** opens the file manager at once, for a PDF or a photo. Medsis never uses the camera.
- **Call for help** shows the numbers and tells the family at once, with "That was a mistake" to take it back. A laptop can't place the call itself, so the number is shown to dial.

It never claims that someone knows. "It has reached Asha" appears only after her copy of Medsis has opened the message and sent back a sealed receipt; until then it says to call. Asking for an update proves nothing, as anyone on the Wi-Fi can do that. An older copy sends no receipt, so there it stays at "not yet".

The first time she opens it each day, Medsis gives a short briefing: at most four lines on what is still to come. Rules write it, so it is there at once, while the AI loads behind it (the logo breathes until it is ready). Danger signs and tablets due now still come first.

What her doctors asked of her does not stay in the papers. Rules sort it, in the doctor's own words: a job stays open until she ticks it or a later paper shows it done, "report any muscle pain" becomes a short question about once a month, and the evening before a fasting blood test she hears when to stop eating. Once a day, after four, it asks about one habit (walking, sugar, salt; from a leaflet, marked as general advice, feet and vegetables), each in its turn, never while she is unwell, and Settings turns it off. Advice for an illness that is over, or a medicine that was stopped, drops out. The list is in Health, on the Summary.

Medsis also comes to Maya, instead of waiting to be asked. It shows one short note at a time and she answers with a tap. The sidebar leads everywhere else, and also lists her chats and the family. In a narrow window it moves to the bottom, like on a phone.

| Place | What Maya gets |
|---|---|
| **Today** | One note at a time, in order of importance: warnings, tablets due now, her reminders, the visit, papers that disagree, "How do you feel today?", and one small question a day. When it is about tablets, or all is quiet, the day's tablets as four pictures. One box to type or speak. Answers come only from her papers and what she told it, each line with its source. Danger signs named in her papers get "Get help now" at once, without the AI, with the ambulance and family numbers as large buttons. A laptop can rarely place a call, so pressing one fills the screen with the number to dial. The ambulance number starts as Nepal's 102 and can be changed under Family. |
| **Meds** | What to take, with a picture for when. Where two papers disagree, that tablet says so: which one to go by, why, and whether the doctor has been asked. It closes once she ticks the question, or a newer paper settles the dose. **Old strips**: she types what is printed on each one and it goes on a pile: keep, ask the pharmacist, take back. **Reminders**: her tablet times and her own reminders. |
| **Health** | **Summary**: everything a doctor asks about on one sheet to print or save, with her questions and what happened lately. **Numbers**: four charts beside the doctor's own words, and readings she adds. **Papers**: what to do and what it found, for each one. She can add a PDF, or a **photo**: the AI copies the print, she compares, and only then does it count. **About me**: what she tells it, compared with her papers, and how she felt this week. |
| **Calendar** | The next visit, what to do before it, and what is due later. |
| **Family** | Who sees hers, and what each one sees. Whose she sees: anyone who gave her their code opens as a read-only summary. A warning of theirs is brought up on Today, after her own. Nothing of theirs is mixed into her record, answers or reminders. |

Pop-ups come for tablets (with one gentle repeat within the hour, never later), visits, checks that are due, a daily "How are you today?" and the small question. They never name a medicine, and check-ins can be turned off.

Settings has three views: **Simple** (one thing at a time, the default), **Compact** (the day beside it) and **Technical** (numbers, sources and details open).

It asks only what Maya alone can know, such as how she feels. What her papers say, or what a doctor should settle, is never asked of her; doubts go on her list for the doctor. Warnings have three levels, each with its own colour and word: red for urgent, amber for take care, blue for good to know.

## How it works

```
PDF, or photo she has checked -> lines -> record (rules) -> facts, each with its sources
                                                               |
message -> danger signs (rules) -> plain requests (rules) -> which tools fit (rules) -> model picks one -> tool runs (rules)
                                                               |
                                     shows lines with sources, or offers a change and waits for "Yes"

Common questions (doses, results, visits, vaccines, what a word means, "your papers don't say") never reach the model: rules pick the tool at once.

A statement the rules did not know is also held against a list of danger signs by the model, whichever tool it picked.
The model can only make Medsis ask "Is it chest pain?". Nothing is urgent until she taps yes.
```

| Part | Where |
|---|---|
| Window, network lock | `src/main/index.ts` |
| Backend, one function per action | `src/main/backend.ts` |
| PDF reading | `src/main/pdf.ts` |
| Medicines, results, disagreements, follow-ups | `src/main/record.ts` |
| History checks, strip check, danger signs | `src/main/history.ts` |
| Lines an answer may contain | `src/main/facts.ts` |
| **The tools the model can pick** | `src/main/tools.ts` |
| **What it understands without the AI** | `src/main/companion.ts` |
| **Too many tablets, and thoughts of suicide** | `src/main/harm.ts` |
| What she took, held against her papers before a tick | `src/main/tablets.ts` |
| **What follows when something is wrong** | `src/shared/episodes.ts` |
| One person per laptop, and starting fresh | `src/main/people.ts` |
| **What to bring up, and when: the cards** | `src/main/care.ts` |
| **What a doctor asked of her: jobs, things to report, habits, and what is over** | `src/main/advice.ts` |
| Pop-ups | `src/main/reminders.ts` |
| Sign-in | `src/main/account.ts` |
| Family sharing | `src/main/family.ts` |
| **Going online: Google, encryption, the queue** | `src/main/online.ts` |
| The server, for Postgres | `server/index.ts` |
| Photos of papers | `src/main/photo.ts` |
| What the voice says about a card or warning (its own words, not the screen's) | `src/main/saying.ts` |
| Speaking: how numbers and dates sound, and the voice | `src/main/speech.ts`, `src/main/speaker.ts` |
| Listening: words as she says them, and how long a quiet means she has finished | `src/main/listener.ts` |
| Path of a message, and the local models | `src/main/answer.ts`, `src/main/ai.ts` |
| Starting and stopping the AI engine inside Medsis | `src/main/engine.ts` |
| Storage (SQLite in memory, one locked file on disk) | `src/main/db.ts` |
| **Encryption on this laptop** | `src/main/vault.ts` |
| Search and spelling match (Rust to WebAssembly) | `core/src/lib.rs` |
| Interface (React) | `src/renderer/src` |

## Sign-in and family

The password is asked once. After that Medsis opens by itself, also after a restart, until she presses Lock or has set it to lock by itself. One person uses Medsis on each laptop. They can change their name and password, lock by themselves after a while, or delete everything of theirs, under Settings; after that the next person can start. Everyone gets the same app; only the sample starts with papers. An account from an older Medsis that "looked after someone" opens as any other, with everything in it.

Updates to family are sealed with AES-256-GCM, using a code only that contact has. Adding someone shares nothing the other way: each decides for themselves. Updates travel over the home Wi-Fi while both are on, where the devices find each other by themselves, as a file Maya sends herself, or over the internet if both link Google. Family can answer a warning or a message with one of three fixed replies.

### Going online (switched off)

`resources/online.json` has no server address, so nothing is sent to any server and there is no Google button, on the laptop or the phone. To switch it on, put an address there and build both apps again. What follows describes it when it is on.

Medsis is complete without the internet. In Settings, or on the first screen, she can link a Google account. Then:

- Her record is also kept online, for a second laptop or a new one. On a new laptop she needs Google and her recovery code.
- Family far away get their updates by themselves, and can answer.

The laptop's own copy always comes first. Every change is saved there at once and waits in a queue until there is internet, so nothing is slower or missing offline. Everything is encrypted before it leaves, with a key the server never has. The server does know her Google account number, how much she stores and when.

Google opens in her normal browser; the Medsis window itself still cannot reach the internet. The server is in `server/`, and [server/README.md](server/README.md) explains how to put it on cPanel. Its address is in `resources/online.json`; with an empty address there is no Google button.

### What is protected, and what is not

| | |
|---|---|
| **On the laptop** | Records, papers, photos and the online key are locked with AES-256-GCM. The computer's keychain (GNOME, KDE, macOS or Windows) opens them at the start, so the password is asked only once. Without a keychain it is asked at every start. |
| **On the way, and online** | Locked before it leaves, sent over HTTPS only. The server never has the key, and keeps no name or email. |
| **Passwords and codes** | Stored only as scrypt hashes. After five wrong tries there is a growing wait, which a restart does not reset. |
| **A lost laptop** | Settings, "I lost a laptop", signs all other laptops out of the online copy. |
| **The packaged app** | Can't be started as a plain Node program, and refuses a Node debugger. It uses only its own AI, and no setting from outside can send it online. |

What it cannot do:

- Someone using the computer while its owner is signed in to it, and who knows how, can reach what the keychain opens. Lock the computer too.
- The person's name, and whether they are a family member, can be read without a password, because the sign-in page shows them.
- The server can see a Google account number, how much is stored, and when. It cannot see what.
- A PDF or update file someone saves themselves is outside Medsis. PDFs are not locked.
- Losing the recovery code and every laptop means the record is gone. Nobody can open it.

### Papers it can read

PDFs with real text, and photos the person has checked. It knows the common names for columns and headings, dates such as 14/03/2026 or 14 Mar 2026, and doctors' shorthand such as BD or 1-0-1. When it is not sure of a date, a name or a medicine, it says so instead of guessing. Dates in the Nepali calendar, handwriting, and brand names are not worked out: a brand and its generic count as two medicines.

To try both sides on one laptop, run a second copy with its own data:

```bash
MEDSIS_DATA=/tmp/medsis-family npm start
```

In the first, add someone under Family, turn on sharing, and open their invitation code. In the second: Family, Add someone, "See theirs, with their code". Without a home network, open "Not working?" there and type `127.0.0.1`.

## Nepali

Choose नेपाली on the first screen or in Settings, on the laptop and on the phone. Screens, answers, warnings and reminders are then in Nepali, and questions can be typed in Nepali.

- **Phrases** are in `resources/nepali/phrases.json`, used by both apps. The rules keep working in English; text is translated by rule on its way to the screen, never by the AI. A phrase that is not in the file stays in English.
- **What stays as printed:** medicine names, doses, and quotes from papers.
- **Questions** in Nepali are matched by rules (`src/main/asked.ts`), danger signs first. What they don't know is said to be not understood.
- **The font** is named in `resources/nepali/font.json`. Now it is Mukta. To try another, put its files in that folder and change the names. `larger` sets the size of Nepali letters. The ARAP 001 font we also tried is not in this repository, as we know no licence for it; git ignores it if it is in the folder. An old font that types Nepali on English keys must be converted first: see `tools/nepali-font.py`, which also sets size, thickness and letter spacing.
- **Not yet:** the voice and the microphone know only English, so they are hidden in Nepali. No Nepali speaker has checked the wording.

## On a phone

There is a native Android app in `phone/`: the same sections, with daily goals on the picture of the body in place of the AI. See [phone/README.md](phone/README.md).

Until a phone is connected, the bottom right corner of the laptop says "Connect your phone" and leads through it: the app, Google, and the recovery code. After that it shows the phone's day: the streak, beside a fire that fills with what is done today. A press opens the week, steps, sleep, pulse and today's goals.

## Changes and security

What changed is in [CHANGELOG.md](CHANGELOG.md). To report a security problem, see [SECURITY.md](SECURITY.md).

Saved records carry a version number (`VERSION` in `src/main/db.ts`). A release that changes a table raises it and adds its step there. Records from a newer Medsis are refused and not touched.

## Licences

The code is [MIT](LICENSE), but the included HFC Female voice is for **non-commercial use only**. See [CREDITS.md](CREDITS.md).

## Tests

On every push, GitHub runs three quick jobs (`check.yml`): `laptop` (types, `npm test`, known advisories), `core` (Rust) and `phone` (107 tests; two more need a laptop or a server beside them). How to run the phone's tests is in [phone/README.md](phone/README.md).

| Command | What it checks |
|---|---|
| `npm test` | 145 tests: rules, storage, danger signs, every citation, other clinics' papers, attacks on the stored files and on the sharing, and a table of dangerous and harmless sentences (`tests/harm.test.ts`). No AI needed. |
| `npm run test:e2e` | The real app, driven as Maya would use it. |
| `npm run test:senses` | The real app: saving by chat, a photo, a spoken question, a real notification. Voice needs `npm run ear`. |
| `node tests/compare-tools.ts` | How often a model picks the right tool. Set `MEDSIS_MODEL` to compare. |
| `npm run test:family` | Two copies of the real app: Maya's and her daughter's. |
| `npm run test:start` | Four ways a start can go wrong. The window is never left blank. |
| `npm run test:quick` | The three quick buttons in the real app. No AI needed. |
| `npm run test:care` | The real app, looked after by talking alone, with her family listed under her talks. No AI needed. |
| `npm run test:streak` | The day in the corner: the streak, the fire, and that it covers nothing at any window size. Before that, connecting a phone, step by step. Needs Docker. |
| `npm run test:advice` | What the doctor asked, in the real app, up to the evening before the blood test. No AI needed. |
| `npm run test:online` | The online half with a real Postgres and a stand-in for Google: sync, conflicts, a new laptop, family far away, and the internet going away. Needs Docker. |
| `npm run eval` | 31 questions to the real model. This and `compare-tools.ts` need [Ollama](https://ollama.com) with the model. Add `-- --held-out` or `-- --fresh` for 35 more, `-- --off-topic` for questions it must decline, or `-- --talk` for things said in words no rule knows. |
| `npm run eval -- --danger` | 12 dangers in words no rule knows, and 38 harmless remarks. It prints how many were noticed; it has no pass mark. |

Settings, as environment variables: `MEDSIS_CPU=1` ignores the graphics card and uses 4 threads. `MEDSIS_MODEL` picks another local Qwen model, from an Ollama installed on the computer. `MEDSIS_DATA` sets where data is kept. `MEDSIS_SERVER` uses another online server. The installed app ignores `MEDSIS_MODEL` and `MEDSIS_SERVER`. `MEDSIS_TODAY=2027-02-10` sets the date shown (reminders use the laptop's clock).
