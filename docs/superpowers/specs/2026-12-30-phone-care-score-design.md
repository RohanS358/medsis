# Phone: a fairer care score, sleep, screen time and one suggestion

Approved 30 December 2026. Builds on `2026-12-29-phone-app-design.md`. Rules in `phone/rules/.../Care.kt`, reading in `Screen.kt` and `Watch.kt`, screens in `ui/Days.kt`.

**Why:** the green of an organ counted a leaflet tip like a tablet, a walk one step short like no walk, and sleep from a watch was stored but never used. Suggestions should come from her own days and her own reports.

## Approaches

1. **Weighted care for each organ, and one suggestion with its reasons.** Chosen.
2. One health score from 0 to 100. Simple, but it reads like a medical verdict, and a high number could hide a bad result.
3. Suggestions written by an AI. The phone has none, and the small models wrote unsafe advice in earlier tests.

## The care of an organ

- A tablet counts 3, a doctor's advice 2, a leaflet 1. Half as much again if the goal helps an organ whose last result is out of range. Medsis's own choice.
- Part of a goal counts as that part: one of two doses, half the steps.
- Sleep counts 1 for the heart, blood sugar and brain, as a share of 7 hours, if an organ has goals. Only when a watch measured it or she confirmed it.
- What is not known is left out. Nothing here turns an organ red or changes a result.
- **The streak does not use the weights.** Otherwise a missed tablet would cost more, which is a reason to tick it falsely. Sleep or phone time never cost the streak. If her doctor asked for sleep, that goal ticks itself after 7 hours.

## What is read

| What | From | Notes |
|---|---|---|
| Sleep | Her own word, then a watch, then an estimate | The estimate is the longest quiet stretch of the screen between 18:00 and noon, 3 to 12 hours, less 15 minutes. Use of up to 5 minutes doesn't end the night |
| Phone time | Android's "Usage access", optional | Only when the screen was on. No app names |
| Late use | The same | 23:00 to 04:00 |
| Pulse | A watch | The lowest of the day |
| Steps, home blood pressure, sugar, weight | As before | |

Sleep, phone time and pulse are kept for 60 days in the part of the store that is never sent, also when the phone is linked.

## The suggestion

One on Today, only when no note or warning is showing and she is not unwell. "OK" puts it away for the day. "Why?" shows the reasons and "Show me" opens the line of the report. An organ's sheet shows the one that fits it.

The last 7 whole days (at least 4 known) are compared with the 3 weeks before (at least 7 known). Results out of range raise the order. What belongs to the clinic comes first and stays; the others take turns.

| When | It says |
|---|---|
| 3 or more home readings in 2 weeks average 135/85 or more | Show them to your clinic |
| Home sugar 20% above her weeks before | Show them to your clinic |
| 2 kg more in a week, and her doctor asked her to weigh herself or limit fluids | Tell your clinic today |
| Pulse 10 above her usual | Tell your clinic |
| Less than 6 h 45 min of sleep | Earlier to bed, or the phone away if it was on for 30 minutes after 11 |
| Phone time 25% and 30 minutes above her usual | Stand up and walk a little; a break only, if nobody asked her to walk |
| Steps below 80% of the goal | Walk 10 minutes after dinner |
| A food goal ticked on 2 of 7 days or fewer, for an organ out of range | That goal |

There is no agreed limit of screen hours for adults, so it is only held beside her own days. 7 hours of sleep is the advice of the American Academy of Sleep Medicine and the Sleep Research Society (2015). 135/85 is the usual limit for readings at home in the European and American guidelines.

**Never:** a suggestion that touches a tablet, names an illness, or asks her to walk while something is wrong.
