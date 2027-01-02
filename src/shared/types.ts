/** Where a piece of information came from: one of Maya's papers, or something she typed herself. */
export type Ref =
  | { kind: 'paper'; docId: string; lines: number[]; quote: string }
  | { kind: 'you'; entryId: number; quote: string }

export interface Line { page: number; x: number; y: number; w: number; h: number; text: string; cells: { x: number; w?: number; text: string }[] }
export interface Table { header: string[]; rows: { cells: string[]; lines: number[] }[] }
/** The smallest thing we cite: a sentence, a bullet or a table row. */
export interface Passage { id: string; docId: string; section: string; text: string; lines: number[] }
export interface Section { title: string; lines: number[]; passages: Passage[]; tables: Table[] }
export interface Doc {
  id: string; file: string; title: string; org: string; date: string; author: string
  /** False for general leaflets that carry no patient name. */
  personal: boolean; /** Its date could be read two ways, like 3/4/2026. */ unsure?: boolean; /** This paper, or all her others, write 03/14/2026. */ monthFirst?: boolean
  /** Read from a photo by the AI and checked by Maya. */
  photo?: boolean
  pages: { w: number; h: number }[]
  lines: Line[]; sections: Section[]
}

export interface MedEvent {
  date: string; action: 'started' | 'changed' | 'stopped' | 'confirmed' | 'course' | 'reported'
  mg: number | null; how: string; ref: Ref; by: string
}
export interface Medicine {
  name: string; status: 'current' | 'stopped' | 'finished'
  mg: number | null; how: string
  /** General meaning, not from her papers. Always labelled as such. */
  purpose: string
  since: string; events: MedEvent[]
  /** Doses she was once prescribed that have been replaced. */
  oldDoses: { mg: number; until: string; ref: Ref }[]
}
export interface Disagreement { id: string; medicine: string; title: string; a: { label: string; text: string; ref: Ref }; b: { label: string; text: string; ref: Ref }; settled: string; settledBy: Ref; ask: string; /** Where it stands on her list for the doctor. Null when she took it off; ticked there, the matter is closed. */ question?: Question | null }

export interface Point { date: string; value: number; value2?: number; where: string; ref: Ref; flag?: 'H' | 'L' }
export interface Series { key: string; label: string; unit: string; range: string; points: Point[]; doctorSays?: { text: string; date: string; ref: Ref } }

export interface Upcoming { id: string; title: string; when: string; date: string; note: string; ref: Ref }
/** Something a doctor asked of her, in the doctor's words. `more` is how it stands, `own` when only she said so. */
export interface Advice { id: string; kind: 'job' | 'report' | 'visit' | 'habit' | 'other'; text: string; by: string; date: string; icon: string; more: string; refs: Ref[]; done?: boolean; own?: boolean; /** What to report: "muscle pain or weakness". */ what?: string; strips?: boolean; /** Which daily habit it is, and what a later paper says about it. */ habit?: string; kept?: string }
export interface Watch { text: string; urgent: boolean; ref: Ref }

export type Category = 'illness' | 'allergy' | 'medicine' | 'family' | 'symptom' | 'habit' | 'reading'
export interface Entry { id: number; category: Category; data: Record<string, string>; createdAt: string; updatedAt: string; fromPaper?: Ref | null }
export interface Alert { /** A danger sign: offer the ambulance, not only family. */ emergency?: boolean; id: string; level: 'urgent' | 'check' | 'note'; title: string; body: string; /** What the voice says instead of the title and body. Notes never become a card, so they have none. */ say?: string[]; refs: Ref[]; ask?: string }
export interface Suggestion { category: Category; data: Record<string, string>; ref: Ref }

export interface Question { id: number; /** Only for the ones Medsis suggested. */ key?: string; text: string; why: string; ref: Ref | null; answer: string; done: boolean; source: 'you' | 'suggested' }

