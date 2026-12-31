# Medsis: project statement

**The idea.** In November Maya's doctor wrote that she "sometimes gets confused about which tablets to take, as she still has old strips at home." Her papers make this worse: July's hospital paper lists metformin 500 mg, "as told by the patient, not checked against records", although the clinic had raised it to 1000 mg in May. Medsis answers one question first: *which paper do I trust?* It works out what stands now, shows the line that says so, and helps her sort her drawer of old strips. Her history, visit questions and reminders come from that same record, and so do the updates her family receives.

**Key decisions**

- **One sentence is enough.** "I have pain in my chest" brings up the numbers to call, writes it down, puts it on the doctor's page with when, how strong and how often, offers it to her family, and asks again after ten minutes. Tablets taken, readings and messages to family work the same way.
- **It never says help knows when it doesn't.** "It has reached Asha" appears only once her laptop has it. Asha answers with one tap.
- **It comes to her.** One short note at a time, answered with a tap. Rules choose the note, never the AI. After an hour it stops saying "take your tablet" and only asks whether she did, because a late nudge could cause a double dose.
- **The model picks a tool; rules do the rest.** Tested code looks up, stores, changes and reminds. The model's choice is limited to a fixed list, and rules decide which tools are on it.
- **A prescriber's decision outranks a list copied from memory.**
- **Danger signs skip the AI.** Words the rules don't know are also checked by the AI, which can only make Medsis ask; she decides.
- **What she feels, ticks or measures is saved at once, with a way back.** Anything else that is stored, changed or sent waits for her "Yes". A photographed paper counts only after she compares the text with the photo.
- **It says when it doesn't know**, and offers to add the question to her list for the doctor. Grey labels mean a paper; coral labels mean she said it.
- **Family can help without being there.** Maya chooses what each person sees, and views it exactly as they will. Encrypted updates go over the home network, or as a file she sends herself. Online sign-in and sending abroad would need an outside service, so they are switched off in this version.
- **Private by construction.** Sign-in works on the laptop, the window cannot reach the internet, and cloud models are refused. No server is set up, so her record goes to none.
- **Two local models compared.** Both picked the right tool 47 times out of 52. Reading photos of three of her papers, Qwen3.5 2B got all 87 numbers right. Gemma 4 E2B got 58, and read "Losartan: Started" as "Stopped". Qwen runs the app. Speech is written down by a separate model, NVIDIA's Nemotron Speech Streaming.
- **Stack.** Electron, React, TypeScript, SQLite, and Rust compiled to WebAssembly. The font is open and the logo its own.

**What did not work**

- Letting the model write answers. It told Maya she could eat before a fasting test, and that her cholesterol had "gone up" when it fell. Checking its sentences for wrong numbers missed both.
- Asking only "which line fits best?" It answered "how do I cut onions?" with advice about cutting down sugar.
- The laptop's built-in voice for reading aloud, which was too robotic to listen to. A Piper neural voice replaced it, licensed for non-commercial use only.
- Trusting the model's output format. One photo came back as a web page. The app now fixes how each reply must begin.

**Testing.** 81 automated tests, end-to-end runs of the real app, and 66 health questions, all with a fitting answer in the last run. I fixed problems these questions revealed, so the score is flattering. It declined 14 of 15 unrelated questions. Of 12 emergencies described in words not used for tuning, it caught 11, and it asked needlessly about 2 of 18 harmless remarks. Rules answer most common questions at once. When the AI is needed, each step takes about 5 to 7 seconds with 4 processor threads and no graphics card, and one answer can need two or three steps; a photo takes just under two minutes. Memory peaked at 5.0 GB, or 6.0 GB when she speaks a question. Once, while the laptop was also building an installer, an answer took over two minutes; the app now stops waiting after 90 seconds and shows the closest match.

**Known limitations**

- Beyond the ten samples, the rules were tested on four invented papers in other clinics' layouts. A layout they don't know may still be missed; the app then says it found nothing it is sure of.
- The photos tested were made from the PDFs, not taken with a phone. Handwriting is untested. Speech was tested with a computer voice, not a person with a Nepali accent.
- Nepali covers screens, answers, reminders and typed questions, by fixed phrases and rules, because a model this small was not safe enough to translate medical text. No Nepali speaker has checked it yet, danger signs included. Quotes from papers stay in English, and there is no Nepali voice.
- Reminders come only while the app is running.
- Files on disk are encrypted, but someone using the computer while its owner is signed in could still get at them. A daughter abroad gets news only when Maya sends a file. The Windows installer was built but not run; the macOS one has not been built.

**System used.** Intel i7-14650HX, 16 GB, Linux, limited as above to stand in for an 8 GB laptop.

**AI tools.** Built with Claude Code, which wrote most of the code, tests and this draft.
