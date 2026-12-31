# Changes

The newest first. Versions follow [semantic versioning](https://semver.org).

## Next

- One file to download for each system. The laptop app fetches its AI by itself the first time it opens, goes on after a lost connection, and everything else works meanwhile.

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
