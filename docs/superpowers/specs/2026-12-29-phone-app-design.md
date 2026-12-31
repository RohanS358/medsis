# Medsis for the phone: design

Status: approved by the user on 2026-12-29 with three changes, now included: the same sections and features as the laptop with the game in place of the AI, rules on the phone, and data shared only through the server and database.

## What it is for

A separate Android app, without the AI, that gets someone to look after their body today, and again tomorrow. Goals come from their papers and doctors. Each organ on the body picture turns greener as its goals are done. A cared-for day adds to a streak.

**It works if** Maya opens it daily, knows at a glance what is left, and can finish her day without reading much.

**It has failed if** the game ever makes her take a tablet late or twice, walk when unwell, tick something untrue to save a streak, or think a green organ means a healed one.

## Decided by the user

- A separate phone app, fully native, without the AI.
- The same sections and features as the laptop app. The game window takes the place of the AI chat.
- The rules run on the phone.
- Laptop and phone share data only through the server and its database.
- Later the same evening: the body opens with the medical picture from the Summary; steps count by themselves and walking is never asked about; amounts and goals come from what the papers recommend; a tablet may be ticked from 1 hour before to 1 hour after its time, then it is missed unless ticked in the app; notifications offer only "done" and "remind me later", with a time to choose; permissions are asked once at the first start and live in Settings; alerts over other apps, a live progress bar, widgets; a watch is optional; a logo and an avatar on top, a floating pill below; own time and day pickers on phone and desktop; pictures before words, in an adult, clinical style.
- Steps and cardio, widgets, reminder notifications, and daily goals from reports and doctors' advice.
- The body picture from the Summary, with goals per organ and goals that organs share.
- A daily streak. Not doing things brings a warning that fits how serious the condition and tests are.

## Approaches

| | Trade-off |
|---|---|
| Capacitor, reusing the laptop's screens and rules | Least rewriting, but not native. Was recommended; not chosen |
| **Kotlin and Jetpack Compose (chosen)** | Best widgets, animation and step counting. Screens and rules are written again |
| React Native | Easier to bring to iPhone, but widgets are separate work anyway |

**The risk of writing the rules twice** is that the two apps could disagree about a medicine. So the laptop's rules write down their results for the ten sample papers and the four in `tests/papers`, and the phone's tests must give exactly the same results. A rule changed on one side then fails the test until the other side matches.

## The daily loop

1. **Morning.** The body starts pale. One notification says how many small things there are today.
2. **Through the day.** She ticks a tablet, walks, or taps a food goal. Every organ that goal helps turns greener, with a short animation and a light vibration.
3. **Evening.** One notification if something is still open.
4. **Midnight.** The day closes, the streak is settled, and the body starts pale again.

### Maya's goals, worked out from her papers

| Goal | Helps | Where it comes from |
|---|---|---|
| Losartan 50 mg, morning | Heart | Her doctor |
| Metformin 1000 mg, with two meals | Blood sugar | Her doctor |
| Atorvastatin 20 mg, night | Blood vessels | Her doctor |
| Walk | Heart, blood sugar, blood vessels | Her doctor: "Walk daily, building up slowly." |
| Easy on sugar | Blood sugar | Her doctor |
| Easy on salt | Heart, kidneys | Her doctor |
| Look at both feet | Feet | Leaflet |
| Eat vegetables | Blood sugar, blood vessels | Leaflet |

- **Eyes** have no goal of their own. They follow the heart and blood sugar, because her eye paper says controlling those protects them.
- **Lungs** have no goal: the infection is over. They stay calm and never count against her.
- Which goal helps which organ is general knowledge, not from her papers. The app says so.
- Pressing an organ shows its goals, its latest real result, and the paper line behind each goal.

### What the colour means

Green is the share of today's goals done for that organ. It is labelled "cared for today". The real result stays beside it with its own mark, such as "LDL 109 ↑ higher", and no goal changes it. Colour is never the only sign: each organ also shows "2 of 3".

### Streak

A day counts when its last tablet is taken or missed and **at least two thirds of the goals are done**. For Maya that is 6 of 8, counting metformin's two doses as one goal that needs both.

- One missed tablet leaves that goal undone but does not end the streak by itself, so there is no reason to tick it falsely.
- A day she says she is unwell is a rest day: the streak is held, neither longer nor broken.
- One missed day in seven is forgiven automatically.
- No points, levels, leaderboards or comparison with other people.

## Safety rules

1. **Tablets.** Only doses in the plan. One tick per dose. It can be ticked from 60 minutes before its time to 60 minutes after. Then it is marked missed by itself, and only the app can still tick it. "Remind me later" never goes past that hour. A missed dose can't be made up, and the app says not to take two.
2. **Only one device reminds her.** Once a phone is linked, it gives the tablet reminders and the laptop stops its own. Otherwise she could be told twice and take two. Until the laptop has that change, a tick on one reaches the other only when both are online, so linking a phone says plainly that both will remind her.
3. **Feeling unwell.** "Not feeling well?" is always on the main screen. It pauses walking for the day.
4. **Danger signs**, such as chest pain, show the numbers at once and open the phone's dialler with one tap. They end any walk being timed.
5. **The app never invents a target.** It does not name a goal for blood pressure, sugar or weight.

## Warnings

| What happened | Level | What she sees |
|---|---|---|
| Food or walking goal missed | None | The organ stays paler |
| Walking missed 3 days running | Blue, good to know | "A short walk today?" |
| One dose missed | Blue | "Take the next one at its usual time. Don't take two." |
| The same tablet missed 2 days running | Amber, take care | Asks her to phone the clinic or pharmacist |
| Danger sign | Red, urgent | Numbers to call |