/** One sentence of an answer, always with where it came from. `quote` = copied word for word from a paper. */
export interface Statement { text: string; refs: Ref[]; quote?: boolean }
export interface ReminderSettings { tablets: boolean; visits: boolean; /** "How are you?" and one small question a day. */ checkins: boolean; /** One daily habit from her papers, in the afternoon. */ habits: boolean; times: { morning: string; meal1: string; afternoon: string; meal2: string; evening: string; night: string } }
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'
export interface DoseSlot { id: keyof ReminderSettings['times']; name: string; time: string; medicines: string[]; /** The part of the day its sign shows. */ part: DayPart; /** Those of the medicines that go with a meal. */ food: string[] }
export interface DayLog { day: string; mood: string; taken: string[] }
/** One she made herself. `date` is a day, or "daily". */
export interface OwnReminder { id: number; text: string; date: string; time: string }
export interface Reminders { settings: ReminderSettings; slots: DoseSlot[]; unclear: string[]; taken: string[]; own: OwnReminder[]; startsWithLaptop: boolean }

export type Place = 'home' | 'medicines' | 'strips' | 'reminders' | 'summary' | /** The summary, at her questions. */ 'questions' | /** My tablets, at the one two papers disagree about. */ 'clash' | 'results' | 'papers' | 'history' | 'visit' | 'family' | /** What this person shares with her. */ `person:${number}` | 'settings'
/** One thing Medsis brings up by itself. She answers with a tap. */
export interface Card {
  key: string; tone: 'teal' | 'coral' | 'amber' | 'red'; /** Set on warnings: how serious it is. */ level?: Alert['level']; emergency?: boolean; icon: string; title: string; detail: string; /** What the voice says: an explanation of its own (saying.ts), not the words on the card. */ say: string[]; refs?: Ref[]; /** The day in a few lines, shown once, the first time she opens Medsis that day. */ brief?: { icon: string; text: string }[]; faces?: boolean; tiles?: boolean
  /** `go` opens a section after the answer; `ask` says it in the conversation instead. */
  answers: { id: string; label: string; icon: string; quiet?: boolean; go?: Place; ask?: string }[]
}
/** Something she felt, once. The same trouble on another day is another episode, so a doctor can see how often. */
export interface Episode {
  id: number; entryId: number | null; what: string; urgent: boolean
  /** When she told Medsis, local time, and her own words. */
  at: string; said: string; since: string
  /** What she tapped: help, strength, length, doing, before, doctor. */
  answers: Record<string, string>
  checks: { at: string; answer: string }[]
  /** When Medsis asks next how it is; null once it is over. */
  checkAt: string | null; over: string | null
}
export interface CareQuestion { id: string; title: string; answers: { id: string; label: string; icon: string }[] }
/** Whether someone really received something. "waiting" and "off" are said plainly, so she never thinks help knows when it does not. */
export interface Told { name: string; phone: string; state: 'reached' | 'waiting' | 'off'; reply: string }
export interface CareView extends Episode { next: CareQuestion | null; told: Told[]; /** Which time this is, counting the same trouble. */ times: number }
export interface Note { id: number; contactId: number; to: string; text: string; at: string; told: Told }
/** Something done for her straight away. `undo` takes it back. */
export type Undo = { do: 'dose'; slot: DoseSlot['id']; day: string; was: boolean } | { do: 'entry'; id: number } | { do: 'tablets'; was: boolean }
export interface Done { icon: string; text: string; undo?: Undo; undone?: boolean }
export interface Action { do: 'add' | 'change' | 'remove' | 'question' | 'reminder' | 'note' | 'contact'; note?: { to: number; text: string }; contact?: { name: string; relation: string; phone: string }; reminder?: Omit<OwnReminder, 'id'>; state: 'waiting' | 'done' | 'no'; id?: number; category?: Category; entries: { category: Category; data: Record<string, string> }[]; before: string; after: string[] }
export interface Message {
  id: number; role: 'you' | 'medsis'; text: string
  /** chosen = the AI picked the lines; matched = AI unavailable, best search result; free = the AI's own words, about nothing in her record; the rest are rules. */
  kind?: 'chosen' | 'free' | 'matched' | 'unknown' | 'urgent' | 'rule' | 'action'
  lines?: Statement[]; ask?: string
  /** Something the assistant offers to store or change. Nothing happens until she says yes. */
  action?: Action
  /** A page worth opening. */
  page?: Place
  /** The episode this began: help, what was done, and the next small question. */
  care?: number
  done?: Done[]
  /** Answers she can tap instead of typing. */
  quick?: { label: string; icon: string; ask: string }[]
  /** Show the numbers to call. */
  call?: 'family' | 'ambulance' | 'talk'
}
/** One paper in plain words: lines the AI chose from it, grouped by what Maya wants to know. */
export interface Explanation { why: Statement[]; found: Statement[]; asks: Statement[]; /** A paper without headings: its own lines, as they stand. */ says: Statement[]; changed: string[] }
export interface Chat { id: number; title: string; updatedAt: string }

