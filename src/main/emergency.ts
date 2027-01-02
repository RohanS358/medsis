/**
 * Emergencies called by their name. "I am having a heart attack" has to bring help at once, whatever else is known or asked, and without the AI.
 * The same list is in phone/rules/.../Emergency.kt: change both together. The sentences in tests/emergency.json hold them to it.
 */
/** `old`: with "had" or "after" before it, it is a story from before, unless she says that it was today. */
const NAMED: { name: string; said: RegExp; old: boolean }[] = [
  { name: "Heart attack", old: true, said: /\b(heart|hart|hard) ?-?at+ac?k\w*|\bcardiac arrest|\bheart (has |is |just )?(stop\w*|failing)|\bhr?[iu]da?y ?-?a?gh?at|हृदयघात|हृदयाघात|हार्ट ?अ[टट्]+[ाैे]*क/i },
  { name: "Stroke", old: true, said: /\b(a|my|mini|another|heat|having|brain) ?-?strokes?\b(?! (of|my|the|his|her))|^strokes?\b|\bparaly[sz]ed\b|पक्षाघात|\bpaks?h?ya?gh?at/i },
  { name: "Choking", old: false, said: /\bchok(ing|ed|es?)\b(?! (on|with|up with) (tears|emotion))|\bstuck in my (throat|windpipe)|घाँटीमा.{0,12}अड्क/i },
  { name: "Seizure", old: true, said: /\bseizures?\b|\bconvuls\w+|\bepileptic\b|\bhaving (a |an )?fits?\b|छारे/i },
  { name: "Severe allergic reaction", old: true, said: /\banaphyla\w+|\ballergic (reaction|shock|attack)/i },
  { name: "Asthma attack", old: true, said: /\basthma ?(attack|is (very |so )?bad)/i },
  { name: "Poisoning", old: false, said: /\b(drank|drunk|drink|swallowed|ate|eaten|took|taken)\b.{0,20}\b(poison\w*|bleach|harpic|phenyl|kerosene|petrol|pesticides?|insecticides?|acid|rat ?(killer|poison))\b|\b(been|am|got) poisoned\b|\bsnake\b.{0,14}\b(bit|bite|bitten)\b|\bbit(ten)?\b.{0,12}\bsnake\b|सर्पले|विष (खाए|पिए)|\bbi(s|sh) kha/i },
  { name: "Electric shock", old: false, said: /\belectrocut\w+|\belectric(al)? shock|करेन्ट लाग/i },
  { name: "Bad burn", old: false, said: /\b(badly|severely) burn(ed|t)\b|\bburn(ed|t) my\b.{0,20}\b(bad|badly|severely|a lot)\b|\b(i am|i'?m) (on fire|burning up in flames)|\bburn(ed|t) myself\b/i },
  { name: "Bad accident", old: false, said: /\b(car|bike|motorbike|road|bus|traffic|truck) ?(accident|crash)|\b(hit|run over) by a (car|bike|motorbike|bus|truck)|\bhad an accident\b|दुर्घटना/i },
  { name: "Not waking up", old: false, said: /\bunconscious\b|\b(can'?t|cannot|can not) wake (him|her|them|my \w{2,12})\b|\b(won'?t|will not|is not|isn'?t|not) wak(e|ing) up\b(?! (early|late|on time|in))|\bnot responding\b|बेहोस/i },
  { name: "About to faint", old: false, said: /\b(going to|about to|gonna|nearly|might) (faint|pass out|black out|collapse)\b/i },
  { name: "Heavy bleeding", old: false, said: /\bi(?:'?m| am) bleeding\b|\bcut my wrists?\b|\bbleeding (badly|heavily|to death)\b|रगत (बगि|बगेको|रोकि)/i },
  { name: "Too much insulin", old: false, said: /\b(too much|all (of )?my|double|extra|twice (the|my)) .{0,12}insulin\b/i },
]
const AWAY = /(\bhad|\bafter|\bsurvived|\bsince|\bprevent\w*|\bavoid\w*|\bcaus\w+|\brisk of|\bhistory of|\bagainst|\b(afraid|scared|terrified|fear) of|\bworr\w+ about|\bthinking about|\bread about)\b[^.!?;]{0,16}$/i, NOT = /\b(not|isn'?t|no|never|without)( having| had| been)?( an?| my| the)? ?$/i, NOW = /\b(just|now|think|today|tonight|this (morning|evening|afternoon)|(minutes?|hours?) ago|right now)\b/i
const named = (e: (typeof NAMED)[number], q: string) => { const m = q.replace(/[’‘`]/g, "'").match(e.said); if (!m) return false; const before = q.slice(0, m.index); return !NOT.test(before) && !(e.old && AWAY.test(before) && !NOW.test(q)) }
export const EMERGENCIES = NAMED.map(e => ({ name: e.name, always: true, tapped: true, said: { test: (q: string) => named(e, q) } }))