An organ whose latest result is outside its range comes first: its goals are listed first, and its warnings are shown before others. Missing goals never turns anything red.

## Steps and cardio

- Steps come from the phone's own counter, so no account or watch is needed.
- The amount comes from the papers: the doctor's number of steps or minutes first, then a leaflet's. For Maya that is 30 minutes, about 3,000 steps. "Building up slowly" starts from her usual day plus 5% a week and never passes the paper's number. Only if no paper names an amount does Medsis start at 3,000, which is my choice, not medical advice.
- Anything else a doctor asks for every day becomes a goal, in the doctor's own words if no known kind fits.
- "Start a walk" times a walk or other cardio, with a large Stop button. 10 minutes completes the walking goal, as the leaflet says short walks count.
- If she refuses the activity permission, she can tick walking by hand.

## Sections

The same places as the laptop, with the bottom bar it already uses in narrow windows.

| Place | On the phone |
|---|---|
| **Today** | The game window, in place of the talk box and chat: the body, the streak, the next goal. The laptop's one-line notes stay, one at a time. "Not feeling well?", "Upload a document" and "Call for help" stay |
| **Meds** | My tablets, old strips, reminders |
| **Health** | Summary, Numbers, Papers, About me |
| **Calendar** | Visits, checks, and each day's result in the game |
| **Family** | Who helps, what each one sees, messages and replies, and the family member's own view |
| **Settings** | Views, reminders, account, recovery code, Google link, lost device, deleting everything |

```
 Today                         An organ
 Day 12                        Blood vessels  2 of 3
       ( body )                LDL 109 ↑ higher
 [ Next: Night tablet  Tick ]  ✓ Vegetables
 Steps 2,900 of 4,000          ✓ Night tablet
 [Not well?] [Upload] [Help]   ○ Walk        "why?"
 Today  Meds  Health  Calendar  Family
```

**What goes with the AI:** free questions and talks, spoken questions, reading photos of papers, and sorting typed sentences. Their jobs are done by taps: the "Not feeling well?" pictures and body map, forms, and PDF upload. Old talks stay safe on the laptop and online, but the phone does not show them.

**Reading aloud stays**, with the same Piper voice and setting she chose.

The look is Medsis's own: Deep Teal, Care Teal, Coral and Warm White, Rethink Sans, the same organ drawings, light and dark. Few words, large targets, and support for large text, TalkBack and reduced motion.

## Widgets and notifications

- **Small widget:** the streak and the next thing to do.
- **Large widget:** the body, today's progress, and one button to tick the next goal.
- Notifications: morning, each tablet with one gentle repeat after 30 minutes, evening, the day before a visit, and amber warnings. A tablet can be ticked from its notification.
- They never name a medicine, since others may see the screen. They come back after a restart.

## Sharing data with the laptop

Through the existing server and Postgres database only, using the existing Google link. No home Wi-Fi, QR code or file between the two.

- The phone signs in with Google and asks for the recovery code once, exactly like a second laptop.
- Everything is locked on the phone before it leaves. The server still can't read it.
- The phone's own copy comes first. Changes wait in a queue until there is internet, so it works fully offline.
- Without Google, the phone works alone: she adds PDFs on the phone, or tries it with Maya's papers.

What the game records uses the laptop's existing format, so old copies of the laptop app understand it or ignore it safely:

| What | Kept as |
|---|---|
| Tablet ticked | `taken` (day, time of day) |
| "No, I didn't take it" | `care`, `late:<day>:<slot>` = `no` |
| Food, foot and walking goals | `care`, `habit:<goal>:<day>` = `yes` or `no` |
| Steps, minutes of cardio | `care`, `steps:<day>`, `cardio:<day>` |
| Not feeling well | `care`, `feel:<day>` = `bad` |
| How a day ended | `care`, `day:<day>` = `kept`, `rest`, `forgiven` or `missed` |

On the phone, everything is locked with a key in the Android Keystore and left out of cloud backups.

**Two things this depends on**

- `resources/online.json` points to `127.0.0.1:8787`, which is this computer. A phone needs the server at a public HTTPS address, as `server/README.md` describes for cPanel. For testing, a USB cable can stand in for it.
- The server accepts Google sign-in only in the way a desktop app does it. Whether Google allows that from a phone is unknown, so it is tried first. If not, the server needs a small addition.

## How it is built

- In `phone/`, with its own build. Android 9 and newer. The laptop app is not touched.
- `phone/rules`: plain Kotlin with no Android code: papers, medicines, advice, reminders, cards, summary and the game. Tested against the laptop's own results.
- `phone/app`: Kotlin, Jetpack Compose, Glance for widgets, AlarmManager for reminders, SQLite held as one locked file, PDFBox to read PDFs.

### Order

1. **The daily loop.** Rules, papers, body, goals, streak, steps, warnings.
2. **Reminders and widgets.**
3. **The other sections.** Meds, Health, Calendar, Family, Settings.
4. **Sharing through the server.** Google, recovery code, sync, family.
5. **Reading aloud**, and one small laptop change so only one device gives tablet reminders. The laptop change waits until after the 3 January submission unless the user wants it sooner.

### Tests

The comparison with the laptop's results, and unit tests for every game rule, above all: no late or double tablet, midnight, a changed clock, a restart, and the two-thirds rule. Then a run on a real phone. Virtualization is switched off on this computer, so an Android emulator would be very slow here.

## Not in the first version

iPhone, the AI and what depends on it, watches and heart rate, and sharing the streak with family.

## Left to the builder

Animation details, exact wording, icons, and library versions.
