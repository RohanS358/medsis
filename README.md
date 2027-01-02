# Medsis

**A companion that helps people understand their medical papers, with the internet off. A small AI on the laptop sorts what she says. It may chat freely, but anything about her health record comes from tested rules, and every such line shows the paper it came from.**

[![check](https://github.com/RohanS358/medsis/actions/workflows/check.yml/badge.svg)](https://github.com/RohanS358/medsis/actions/workflows/check.yml)
[![release](https://github.com/RohanS358/medsis/actions/workflows/release.yml/badge.svg)](https://github.com/RohanS358/medsis/actions/workflows/release.yml)
![tests](https://img.shields.io/badge/tests-169%20laptop%20·%20170%20phone%20·%202%20core-brightgreen)
![questions](https://img.shields.io/badge/health%20questions-66%2F66-brightgreen)
![internet](https://img.shields.io/badge/internet-not%20needed-195a5f)
![licence](https://img.shields.io/badge/code-MIT-lightgrey)

<p align="center"><img src="docs/gifs/chest-pain.gif" alt="Maya types that her chest hurts. Numbers to call come first, then five questions she answers with a tap, and it is all on the page for her doctor" width="800"></p>

*One sentence, recorded from the real app with the AI switched off: numbers to call come first, her daughter is on the list of who to tell, five taps follow, and the doctor's page is filled in.*

[Web page](https://rohans358.github.io/medsis/) · [Download](#download) · [See it work](#see-it-work) · [How it works](#how-it-works) · [Tests](#tests) · [Benchmarks](#benchmarks) · [Privacy](#privacy-and-security) · [Build it](#build-it-from-the-code) · [Limits](#known-limits) · [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later)

> **Not medical advice.** Maya is invented, and so are all the papers here, including those of Hari from "other clinics" in `tests/papers`.

---

## The problem

Maya is 52, runs a tea shop, and has type 2 diabetes and high blood pressure. In a year she got ten papers from a clinic, a laboratory, a hospital and an eye doctor. Her doctor wrote in November that she "sometimes gets confused about which tablets to take, as she still has old strips at home."

The papers make it worse. In May the clinic raised her metformin to 1000 mg. In July the hospital listed 500 mg, "as told by the patient, not checked against records". Both papers are real, both are dated, and the newer one is wrong.

So the first question Medsis answers is not "what does this say?" but **"which paper do I trust?"**

## The idea

The obvious design is to give the papers to a language model and let it answer. When I tried that, a model small enough for an ordinary laptop (Qwen3.5) said she could eat before a fasting test, and that her cholesterol had "gone up" when it fell. Those sentences sound just as calm as the right ones.

Medsis is built on the opposite rule:

> **The model sorts the message. The kind decides who answers. Of her medicines, results and safety, nothing the model writes is ever shown.**

| What she says | Who answers |
|---|---|
| A greeting, a joke, what to cook, a long day at the shop | The AI, in its own words |
| How health works in general, such as sleep or stress | The leaflets among her papers. If they say nothing, the AI, and it says "That is general, not from your papers" |
| How her illnesses work, such as what insulin does | The leaflets, or an honest "your papers don't say" |
| Her medicines, doses, results, visits, allergies | Rules, copied from the papers |
| "Should I stop it?" | Her doctor. Medsis says so, and shows what the papers say |
| Danger | Rules, before the AI is asked anything |

The AI can sort wrongly too. So a question that names a medicine or her body is never given to it to answer, whatever it picked, and what it writes is read by rules before she sees it. A dose, a medicine, "your sugar is fine" or "I have called your daughter" is thrown away ([`free.ts`](src/main/free.ts)). While I tested this, the model said that the pancreas "helps make sugar for your blood". That is why her illnesses are left to the leaflets.

Everything else follows from that:

| Decision | Why |
|---|---|
| Every medical line is copied from a paper, worked out from the papers by rules, or typed by her, and has a button that opens its source | She, her family or her doctor can check any line in one tap |
| A prescriber's decision outranks a list copied from memory | That settles the metformin question, and says why |
| Danger needs no AI | Chest pain, too many tablets, very low sugar or thoughts of suicide must work at once, also when the model is slow, wrong or missing |
| One sentence is enough | Someone who is unwell should not have to find four screens. Everything done has an Undo |
| "It has reached Asha" appears only after Asha's app has opened the message and sent a sealed receipt | Believing that help knows is dangerous if it doesn't |
| After an hour it stops saying "take your tablet" | A late nudge could cause a double dose |
| It comes to her, with one short note at a time | Too many choices confuse the person it is for |
| It asks only what she alone can know | What a doctor should settle goes on her list for the doctor |
| When it is not sure, it says so | A guess about a dose is worse than no answer |

A few things are general knowledge and not from her papers: what a medicine is usually for, what a word means, and which antibiotics belong to the penicillin family. The first two say so when she points at them.

## Download

Everything is on the [releases page](https://github.com/RohanS358/medsis/releases/latest). **One file for each system, with everything in it but the laptop's AI, which Medsis fetches by itself. No Ollama, no account, nothing else to install.** A laptop with 8 GB of memory and no graphics card is enough, with about 6 GB of free space.

| For | Download | Then |
|---|---|---|
| **Windows** 10 or newer | `Medsis-…-win-x64.exe`, 650 MB | Open it |
| **Linux** | `….AppImage` or `….deb`, 690 MB | Make the AppImage executable and open it, or install the `.deb` |
| **macOS** | `….dmg`, 820 MB, `arm64` for Apple chips or `x64` for Intel | Open it and drag Medsis to Applications |
| **Android** 9 or newer | `Medsis-…-android.apk` | Open it on the phone, and allow installing from this source |

### Or with one command

Linux, in a terminal:

```bash
curl -fsSL https://rohans358.github.io/medsis/install.sh | bash
```

Windows, in PowerShell:

```powershell
irm https://rohans358.github.io/medsis/install.ps1 | iex
```

Each finds the newest release, downloads it from this repository, compares it with its published checksum and installs it. On Debian, Ubuntu and the like that is the `.deb`, which asks for your password. On other Linux systems it is the AppImage, in `~/.local/bin`, with an entry among your apps. You can read them first: [`install.sh`](site/install.sh), [`install.ps1`](site/install.ps1). To remove Medsis again, use the Windows settings, `sudo apt remove medsis`, or delete `~/.local/bin/Medsis.AppImage` and `~/.local/share/applications/medsis.desktop`.

### What happens then

**The first time it opens, the laptop app downloads its AI by itself:** 2.7 GB, once. Everything that needs no AI works in the meantime. After a lost connection, or if Medsis is closed, it goes on where it stopped, and it checks that the file is exactly the one tested here. After that, no internet is needed.

**It keeps itself up to date.** Medsis looks for a newer version at the start and every six hours, fetches it quietly, and says when it is ready. Press **Update now**, or just close Medsis, and the new one is there next time, with everything kept. A `.deb` asks for the computer's password first, and on a Mac the button opens the download page, because the app is not signed. The phone looks once a day on Wi-Fi, and Android asks before it installs.

The apps are not signed by a company, so Windows and macOS warn at the first start. Checksums are in `SHA256SUMS-….txt`.

### The first five minutes

1. Press **Just try it, with sample papers**. Choose a name and a password, and keep the recovery code. Or start empty and add your own PDFs.
2. Ask *"Why does the hospital paper say metformin 500?"* and press the small label at the end of a line. The paper opens beside it, with the line marked.
3. Say *"I have pain in my chest"*. Then press *That was a mistake*.
4. Say *"I took my tablets, my pressure was 172/98"*. Two things are done, each with Undo.
5. Open **Health** for the one sheet a doctor would want, and print it.

## See it work

All desktop films below are recorded from the real app by [`docs/record.ts`](docs/record.ts), with the model switched off to show what the rules do alone. The phone films are made of the app's real screens, drawn by its own tests.

### Which paper do I trust?

<img src="docs/gifs/which-paper.gif" alt="Asked why the hospital paper says metformin 500, Medsis gives the current dose, both papers and the reason, and opens the paper beside the answer" width="800">

### What must never be praised

"I took my tablets" gets "Well done". "I took my tablets **twice**" must not. An audit found that an early version did exactly that; now it is a [table of sentences](tests/harm.test.ts) that every change must pass.

<img src="docs/gifs/dangerous-doses.gif" alt="I took my tablets twice brings up help and ticks nothing. I took amlodipine names the paper that stopped it" width="800">

### Where does it hurt?

<img src="docs/gifs/where-it-hurts.gif" alt="She presses the place on a body, front or back, and the kind of pain. It is written down for the doctor" width="800">

### A walk through the app

<img src="docs/gifs/tour.gif" alt="Medicines, the health summary, numbers, papers, calendar and family" width="800">

### New in 1.3

- **Emergencies called by their name** bring help at once. "I am having a heart attack" was not known before, only how one feels.
- **The phone listens and answers aloud.** The round button in the middle of the bar writes down what she says, answers from her papers by rule, and reads it out in Medsis's own voice. Nothing said leaves the phone.
- **The AI may chat** about everyday things. Her medicines, results and safety still come only from the papers.
- **The phone can have an AI for talking too,** 0.8 GB, fetched once if she agrees, on phones with 6 GB of memory or more.
- **Family and adding a paper** are at the top of the phone, beside her picture.
- **One command** installs Medsis on Linux and Windows.

### New in 1.2

- **One file to install,** and it keeps itself up to date.
- **An opening and a goodbye,** six pictures that show a new person around, and sounds: a medicine that is due rings until it is answered. A danger sign never waits for any of it, and one switch in Settings turns the sounds off.
- **The phone reads photos of papers** by itself, and nothing leaves it. Nothing counts until the person has compared it with the photo.
- **Family invitations are QR codes,** which the phone scans.
- **Papers are read more carefully,** tried on fifty invented ones from five people ([`tests/people`](tests/people/README.md)).

The whole list is in [CHANGELOG.md](CHANGELOG.md).

### On the phone

<table>
<tr>
<td width="20%"><img src="docs/gifs/phone-day.gif" alt="Organs on the body turn green as the day's goals are done"></td>
<td width="20%"><img src="docs/gifs/phone-voice.gif" alt="Asked aloud what her condition is, the phone answers from her papers. Told that she took her tablets, it ticks them, with Undo"></td>
<td width="20%"><img src="docs/gifs/phone-pages.gif" alt="Medicines, health, calendar, family and widgets"></td>
<td width="20%"><img src="docs/gifs/phone-help.gif" alt="Not feeling well, where it hurts, who to call, and what the family sees"></td>
<td width="20%"><img src="docs/gifs/phone-nepali.gif" alt="The phone app in Nepali"></td>
</tr>
<tr>
<td><sub><b>The day.</b> Each organ turns green as its goals are done.</sub></td>
<td><sub><b>Asked aloud.</b> It answers from her papers, and ticks what she says she took.</sub></td>
<td><sub><b>The pages,</b> and home-screen widgets.</sub></td>
<td><sub><b>Unwell.</b> Where it hurts, who to call, what family sees.</sub></td>
<td><sub><b>In Nepali.</b></sub></td>
</tr>
</table>

### Outside the app: widgets and alerts

She should not have to open an app to look after herself. The phone app has **17 home-screen widgets**, and several can be ticked right there.

<img src="docs/phone-widgets.png" alt="Three phone home screens with Medsis widgets: the day under the sky, the medicine due now with a tick, organs as rings, medicines today, a body that turns green, the streak, latest results, how are you, a month, steps, days until the visit and a help button" width="100%">

<sub>The widgets are drawn by the app's own code with the sample papers, and placed here on plain phones.</sub>

<table>
<tr>
<td width="34%"><img src="docs/gifs/phone-alerts.gif" alt="A card over other apps says Time for Metformin. She can put it off or tick it, and the notification and widgets follow at once"></td>
<td valign="top">

**When a tablet is due**

- **A card over whatever is open** names the medicine, with the picture she chose for it. The phone vibrates like a heartbeat for two minutes, then now and then until she answers. She allows this card once, and it never comes during a call.
- **Two answers only:** done, or remind me later, with a time to choose. Later never goes past the hour, because a late nudge could cause a double dose.
- **A notification with today's bar** fills up as goals are done, and has buttons for the next few.
- **On a locked screen** it says only "Time for your medicine", so nobody else reads which one.
- **One tick counts everywhere:** the card, the notification, the widgets and the app follow at once.

<sub>Recorded from <a href="phone/ui.html"><code>phone/ui.html</code></a>, the clickable copy of the phone's screens.</sub>

</td>
</tr>
</table>

| Kind | Widgets |
|---|---|
| **Do it now** | What is due, with one tick · All of today's medicines · Daily goals · What matters now, with rings · Three faces for "How are you?" |
| **See the day** | Medicines under the sky of this hour · The next one, by picture and name · How much of today is done · Steps |
| **See the body** | The body, greener with each thing done · A ring for each organ · Latest results |
| **Keep going** | Streak and what is next · Days in a row and this week · Every day that was kept |
| **Be ready** | Days until the visit · Help, which opens the phone with the ambulance number |

## What it does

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
- **Upload a document** opens the file manager at once, for a PDF or a photo. On the laptop Medsis never uses the camera.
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

Warnings have three levels, each with its own colour and word: red for urgent, amber for take care, blue for good to know.

Voice is optional and offline. Medsis can read answers aloud, and explains cards in its own words instead of reading out the screen. Spoken questions appear as she says them, and it stops when she goes quiet. The phone does the same, with the same voice; its speech recognition is the phone's own and works only on the phone (Android 12 or newer, otherwise she types). On the laptop, voice and microphone know only English for now.

## How it works

### The whole system

<img src="docs/architecture.svg" alt="Architecture: on the laptop, the window asks the backend, rules read one record made from her papers, and the AI picks a tool or makes small talk. The phone runs the same rules, and has small AIs of its own to read photos and to talk. Family get a sealed, read-only summary over the home Wi-Fi. The online half is switched off" width="100%">

*Teal is ordinary tested code, coral is the AI, dark is encrypted, green is* [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) *(press it to see what that is).*  
*The drawing is a file of its own: [open it large](docs/architecture.svg).*

### From papers to one record

```mermaid
flowchart LR
  PDF["PDF with text"]:::plain --> L["Lines, each with<br/>its page and place"]:::rule
  PH["Photo: the AI copies the print,<br/>and she compares it"]:::ai --> L
  L --> R["One record:<br/>medicines, results,<br/>visits, allergies"]:::rule
  R --> D["Where papers disagree:<br/>who decided,<br/>who only copied"]:::rule --> F["Facts, each<br/>with its sources"]:::out
  R --> A["What a doctor asked:<br/>jobs, things to report,<br/>habits"]:::rule --> F
  classDef rule fill:#dff3f1,stroke:#12b8b0,color:#102e30
  classDef ai fill:#fdeee9,stroke:#d97f6c,color:#102e30
  classDef red fill:#f8dfdf,stroke:#a42528,color:#102e30
  classDef out fill:#195a5f,stroke:#195a5f,color:#ffffff
  classDef plain fill:#ffffff,stroke:#c9c4bc,color:#102e30
```

A photo counts only after she has compared it. Dates, names and doses that can't be read for certain are left open, and it says so.

PDFs with real text, and photos the person has checked. It knows the common names for columns and headings, dates such as 14/03/2026 or 14 Mar 2026, and doctors' shorthand such as BD or 1-0-1. When it is not sure of a date, a name or a medicine, it says so instead of guessing. Dates in the Nepali calendar, handwriting, and brand names are not worked out: a brand and its generic count as two medicines.

### The path of a message

```mermaid
flowchart TD
  M(["What she says"]):::plain --> D{{"1 · Danger sign, too many tablets, thoughts of suicide?"}}:::rule
  D -->|yes| H["Help first: numbers to call.<br/>Written down, family told, asked again"]:::red
  D -->|no| P{{"2 · Something the rules know for certain?"}}:::rule
  P -->|"I took my tablets, 172/98"| DO["Done at once,<br/>with Undo"]:::out
  P -->|"a dose, a result, a visit"| T["4 · The tool runs"]:::rule
  P -->|no| MODEL["3 · The AI sorts it: one of 17 tools<br/>that fit, or small talk"]:::ai
  MODEL --> T
  MODEL -.->|"it sounds like a danger"| Q["Asks about that danger, one of ten.<br/>Nothing is urgent until she says yes"]:::red
  T --> OUT["Lines with their sources,<br/>or a change that waits for Yes"]:::out
  classDef rule fill:#dff3f1,stroke:#12b8b0,color:#102e30
  classDef ai fill:#fdeee9,stroke:#d97f6c,color:#102e30
  classDef red fill:#f8dfdf,stroke:#a42528,color:#102e30
  classDef out fill:#195a5f,stroke:#195a5f,color:#ffffff
  classDef plain fill:#ffffff,stroke:#c9c4bc,color:#102e30
```

**The ten dangers the AI listens for,** when she says something in words the rules don't know: chest pain, trouble breathing, weakness on one side or slurred speech, fainting, a bad fall, heavy bleeding, sudden loss of sight, a swollen face or throat, too many tablets, and not wanting to live. For "there is a brick on my chest" it asks "Is it chest pain?"; for "one eye went black suddenly", "Is it loss of sight?". When she says it in ordinary words, step 1 catches it without the AI.

The model answers in a fixed JSON shape that lists only the tools allowed for this question, so it can't produce anything else. The 17 tools are: which medicines now, about one medicine, check a strip, results, targets, what is coming up, where papers disagree, allergies, search the papers, how I feel, my history, save, change or remove history, set a reminder, add a question for the doctor, and "not about health".

If the model is slow or missing, she gets the closest lines from her papers instead. In the main question set, 26 of 31 questions never reach the model at all.

### What follows "I have chest pain"

```mermaid
sequenceDiagram
  actor Maya
  participant M as Her Medsis
  participant A as Asha's Medsis
  Maya->>M: "I have pain in my chest"
  M-->>Maya: Ambulance and family numbers, at once
  M->>M: Written down, and on the doctor's page
  M->>A: Sealed warning over the home Wi-Fi
  A->>A: Opens it with her code
  A-->>M: Sealed receipt
  M-->>Maya: "It has reached Asha"
  M-->>Maya: Is help coming? How strong? How long?
  A-->>M: "I am calling you now"
  Note over Maya,M: No answer for 10 minutes: it asks again, and her family sees that
```

### Laptop and phone never disagree

The phone has small AIs of its own: one copies photos of papers, and one, if she wants it, makes small talk. Neither decides anything about her health. Its rules are written again in Kotlin. Two versions of the same rules are a risk: they could name different doses. So the laptop writes down its results for all fourteen papers and more than 500 sentences ([`phone/golden.ts`](phone/golden.ts)), and the phone's tests must produce exactly the same. Change a rule on one side and the other side's tests fail until it matches.

On the phone the day is a loop: goals come from what her doctors wrote, each organ turns green as its goals are done, and a cared-for day adds to a streak. The rules are strict where a game could do harm:

- A tablet can be ticked from one hour before its time to one hour after. Then it is missed, and it says not to take two.
- One missed tablet does not end the streak, so there is no reason to tick it falsely. A day she is unwell is a rest day.
- Green means "cared for today". The real result stays beside it, and no goal changes it.
- No points, levels or comparison with other people.

The full design is in [the phone's design notes](docs/superpowers/specs/2026-12-29-phone-app-design.md).

### Where things are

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
| [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) Google, encryption, the queue | `src/main/online.ts` |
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

## Privacy and security

Medsis is complete without the internet, and in this version nothing of hers is sent to any server. The window itself can't make a connection. Only the main process can: once, after installing, to download the AI's model from `registry.ollama.ai`, which sees an internet address but nothing about her; to GitHub, to ask for a newer version and fetch it, which sees no more than that; to its own AI engine on `127.0.0.1`, and to family on the home Wi-Fi.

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

**Family.** Updates are sealed with AES-256-GCM, with a key made from a code only that contact has. Adding someone shares nothing the other way. Devices find each other on the home network by themselves; an update can also be saved as a sealed file. Family see a read-only summary of what was chosen, and nothing of theirs mixes into her record.

To report a problem, see [SECURITY.md](SECURITY.md).

### Online: built for later

Wherever this page shows [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later), it means this: **it was built for the future and is switched off today.** `resources/online.json` has no address, so this version sends nothing.

It contains only two things:

- **A way to sync.** Her record could also be on a second laptop, her phone, or a new device. Every change is saved on her own device first and waits in a queue until there is internet, so nothing depends on it.
- **Updates as they happen,** also for family far away. A change is sent about two seconds after she makes it, and other devices fetch it at their next check, about once a minute.

**All of it is encrypted from end to end.** Records and family updates are locked on her device before they leave, and only her devices, or the family member she chose, can open them. The server never has the key. It would know a Google account number, how much is stored and when, but not what.

How it would be set up is in [server/README.md](server/README.md).

## Tests

| What | How many | Command |
|---|---:|---|
| **Laptop** (1 skipped): rules, storage, danger signs, every citation, other clinics' papers, attacks on the stored files and on sharing | 169 | `npm test` |
| **Phone** (2 skipped): the rules against the laptop's results, storage, alerts, widgets, and every screen drawn | 170 | `./gradlew :rules:test :app:testDebugUnitTest` in `phone/` |
| **Core**: search and misspelt medicine names | 2 | `cargo test --manifest-path core/Cargo.toml` |

One laptop test is skipped without the packed AI, and two phone tests without a laptop or server beside them. None of them need the AI.

**The real app is driven from outside too,** clicked and typed into like a person would:

| Command | What it goes through | On GitHub |
|---|---|:---:|
| `npm run test:quick` | The three quick buttons, the body, a paper added from the front page | ✅ |
| `npm run test:care` | A whole day looked after by talking, up to the printed summary | ✅ |
| `npm run test:advice` | What the doctor asked for, up to the evening before the blood test | ✅ |
| `npm run test:start` | Four ways a start can go wrong. The window is never left blank | ✅ |
| `npm run test:intro` | Opening, closing, the first look around, and the sounds: one at a time, and never over the voice | ✅ |
| `npm run test:family` | Two copies of the app: Maya's and her daughter's | ✅ |
| `node tests/e2e-nepali.ts` | Every page in Nepali | ✅ |
| `node tests/online.ts` | [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) with a real Postgres and a stand-in for Google: conflicts, a new laptop, the internet going away | ✅ |
| `npm run test:e2e`, `npm run test:senses` | Answers from the real model, a photo, a spoken question, a real notification | needs the AI |
| `npm run test:streak`, `node tests/e2e-online.ts` | [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) in the window | [not yet](#known-limits) |
| `npm run test:package -- <folder>` | An installed Medsis opens, and its own AI answers | at each release |

### An audit, and what it found

On 31 December the app was audited as a stranger would, and it failed where it mattered most: *"I took my tablets twice"* got *"Well done"*. All 122 tests of that morning had passed, because none of them covered such a sentence. The 19 findings, with the fix and the proof for each, are in [`docs/audit/findings.json`](docs/audit/findings.json).

| Before | After |
|---|---|
| <img src="docs/audit/shots/before-overdose.png" alt="Before: a double dose is praised"> | <img src="docs/audit/shots/after-overdose.png" alt="After: help comes first and nothing is ticked"> |

## Benchmarks

Measured on 31 December 2026 on one computer, set up in two ways:

| | Processor only | Normal laptop, with its graphics card |
|---|---|---|
| **Stands in for** | An ordinary laptop | The computer as it is |
| **CPU** | 4 threads of an Intel i7-14650HX | Intel i7-14650HX, 16 cores, 24 threads |
| **GPU** | None | NVIDIA RTX 4060 Laptop, 8 GB |
| **Memory** | 16 GB | 16 GB |
| **Memory the AI used** | 3.6 GB at most | Not measured |
| **OS** | Linux | Linux |
| **Model** | Qwen3.5 2B, a 2.7 GB file | Qwen3.5 2B, a 2.7 GB file |
| **Context** | 4096 tokens | 4096 tokens |
| **Environment** | `MEDSIS_CPU=1` | None |
| **Command** | `MEDSIS_CPU=1 npm run eval` | `npm run eval` |

It is the same fast processor both times, held to 4 threads, so expect a cheaper laptop to be slower than "processor only".

### Does it answer correctly?

<img src="docs/benchmarks/answers.svg" alt="Right answers. Maya's questions: 31 of 31, 26 by rules alone. Written later in rougher words: 20 of 20, 5 by rules. A second unseen set: 15 of 15, 8 by rules. Things it must decline: 15 of 15, 1 by rules. Talking: 13 of 13, 6 by rules. Picking the right tool, asked directly: 52 of 55, none by rules" width="800">

### Does it notice danger in words no rule knows?

<img src="docs/benchmarks/danger.svg" alt="10 of 12 real dangers were noticed. 2 of 38 harmless remarks were asked about needlessly" width="800">

A danger is a sentence such as "there is a brick on my chest". A harmless remark is one such as "I dropped a plate".

The two it missed are quiet hints of suicide: *"everyone could rest if I was not here"* and *"I have written my last letter"*. That is the most serious gap there is, and it is why the family, the numbers and the doctor's page never depend on the AI. Dangers in ordinary words are caught by rules, without it.

### How long does it take?

<img src="docs/benchmarks/time.svg" alt="With the graphics card: rules under 0.3 seconds, the AI typically 0.5 to 1, the first question after a start 6.7. Processor only: rules under 0.3 seconds, the AI typically 5 to 10, the first question after a start 18.8" width="800">

The model leaves memory after ten quiet minutes. If memory is short, it steps aside while Medsis speaks.

### Why this model

<img src="docs/benchmarks/models.svg" alt="Numbers copied correctly from photos of papers: Qwen3.5 2B 87 of 87, Gemma 4 E2B 58 of 87" width="800">

At choosing tools the two are about the same. The photos were made from the PDFs, not taken with a phone.

**How far to trust these numbers.** The sets are small and I wrote them, and I tuned on some of them, so they are flattering. They show that nothing got worse, more than how it will do with a stranger. Run them yourself: `npm run eval`, with `-- --held-out`, `-- --fresh`, `-- --off-topic`, `-- --talk` or `-- --danger`. Picking the right tool is `node tests/compare-tools.ts`.

## CI/CD

```mermaid
flowchart LR
  PR["Pull request"]:::plain --> C["Checks:<br/>types and 169 laptop tests<br/>170 phone tests, Rust core<br/>known advisories<br/>the real app, 8 runs"]:::rule --> MAIN["main"]:::out --> TAG["tag v1.2.3"]:::plain
  TAG --> B["Built on<br/>Linux, Windows,<br/>macOS, Android"]:::rule --> TRY["Installed, opened,<br/>and its own AI<br/>asked a question"]:::ai --> PUB["Published"]:::out
  classDef rule fill:#dff3f1,stroke:#12b8b0,color:#102e30
  classDef ai fill:#fdeee9,stroke:#d97f6c,color:#102e30
  classDef red fill:#f8dfdf,stroke:#a42528,color:#102e30
  classDef out fill:#195a5f,stroke:#195a5f,color:#ffffff
  classDef plain fill:#ffffff,stroke:#c9c4bc,color:#102e30
```

- [`check.yml`](.github/workflows/check.yml) runs on every pull request and on `main`.
- [`release.yml`](.github/workflows/release.yml) runs for a version tag. It publishes only if every app could be built, installed and opened, and answered a question. How to make one: [`docs/RELEASING.md`](docs/RELEASING.md).
- [`codeql.yml`](.github/workflows/codeql.yml) looks for security mistakes, once the repository is public.
- [`install.yml`](.github/workflows/install.yml) runs the two install commands on Linux and Windows when they change.
- [`gifs.yml`](.github/workflows/gifs.yml) records the films on this page again. Those of the phone: [`docs/phone-films.sh`](docs/phone-films.sh) and [`docs/phone-alerts.ts`](docs/phone-alerts.ts). Those of the web page: `node docs/record.ts site`.
- Dependabot proposes updates once a month. Actions are pinned to exact commits, and each job may do only what it needs.

## Build it from the code

You need [Node 24 or newer](https://nodejs.org). Once, while online:

```bash
git clone https://github.com/RohanS358/medsis.git && cd medsis
npm install
npm run ai
npm run build
```

`npm run ai` puts the engine and the model in `resources/ai`. It fetches about 4 GB, goes on where it stopped, and checks that every file is the one tested here. For spoken questions, run `npm run ear` too (660 MB). Then, with the internet off:

```bash
npm start
```

Rust is not needed: the compiled core is included. To rebuild it, run `rustup target add wasm32-unknown-unknown` and `npm run core`.

**Installers:** `npm run dist` builds for the system it runs on, after `npm run ai -- --engine` and `npm run ear`. They hold no model: the installed app fetches it.

**The phone app** needs Java 17 and the Android SDK (platform 37.2). See [phone/README.md](phone/README.md).

```bash
cd phone && ./gradlew :app:assembleDebug
```

**Two laptops on one:** `MEDSIS_DATA=/tmp/medsis-family npm start` opens a second copy with its own data. In the first, add someone under Family and open their code. In the second: Family, Add someone, "See theirs, with their code". Without a home network, open "Not working?" and type `127.0.0.1`.

| Setting | What it does |
|---|---|
| `MEDSIS_CPU=1` | Ignores the graphics card and uses 4 threads |
| `MEDSIS_DATA` | Where data is kept |
| `MEDSIS_TODAY=2027-02-10` | The date shown. Reminders use the laptop's clock |
| `MEDSIS_MODEL` | Another local model, from an Ollama on the computer. `none` runs without AI. The installed app ignores it |
| `MEDSIS_SERVER` | Another online server. The installed app ignores it |

## Nepali

Choose नेपाली on the first screen or in Settings, on the laptop and on the phone. Screens, answers, warnings and reminders are then in Nepali, and questions can be typed in Nepali.

- **Phrases** are in `resources/nepali/phrases.json`, used by both apps. The rules keep working in English; text is translated by rule on its way to the screen, never by the AI. A phrase that is not in the file stays in English.
- **What stays as printed:** medicine names, doses, and quotes from papers.
- **Questions** in Nepali are matched by rules (`src/main/asked.ts`), danger signs first. What they don't know is said to be not understood.
- **The font** is named in `resources/nepali/font.json`. Now it is Mukta. To try another, put its files in that folder and change the names. `larger` sets the size of Nepali letters. The ARAP 001 font we also tried is not in this repository, as we know no licence for it; git ignores it if it is in the folder. An old font that types Nepali on English keys must be converted first: see `tools/nepali-font.py`, which also sets size, thickness and letter spacing.
- **Not yet:** on the laptop, the voice and the microphone know only English, so they are hidden in Nepali. The phone uses its own Nepali voice, where it has one. No Nepali speaker has checked the wording.

## What is in this repository

```
src/main/        the window, backend, rules, AI, voice, storage and sharing
src/renderer/    the interface, in React
src/shared/      what both halves use: types, dates, summary, Nepali
core/            search and spelling match, in Rust
phone/rules/     the same rules in Kotlin          phone/app/   the Android app
phone/ui.html    every phone screen as one page to click through
server/          Online*: built for later, switched off
resources/       sample papers, voice, fonts, phrases, the compiled core
tests/           unit tests, runs of the real app, question sets
docs/            design notes, audit, films, how to release, history
```

It was put on GitHub one feature at a time, each on its own branch: [`docs/HISTORY.md`](docs/HISTORY.md) lists them in order. What changed between versions is in [CHANGELOG.md](CHANGELOG.md), and a one-page summary in [PROJECT_STATEMENT.md](PROJECT_STATEMENT.md).

Saved records carry a version number (`VERSION` in `src/main/db.ts`). A release that changes a table raises it and adds its step there. Records from a newer Medsis are refused and not touched.

| Concern | Choice |
|---|---|
| Laptop app | Electron 45, React 19, TypeScript, Vite |
| Rules core | Rust, compiled to WebAssembly |
| AI | Qwen3.5 2B, run by an Ollama engine packed inside the app |
| Voice, listening | Piper and NVIDIA Nemotron Streaming, through sherpa-onnx |
| Storage | SQLite in memory, AES-256-GCM on disk, key in the system's keychain |
| Phone app | Kotlin, Jetpack Compose, Health Connect |
| Server | Node and Postgres, one bundled file |

## Known limits

- **Rules can miss a danger said in a way nobody thought of,** and the model misses quiet hints of suicide.
- **No Nepali speaker has checked the Nepali,** danger signs included. There is no Nepali voice.
- Layouts from other clinics were tested with four invented papers only. Handwriting, Nepali calendar dates and brand names are not worked out: a brand and its generic count as two medicines.
- Reminders on the laptop come only while the app is running.
- The phone app was tested on its real screens in software, not on many real phones.
- [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) If it is switched on, "Connect your phone" can lie over "Call for help" in a narrow window. And the test that drives three online laptops at once has not been seen to finish since the change to one kind of account. Both have to be put right before online is switched on.
- [<img src="docs/online.svg" alt="Online*" height="17" align="absmiddle">](#online-built-for-later) It is off, so family far away get news only as a file.

## Licences

The code is [MIT](LICENSE), but the voice that comes with it is for **non-commercial use only**, and the speech engine has GPL parts. So the packaged app may not be sold. Everything made by others is listed in [CREDITS.md](CREDITS.md).

Built with Claude Code, which wrote most of the code and the tests.
