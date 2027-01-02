# Changes

The newest first. Versions follow [semantic versioning](https://semver.org).

## 1.3.1

- The laptop can be switched between English and Nepali at the top of the window, beside its own buttons.
- While the chat thinks, its words keep changing. The moving bars are gone there and while it reads aloud; they still follow the microphone.

## 1.3.0

- **One command installs Medsis** on Linux (bash) and Windows (PowerShell). Both are in the README and on the web page.
- The AI no longer crashes on Intel's server and workstation processors with AMX. Ordinary laptops were not affected.
- On the laptop, the clock for a tablet time no longer closes after the hour when the new time is later than the next tablet's.
- **Emergencies called by their name bring help at once, on the laptop and the phone.** "I am having a heart attack" was not known to the rules for danger, which only knew how one feels. The same for a stroke, choking, a seizure, poison, a snake bite and others, in English and partly in Nepali.
- The laptop's AI may talk. It sorts each message, and the kind decides who answers: small talk, everyday questions and general health in its own words, everything about her medicines, results and safety still only from the papers, by rules. What it writes is checked before it is shown, and without the AI the old sentences stand.
- The phone answers questions asked aloud. The round button in the middle of the bar listens, shows the words while they are said, and answers in writing and aloud. The answers come from the papers by rule: danger comes first, and what the papers do not say can go on the list for the doctor.
- The phone can have an AI for talking too (Qwen3.5 0.8B, 0.8 GB, fetched once when the person agrees in Settings, for phones with 6 GB of memory or more). It sorts what the rules do not know, chats about everyday things in two to four seconds, and hands everything about the record back to the rules. Without it the fixed sentences stand.
- It also talks, as on the laptop: it answers a greeting, asks how she is and listens again, ticks the tablets she says she took, keeps the numbers she measured, sets reminders, and sends a message to family. What changes her record can be undone, and messages and reminders ask first.
- Only the phone's own speech recognition and voices are used, so nothing said leaves the phone. Where it has none, the question can be typed.
- The laptop's chat shows bars while the AI is at work: they follow the microphone while it listens and its own voice while it reads aloud, and a wave runs through them while it thinks.
- The phone has Medsis's own voice, the same as on the laptop (Piper), instead of the flat one built into Android. It is made on the phone, and numbers and dates are said as on the laptop. Nepali still uses the phone's own voice, where there is one.
- Every press on the phone is felt as a short vibration. Ticks and switches asked for one before, but many phones, such as the Galaxy A24, do not know those effects and stayed still.
- On the phone, Family has moved from the bar to the top, beside the person's picture, with a button to add a paper next to it.

## 1.2.2

- **A result marked "5.6 H", without brackets, was called "inside the laboratory's usual range" on the page of its paper.** So was one whose paper gives no range. Now that is only said when the paper gives a range and the number lies in it. The charts, the summary and the warnings were right all along.
- A letter, a message or a card without headings was shown as empty. Its own lines stand there now, in their order.
- Each medicine can have a picture on the laptop too, with the shapes and colours of the phone. It shows under Meds, in today's tablets, and in what the family sees.

## 1.2.1

- A new, shorter sound for presses, on the laptop and the phone.
- Medsis has a web page that shows what it does, with the phone app to try and all the downloads.

## 1.2.0

- Medsis keeps itself up to date. A newer version is fetched quietly, and put in with one press, or on the laptop when it is closed. On a Mac the button opens the download page.
- One file to download for each system. The laptop app fetches its AI by itself the first time it opens, goes on after a lost connection, and everything else works meanwhile.
- Medsis opens and closes with a short animation of its logo. Any press or key ends it, and a danger sign or a ringing reminder never waits for it.
- A new person is shown around in six pictures. It can be seen again in Settings.
- Sounds: a medicine that is due rings until it is answered, for two minutes at most. Pop-ups, notices, presses and a finished day have their own. Never over the voice or the microphone, and one switch in Settings turns them off.
- All of this on the phone too. There the goodbye comes with Back, the medicine rings together with the heartbeat, and a silent phone stays silent.
- The phone's widgets have one margin, grow with the size they are given, and spread evenly over it. Longer words shrink before they are cut.
- The phone app has a warm background in the light theme, with white tiles on it.
- The phone reads photos of papers, and scans, with a small AI of its own. Nothing leaves the phone, and nothing counts until the person has compared it with the photo.
- An invitation to family is also a QR code, on the laptop and the phone. The phone scans it itself, and any other scanner there offers to open Medsis, which asks before it connects.
- Papers are read more carefully, on the laptop and the phone:
  - An allergy such as "Penicillin (hives and throat swelling)" was lost, and "MD" after a doctor's name was taken for one.
  - "Stop it if you vomit" no longer counts as stopped, and what was given once in hospital is no tablet to take at home.
  - "74 U/L (H)" was shown as low, for the L in U/L.
  - Tables with tight rows, results without headings, and doses such as 250 mg/5 ml are read whole.
  - 02/07/2026 is read as February when the other papers write the month first. A slip with only a name on it belongs to the person whose name the others carry.
  - "All TB medicines were stopped" stops them, and a tablet "until end of July" is over in August.
  - Visits to two doctors are both kept.
- The phone took ordinary print for headings in PDFs made by some programs.

## 1.1.0

The first version on GitHub.

### Safety
- Too many tablets, a dose taken again, and a whole strip bring up help, and are never ticked. If the words can mean two things, Medsis asks.
- More ways of saying "I don't want to live" are understood, also in Nepali. People to talk to come first, and nothing is written down.
- A medicine that was stopped or finished, or another strength, is named as such, with the paper.
- Very low or high blood sugar, and low blood pressure, say what to do first.
- "It has reached ..." appears only after the family's app has confirmed it. An older copy never confirms, so there it stays "not yet".
- Why two papers give different doses is answered without the AI.

### Changed
- One kind of account. Nobody is asked who it is for: everyone gets the whole app, and older "I look after someone" accounts open in it with nothing lost.
- Family is one list: who sees yours, and whose you see. Theirs opens as a summary, in the look of your own, and an urgent warning of theirs is one card on Today.
- Laptops and phones find each other on the home Wi-Fi. An address is only typed when that fails.
- Updates from a laptop carry what the summary needs, in the shape and with the limits the phone uses.
- "Above range" and "down from 8.1", instead of "Higher" and "was 8.1".
- A busy day in the calendar is shown whole.
- The printed summary carries its own font, so it stays on one page on every computer.

### Security and upkeep
- Family updates are limited to 5 MB, and papers to 30 MB before they are read.
- The installed app ignores `MEDSIS_SERVER` and `MEDSIS_MODEL`.
- Saved records carry a version. Records from a newer Medsis are refused and left as they are.
- A damaged window file no longer stops the app from opening.
- The build tools have no known advisories. Every push is checked on the laptop, the core and the phone.
- Added a licence, a security contact and this list.
- The real app is clicked through on every push, and every installer is opened and asked a question before it is published.
- The Windows installer puts the AI together from two files, and checks it.

## 1.0.0

The first version: laptop and phone.
