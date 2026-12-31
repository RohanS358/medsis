# How the history was made

Medsis was written from 28 to 31 December 2026, before it was in git. The branches below were made afterwards, on 31 December, from the finished code. So their dates are the day they were committed, not the day the work was done, and they are in the order in which one part needs another.

They come from three real states of the project:

- **1 to 22** are the first version, as it was on the morning of 31 December (122 laptop tests).
- **23 to 28** are the real changes made after the audit that day (137 tests).
- **29** is the real change to one kind of account (145 tests).

Each merge was checked by itself: the types are right, and all laptop tests that exist at that point pass. The last one is the working project, file for file. Changes after that are ordinary pull requests.

| | Branch | What it brings |
|---:|---|---|
| 1 | `feat/shared-model` | the types, dates and body places both halves use |
| 2 | `feat/search-core` | search and spelling match in Rust, compiled to WebAssembly |
| 3 | `feat/sample-papers` | Maya's ten papers and four from other clinics, all invented |
| 4 | `feat/record-rules` | from papers to one record, with a source for every line |
| 5 | `feat/spoken-numbers` | how numbers, dates and doses are said aloud |
| 6 | `feat/paper-reading` | PDFs, and photos the person has checked |
| 7 | `feat/encrypted-storage` | records locked with AES-256-GCM on the laptop |
| 8 | `feat/reminders-and-cards` | what to bring up, and when |
| 9 | `feat/local-ai` | the engine and the model run inside Medsis |
| 10 | `feat/tool-picking-chat` | the model picks a tool, rules do the rest |
| 11 | `feat/family-sharing` | sealed updates over the home Wi-Fi |
| 12 | `feat/daily-goals` | goals from the papers, and a streak |
| 13 | `feat/online-sync` | the optional online half, switched off |
| 14 | `feat/backend` | every action the window can ask for, in one place |
| 15 | `feat/nepali` | the whole app in Nepali |
| 16 | `feat/desktop-window` | the window, its network lock and the installers |
| 17 | `feat/voice` | spoken answers and spoken questions, offline |
| 18 | `feat/desktop-interface` | a calm interface: one thing at a time |
| 19 | `test/real-app` | the real app driven as a person would, and the model measured |
| 20 | `feat/phone-rules` | the same rules in Kotlin, held to the laptop's results |
| 21 | `feat/phone-app` | the Android app: goals on the body, alerts and widgets |
| 22 | `docs/first-version` | how Medsis was designed, and how to use it |
| 23 | `fix/family-receipts` | "It has reached Asha" only after her app confirms it |
| 24 | `fix/storage-and-window` | newer records are refused, and a damaged window file is harmless |
| 25 | `fix/dangerous-sentences` | too many tablets and thoughts of suicide are never praised or missed |
| 26 | `fix/clearer-numbers` | "above range, down from 8.1" instead of "higher" |
| 27 | `fix/phone-safety` | the same fixes on the phone |
| 28 | `chore/open-source` | licence, security contact, change list and safe build tools |
| 29 | `feat/one-account` | one kind of account, and family see a summary |
