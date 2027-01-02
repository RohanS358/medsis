# Medsis for the phone

A native Android app (Android 9 and newer). It reads the papers on the phone, turns them into daily goals on a picture of the body, and shares with the laptop through the same server. The rules need no AI. A small one reads photos of papers, on the phone itself (`npm run eye` fetches it, 20 MB, before the first build), and the person checks each before it counts. The design is in `docs/superpowers/specs/2026-12-29-phone-app-design.md`.

There is one kind of account. Everyone has the same pages for themselves, and under Family one list: who sees how I am, and whose summary I see with the code they gave me. Each direction is the choice of the one who shares. What others share is only shown there (a danger sign also as one card on Today) and is never counted as one's own. A phone that an older Medsis set up as "I look after someone" opens as a normal one, with its people and their last updates.

| Command | What it does |
|---|---|
| `./gradlew :app:assembleDebug` | Builds `app/build/outputs/apk/debug/app-debug.apk` |
| `./gradlew :rules:test :app:testDebugUnitTest` | The rules against the laptop's own results, the storage, the alerts, and the real screens, drawn to `build/shots` |
| `node phone/golden.ts` | From the project folder, after a rule changed on the laptop: writes down its results again. The phone's tests then fail until its rules match |
| `node phone/sharing.ts <full path of gradlew> -p phone` | From the project folder, with Docker: laptop, phone and family through the real server |
| `node phone/family.ts <full path of gradlew> -p phone :app:testDebugUnitTest` | From the project folder: the same tests, and the phone and a laptop also find each other's real family sharing and confirm to each other |
| `adb shell am broadcast -n app.medsis.phone/.Try --es slot night` | Test builds only: shows a tablet alert now |
| `adb shell am broadcast -n app.medsis.phone/.Try --es eye photo.jpg` | Test builds only: reads that picture from the app's cache folder, into the log |

Needs Java 17 and the Android SDK (platform 37.2), with its folder in `local.properties` as `sdk.dir=`. The server's address comes from `resources/online.json`. While that is `127.0.0.1:8787`, a phone on a cable reaches it with `adb reverse tcp:8787 tcp:8787`.

- `ui.html`: every screen as one clickable page with sample data, front end only. For trying out changes: open it in a browser, point at something, note what should change. Edited by hand; its functions have the names of the Kotlin ones.
- `rules/`: plain Kotlin. `Harm.kt` has the laptop's patterns for too many tablets and thoughts of suicide. `Game.kt` has goals, green, streak and the one-hour rule; `Asked.kt` reads amounts and further goals from what a paper recommends. `Care.kt` weighs how well an organ is looked after, estimates the night and picks the suggestion.
- `Qr.kt`, `ui/Scan.kt`: invitations as QR codes (`medsis://join/<code>`), and the scanner. The camera is on only while that page is open.
- `rules/Eye.kt`, `app/Eye.kt`, `ui/Photo.kt`: a photo or scan into lines of print (PP-OCRv5, on ONNX Runtime), laid out as the laptop's AI would copy it, and the page to compare it on.
- `Piper.kt`, `rules/Spoken.kt`: the voice, with the laptop's files and settings (`npm run eye` fetches its engine too). `tests/spoken.json` holds the wording of both apps together.
- `Voice.kt`, `ui/Voice.kt`, `rules/Talk.kt`: asking aloud. Android writes down the speech, only on the phone (on-device recognition needs Android 12; otherwise the question is typed). `rules/Chat.kt` is the laptop's `companion.ts`: talking, tablets, numbers, reminders, people.
- `Chatting.kt`, `Brain.kt`, `rules/Free.kt`: the AI for talking. `Free.kt` decides what it may say and checks every sentence, like the laptop's `free.ts`: change both together. `adb shell "am broadcast -n app.medsis.phone/.Try --es ask 'tell me a joke|what should I cook'"` tries it on a phone, test builds only.
- `Talk.kt` makes the answer by rule, with the laptop's guards for danger, and never decides or guesses.
- `Sounds.kt`, `ui/Intro.kt`, `ui/Tour.kt`: the laptop's sounds, opening, goodbye and first look around. The pieces of the tour's pictures are the same in `ui.html`.
- `app/`: storage (`Store.kt`, in the laptop's own rows), screen and watch (`Screen.kt`, `Watch.kt`), sharing with family over the home Wi-Fi, the same way as the laptop (`Wifi.kt`), the optional online copy (`Online.kt`), alerts (`Alerts.kt`, `Over.kt`), widgets, and the screens in `ui/`.