export interface StripResult { id: number; typed: string; verdict: 'current' | 'old-dose' | 'stopped' | 'finished' | 'unknown'; name: string; title: string; body: string; refs: Ref[]; guessed: boolean }

export interface AiStatus { state: 'ready' | 'no-model' | 'no-ollama'; model: string; vision: boolean; voice: boolean; /** The model is being fetched, once, after installing. */ coming?: { percent: number; problem?: 'waiting' | 'full' } }

/** How a day ended. '' is not over yet, or from before the phone. */
export type End = 'kept' | 'rest' | 'forgiven' | 'missed' | ''
/** Today's goals and the streak, as on the phone. `part`: how far a goal is, 0 to 1. The numbers come only from the phone or a watch. */
export interface Progress {
  streak: number; resting: boolean; done: number; goals: { id: string; title: string; icon: string; part: number }[]; week: { day: string; end: End }[]
  /** A phone shared this record within the last week. It writes a step goal every day. */ phone: boolean; steps?: number; stepGoal?: number; /** Minutes */ active?: number; sleep?: number; /** Beats a minute */ pulse?: number
}
export interface Overview {
  today: string; progress: Progress
  docs: Doc[]; medicines: Medicine[]; /** How she pictures them, by name: "oval:white". */ looks: Record<string, string>; disagreements: Disagreement[]; series: Series[]; upcoming: Upcoming[]
  history: Entry[]; alerts: Alert[]; suggestions: Suggestion[]; questions: Question[]; strips: StripResult[]; reminders: Reminders
  /** What her doctors asked of her, open jobs first. */
  advice: Advice[]
  /** The AI is still loading. Everything rules can do works meanwhile. */
  warming: boolean
  cards: Card[]; moods: { day: string; mood: string }[]; /** Every day she said how she felt or ticked a tablet. */ log: DayLog[]
  /** What to offer when she is not well, likeliest first. `note` says when she last had it. */
  feelings: { label: string; icon: string; ask: string; note: string }[]
  allergies: string[]; episodes: CareView[]; notes: Note[]; contacts: Contact[]; sharing: { on: boolean; address: string | null }
  /** Those who share theirs with her. Kept apart: nothing above, and nothing she shares, is worked out from it. */
  people: Person[]
}
/** maya = puts the ten sample papers in place; patient = starts with none. Nothing else depends on it. */
export interface Account { state: 'new' | 'locked' | 'open'; id: string; name: string; role: 'maya' | 'patient'; /** False for someone who came in with Google and never chose one. */ password: boolean; /** The computer has a keychain, so the password is asked only once. */ keeps: boolean; /** Minutes until it locks by itself; 0 is never. null: not chosen yet. */ lock: number | null }
/** The online half. `can`: a server is set up. `at`: last time everything matched, or 0. */
export interface Online { can: boolean; linked: boolean; email: string; state: 'synced' | 'waiting' | 'offline' | 'signed-out' | 'full'; at: number; family: boolean }
export interface Shares { warnings: boolean; medicines: boolean; reminders: boolean; results: boolean; visits: boolean; history: boolean }
/** Someone who looks out for Maya. The code is the only key to their updates. */
export interface Contact { id: number; name: string; relation: string; phone: string; shares: Shares; code: string; seenAt: string | null }
/** What one contact receives. Everything Maya did not share is simply absent. */
export interface Update {
  from: string; at: string; shares: Shares
  /** Names this one copy, so that the family's app can confirm it. Only over the home Wi-Fi, and missing from an older Medsis. */ version?: string
  /** `quiet`: Medsis asked how it is and got no answer. `mistake`: she took it back after it had arrived. */
  episodes: { id: number; what: string; urgent: boolean; said: string; at: string; over: string | null; quiet: boolean; mistake: boolean; story: string; reply: string }[]
  notes: { id: number; text: string; at: string; reply: string }[]
  alerts: Pick<Alert, 'level' | 'title' | 'body'>[]; disagreements: { title: string; settled: string }[]
  medicines: Pick<Medicine, 'name' | 'status' | 'mg' | 'how' | 'purpose' | 'since'>[]; allergies: string[]
  doses: { name: string; time: string; /** A picture of when. Missing from an older Medsis. */ icon?: string; medicines: string[]; state: 'taken' | 'missed' | 'later' }[] | null
  reminders: Omit<OwnReminder, 'id'>[]
  results: { label: string; unit: string; range: string; points: Pick<Point, 'date' | 'value' | 'value2'>[]; doctorSays?: { text: string; date: string } }[]
  upcoming: Omit<Upcoming, 'ref'>[]; questions: string[]; history: { category: Category; data: Record<string, string> }[]
  /** What the summary shows besides. Missing from an older Medsis. */ about?: About
}
/** The same shape as UAbout on the phone (Share.kt). `cutAbout` in family.ts holds back what was not chosen. */
export interface About {
  sex: string; mood: string; resting: boolean; done: number; of: number; streak: number; steps: number | null
  /** The last result of each organ. Today's care for it, 0 to 1, comes only from a phone. */
  organs: { id: string; label: string; value: string; more: string; mark: 'Inside' | 'Higher' | 'Lower' | null; critical: boolean; number: string; unit: string; done: number; of: number; care: number }[]
  conditions: { text: string; more: string }[]; said: string[]; saidBy: string
  /** The names of the papers, never the papers. */ papers: { text: string; more: string }[]; /** How they picture their medicines. */ looks: Record<string, string>
}
/** Someone whose updates arrive here. */
export interface Person { id: number; name: string; address: string; update: Update | null; problem: string }

