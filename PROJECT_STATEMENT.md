# Medsis: project statement

**The idea.** In November Maya's doctor wrote that she "sometimes gets confused about which tablets to take, as she still has old strips at home." Her papers add to it: July's hospital paper lists metformin 500 mg, "as told by the patient, not checked against records", but the clinic had raised it to 1000 mg in May. So Medsis answers one question first: *which paper do I trust?* It works out what stands now and shows the line that says so. Reminders, visit questions and family updates come from that same record.

**Key decisions**

- **The model sorts; rules answer.** A small local model wrote wrong medical sentences, so about her medicines, results and safety nothing it writes is shown. Those lines come from her papers or from her, with their source. It may make small talk, and rules read that first.
- **A prescriber's decision outranks a list copied from memory.** That settles the metformin question.
- **Danger needs no AI.** Chest pain, too many tablets, very low sugar or thoughts of suicide bring up help at once. If a sentence can be read two ways, Medsis asks.
- **One sentence is enough.** "I have chest pain" shows who to call, writes it down for the doctor, tells the family she chose, and asks again after ten minutes. All of it can be undone.
- **It never claims that help knows.** "It has reached Asha" appears only after Asha's app has opened the message and sent back a sealed receipt.
- **It comes to her,** one short note at a time. After an hour it stops saying "take your tablet": a late nudge could cause a double dose.
- **Private by design.** Everything stays on her devices, encrypted. Family updates go over the home Wi-Fi, or as a file.
- **Qwen3.5 2B runs the app.** It and Gemma 4 E2B chose tools equally well, but Qwen copied all 87 numbers from photos of papers, and Gemma 58.

**What did not work**

- Letting the model write answers. It said she could eat before a fasting test, and that her cholesterol had "gone up" when it fell.
- Trusting my own tests. An audit found that "I took my tablets twice" was answered with "Well done". Such sentences, and harmless ones that sound alike, now have their own test.
- The laptop's built-in voice: too robotic. Its replacement is for non-commercial use only.

**Testing.** 169 laptop tests and 170 phone tests need no AI, and the real app is driven end to end. All 66 health questions got a fitting answer, and all 15 unrelated ones were declined. Of 12 dangers in words no rule knows, the model caught 10, and asked needlessly about 2 of 38 harmless ones (`npm run eval -- --danger`). I tuned on these sets, so scores are flattering.

**Known limitations**

- Rules can miss a danger said in a way I did not think of.
- Layouts from other clinics were tested on four invented papers only. If it is not sure, it says so.
- Photos were made from the PDFs, not taken by phone. Handwriting is untested.
- No Nepali speaker has checked the Nepali, danger signs included. The laptop has no Nepali voice.
- Reminders come only while the app is running. The Windows and macOS installers were tried only on GitHub's computers, not on a person's laptop.
- The online part is switched off, so family far away get news only as a file.

**System used.** Intel i7-14650HX, 16 GB, Linux. Meant for 8 GB laptops without a graphics card. Electron, React, TypeScript, SQLite, Rust; the phone app is Kotlin.

**AI tools.** Built with Claude Code, which wrote most of the code, the tests and the draft of this page.