/** Everything the interface may ask of the backend. */
export interface Api {
  overview(): Overview
  pdf(docId: string): Uint8Array
  /** Copy the print in a photo. Nothing is kept until savePhoto, after she has checked it. */
  readPhoto(jpeg: Uint8Array): Promise<string>
  savePhoto(text: string): Promise<void>
  /** Reads these lines aloud; the sound arrives as 'speech' events. An empty list stops it. */
  speak(lines: string[]): void
  /** Start or finish writing down what she says; the words arrive as 'heard' events. It also finishes by itself, when she goes quiet. */
  listen(on: boolean): void
  /** Carry out, or drop, something the assistant offered to store or change. */
  setReminders(s: ReminderSettings): void
  tookDose(slot: DoseSlot['id'], taken: boolean): void
  /** How she feels today. */
  feel(mood: 'good' | 'okay' | 'bad'): void
  addReminder(r: Omit<OwnReminder, 'id'>): void
  /** Her tap on a card. Returns a few friendly words back, or nothing. */
  answerCard(key: string, answer: string): string
  /** Tick, or untick, a job a doctor gave her. */
  tickJob(id: string, done: boolean): void
  deleteReminder(id: number): void
  startWithLaptop(on: boolean): void
  confirm(messageId: number, yes: boolean): void
  addPapers(): Promise<{ added: number; problems: string[] }>
  /** A PDF chosen in the window. */
  addFile(name: string, bytes: Uint8Array): Promise<{ added: number; problems: string[] }>
  removePaper(docId: string): void
  explain(docId: string): Promise<Explanation>
  /** How she pictures a medicine: "capsule:orange:white". */ setLook(name: string, look: string): Promise<void>
  saveEntry(e: { id?: number; category: Category; data: Record<string, string>; fromPaper?: Ref | null }): void
  deleteEntry(id: number): void
  readWords(text: string): Promise<{ category: Category; data: Record<string, string> }[]>
  checkStrip(typed: string): StripResult
  removeStrip(id: number): void
  addQuestion(text: string, why?: string, ref?: Ref | null): void
  updateQuestion(id: number, change: { text?: string; answer?: string; done?: boolean }): void
  deleteQuestion(id: number): void
  chats(): Chat[]
  messages(chatId: number): Message[]
  ask(chatId: number | null, text: string): Promise<number>
  stop(): void
  deleteChat(id: number): void
  /** Her tap on one of the small questions after she said something is wrong. */
  answerEpisode(id: number, question: string, answer: string): void
  /** "That was a mistake": takes the whole thing back, and tells the family if they already heard. */
  dropEpisode(id: number): void
  undo(messageId: number, index: number): void
  account(): Account
  /** Returns the recovery code, shown once. */
  signUp(name: string, password: string, role: Account['role']): Promise<string>
  /** Returns a new recovery code to write down, once, for an account from before the disk was locked. Otherwise ''. */
  signIn(password: string): Promise<string>
  signOut(): void
  autoLock(minutes: number): void
  /** Opens Google in the browser. 'restore': this account has a record, and needs her recovery code. 'new': go on to make one. */
  google(): Promise<{ next: 'open' | 'restore' | 'new'; name: string }>
  cancelGoogle(): void
  /** On a new laptop: brings everything back. */
  restore(recovery: string): Promise<void>
  /** Links the record on this laptop. Returns a fresh recovery code, or '' when it was only signed out. */
  linkGoogle(): Promise<string>
  online(): Online
  setOnlineFamily(on: boolean): void
  /** Stops for now. Changes wait here until she links again. */
  unlinkGoogle(): Promise<void>
  /** For a lost laptop: it gets nothing more from the online copy. */
  signOutOthers(secret: string): Promise<void>
  deleteOnline(secret: string): Promise<void>
  rename(name: string): void
  changePassword(old: string, next: string): Promise<void>
  /** A fresh recovery code; the old one stops working. */
  newRecovery(password: string): Promise<string>
  /** Removes this person and everything of theirs from this laptop. */
  deleteAccount(password: string): Promise<void>
  resetPassword(recovery: string, password: string): Promise<string>
  saveContact(c: Pick<Contact, 'name' | 'relation' | 'phone' | 'shares'> & { id?: number }): void
  deleteContact(id: number): void
  setSharing(on: boolean): Promise<void>
  /** Exactly what a contact would receive now. */
  previewUpdate(id: number): Update
  saveUpdateFile(id: number): Promise<boolean>
  people(): Person[]
  /** Looks for them on the home Wi-Fi, or at `address` if one was typed. Returns who it is, or 0 when nothing has arrived yet. */
  addPerson(code: string, address: string): Promise<number>
  removePerson(id: number): void
  /** Their summary is on the screen, so its urgent warnings are read. True if one was new. */
  openedPerson(id: number): boolean
  /** `now`: someone is waiting, so the whole home is searched at once. */
  checkPeople(now?: boolean): Promise<void>
  /** The family's answer to an episode or a note, one of a few fixed ones. */
  replyTo(personId: number, item: string, words: string): Promise<void>
  openUpdateFile(): Promise<string>
  /** `onePage`: made a little smaller if that keeps it on a single sheet. */
  savePdf(html: string, name: string, onePage?: boolean): Promise<boolean>
  aiStatus(): Promise<AiStatus>
}
export type Bye = 'hidden' | 'closed' | 'stopped'
export type Stream =
  | { type: 'speech'; samples?: Float32Array; rate?: number; done?: boolean; failed?: boolean }
  /** Everything heard so far, not only the newest words. */
  | { type: 'heard'; text: string; done: boolean; failed?: boolean }
  | { type: 'open'; page: Place }
  | { type: 'changed' }
  | { type: 'look'; size?: 'up' | 'down'; theme?: 'light' | 'dark' }
  | { type: 'nudge'; title: string; body: string; page: Place; /** The time of day of a medicine that is due, "morning": this one rings. */ medicine?: string }
  /** The window comes back from the clock. `now`: for something that waits, so without the opening. */
  | { type: 'hello'; now: boolean }
  /** The window is about to go: only out of sight, for good, or for good although it was reminding her. */
  | { type: 'bye'; how: Bye }
  /** She closed the reminder that the computer showed. */
  | { type: 'dismissed' }
  | { type: 'chat'; chatId: number }
  | { type: 'thinking'; chatId: number; label: string }
