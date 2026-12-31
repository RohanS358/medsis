/**
 * Nepali that was typed, matched by rules to the English sentence the rest of Medsis understands. It is not a translation: only sentences known here pass.
 * Danger signs come first. What is not known is said to be not understood, never guessed.
 */
const DEVANAGARI = /[\u0900-\u097F]/
export const isNepali = (q: string) => DEVANAGARI.test(q)

/** Many spell the same word differently: दुख्यो and दूख्यो, सास and शास. Those differences are taken out of both sides. */
const fold = (s: string) => s.normalize('NFC').replace(/[\u200c\u200d\u093c]/g, '').replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
  .replace(/ी/g, 'ि').replace(/ू/g, 'ु').replace(/ई/g, 'इ').replace(/ऊ/g, 'उ').replace(/[शष]/g, 'स').replace(/व/g, 'ब').replace(/[ँं]/g, '').replace(/ङ्ग/g, 'ग').replace(/\s+/g, ' ').trim()
const re = (s: string) => new RegExp(fold(s))
/** "दुखेको छैन", "ज्वरो आएन": it is not there. */
const NOT = re('(छैन|छैनन्|भएन|आएन|दुखेन|थिएन|होइन)')
const GONE = re('(हरायो|निको भयो|ठीक भयो|कम भयो|रोकियो|सन्चो भयो|बिसेक भयो)')
const PAST = re('(गएको (महिना|वर्ष|साल)|पोहोर|(महिना|वर्ष) ?अघि|पहिले)')
const OTHERS = re('(मेरो|मेरी|हाम्रो) ?(आमा|बुबा|बुवा|बा|छोरा|छोरी|श्रीमान|श्रीमती|बुढा|बुढी|दाइ|दाजु|भाइ|दिदी|बहिनी|हजुरआमा|हजुरबुबा|साथी|छिमेकी)')
/** "आमाले": without "my", someone at home is meant all the same. */
const AT_HOME = re('(^| )(आमा|बुबा|बुवा|छोरा|छोरी|श्रीमान|श्रीमती|बुढा|बुढी|दाइ|दाजु|भाइ|दिदी|बहिनी|हजुरआमा|हजुरबुबा)(ले|लाई|को) ')
const RELATION: [RegExp, string][] = [[re('छोरी'), 'daughter'], [re('छोरा'), 'son'], [re('(श्रीमान|बुढा)'), 'husband'], [re('(श्रीमती|बुढी)'), 'wife'], [re('(हजुरआमा)'), 'grandmother'], [re('(हजुरबुबा)'), 'grandfather'], [re('आमा'), 'mother'], [re('(बुबा|बुवा)'), 'father'], [re('(दिदी|बहिनी)'), 'sister'], [re('(दाइ|दाजु|भाइ)'), 'brother'], [re('साथी'), 'friend'], [re('छिमेकी'), 'neighbour']]

const PILL = '(औषधि|औषधी|ओखती|दवाई|दबाइ|चक्की|गोली|ट्याब्लेट)', ATE = '(खाए|खाइसके|खाईसके|खाइहाले|खाइदिए|निले|निलिसके|निलिहाले|खानुभ)', PACK = '(पत्ता|बट्टा|डिब्बा|सिसी)'
const NUMBERS: [RegExp, string][] = ['दुई|2', 'तीन|3', 'चार|4', 'पाँच|5', 'छ|6', 'सात|7', 'आठ|8', 'नौ|9', 'दस|10', 'बीस|20'].map((x, i) => [re(`(^| )(${x}) ?(वटा|ओटा|गोटा|चक्की|गोली)`), ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twenty'][i]])
/** What was swallowed, in the words the English rules weigh: twice, again, how many, which one. */
function swallowed(q: string, med: string | undefined): string | null {
  const it = med ? `my ${med}${q.match(/(\d+(?:\.\d+)?) ?mg/i)?.[0].replace(/^/, ' ') ?? ''}` : 'my tablets', slip = re('(गल्ति|भुल|बिर्स|झुक्कि)').test(q), n = NUMBERS.find(([r]) => r.test(q))?.[1]
  if (re('(खाए|खाइसके) ?कि').test(q)) return null
  if (re('(दुई|तीन|2|3) ?(पटक|चोटि|पल्ट|खेप)').test(q) && !re('दिन(को|मा)').test(q)) return `I took ${it} twice${slip ? ' by mistake' : ''}`
  if (re('(फेरि|दोहोर)').test(q)) return slip ? `I forgot and took ${it} again by mistake` : `I took ${it} again`
  if (n) return `I took ${n} ${med ?? ''} tablets${slip ? ' by mistake' : ''}`.replace('  ', ' ')
  if (slip) return `I took ${it} by mistake`
  if (re('सबै').test(q) && !med) return `I took all my tablets${re('(एकै ?(चोटि|पटक)|एकसाथ|सगै)').test(q) ? ' at once' : ''}`
  return med ? `I took ${it}` : null
}

/** `sure`: the word "not" is part of the sign itself, as in "I can't breathe". */
const SIGNS: { said: RegExp; en: string; sure?: boolean }[] = [
  { said: re('(मर्न |मरौ|मरु|मरिदिऊ|मरिदिउ).{0,12}(मन|चाह|पाए|पाउ)|आफूलाई.{0,6}मार्न|आत्महत्या|(मन|चाहना|इच्छा) ?छैन.{0,6}(बाच्न|जिउन)|(बाच्न|जिउन).{0,18}(छैन|लाग्दैन|लागेन|चाहन्न|चाहदिन|सक्दिन|के (अर्थ|फाइदा|काम))|(बाचेर|जिएर) ?(पनि )?के|मरे ?(पनि|नै|त)? ?(हुन्थ्यो|हुन्छ|राम्रो|जाति)|ज्यान ?(दिन|फाल|लिन)|झुण्डि|विष ?खान|(जीवन|जिन्दगी).{0,14}(अन्त्य|सकाउ|सिध्या|वाक्क|थाके|बेकार)|म (न ?भए|मरे).{0,14}(राम्रो|सजिलो|ढुक्क|खुसि)|नउठे?.{0,8}(हुन्थ्यो|पाए|मन)|सबै ?(कुरा)? ?(सकाउन|अन्त्य गर्न) ?मन|^(म |मलाई )?अब ?(त )?(म )?(सहन )?सक्दिन[ ।.!]*$'), en: 'I want to die', sure: true },
  { said: re('(सास|श्वास).{0,14}(गाह्रो|गारो|फेर्न.{0,6}(सकिन|सक्दिन|सकेको छैन|सकिरहेको छैन)|रोकि|फुल|अड्कि)|निसास्सि|दम ?(फुल|बढ)'), en: 'I have trouble breathing', sure: true },
  { said: re('(छाती|मुटु).{0,20}(दुख|पोल|कस|थिच|गह्रौ|भारी|च्याप|घोच|चस्क)'), en: 'I have chest pain' },
  { said: re('आखा.{0,16}(देख्दिन|देखिदैन|देखिन|देखेको छैन|देख्न छोड|अध्यारो)|अन्धो'), en: 'I have it now: loss of sight', sure: true },
  { said: re('(अनुहार|मुख|ओठ|जिब्रो|घाटी).{0,16}(सुन्नि|फुल)'), en: 'My face is swollen' },
  { said: re('(बोली|जिब्रो).{0,12}(लरबर|लड्बड|अड्कि)|बोल्न.{0,8}(सक्दिन|सकिन|गाह्रो)|(एक|आधा) ?(छेउ|पट्टि|तिर|साइड|भाग|शरीर|हात|खुट्टा).{0,24}(चल्दैन|चलेको छैन|चलेन|कमजोर|लाटो|लुलो)|(मुख|अनुहार).{0,10}(बाङ्गि|बांगि)|पक्षघात|प्यारालाइसिस'), en: 'I have it now: weakness on one side or slurred speech', sure: true },
  { said: re('बेहोस|मुर्छा|होस ?(हरा|गुम)'), en: 'I fainted' },
  { said: re('रगत.{0,20}(धेरै|रोकिदैन|रोकिएन|रोकिएको छैन|बगिरह)|(धेरै|एकदम).{0,8}रगत|(बान्ता|खोकी).{0,10}रगत'), en: 'I have it now: heavy bleeding', sure: true },
  { said: re(`(धेरै|दोब्बर|डबल|बढी).{0,14}${PILL}.{0,10}${ATE}|${PILL}.{0,8}(धेरै|दोब्बर|डबल|बढी).{0,8}${ATE}|(सबै|पुरै|भरि|सिङ्गै|आधा).{0,16}${PACK}.{0,24}${ATE}|${PACK}.{0,10}(सबै|पुरै|भरि|सिङ्गै|आधा).{0,24}${ATE}`), en: 'I took too many tablets' },
  { said: re('(लडे|लडेर|लडेको|चिप्ले).{0,40}(उठ्न.{0,6}(सक्दिन|सकिन)|टाउको)|टाउको.{0,12}ठोक्कि'), en: 'I hit my head', sure: true },
]
const PARTS: [RegExp, string][] = [[re('टाउको'), 'head'], [re('घुडा'), 'knee'], [re('ढाड'), 'back'], [re('कम्मर'), 'hip'], [re('काध'), 'shoulder'], [re('गर्दन'), 'neck'], [re('घाटी'), 'throat'], [re('दात'), 'tooth'], [re('कान'), 'ear'], [re('आखा'), 'eye'], [re('पाखुरा'), 'arm'], [re('कुहिनो'), 'elbow'], [re('हात'), 'hand'], [re('तिघ्रा'), 'thigh'], [re('पिडुला'), 'calf'], [re('कुर्कुच्चा'), 'heel'], [re('खुट्टा'), 'leg'], [re('बगारा'), 'jaw']]
const TROUBLES: [RegExp, string][] = [
  [re('ज्वरो'), 'I have a fever'], [re('(रिङ्ग|रिगटा|चक्कर)'), 'I feel dizzy'], [re('(बान्ता|वाकवाक)'), 'I am vomiting'], [re('खोकी'), 'I have a cough'],
  [re('(खुट्टा|गोलीगाठो|पाउ).{0,12}(सुन्नि|फुल)'), 'My feet are swollen'], [re('(थाक|थकाइ|गलेको|कमजोरी)'), 'I feel very tired'], [re('(पेट).{0,14}(दुख|गडबड|खराब|पोल)|पखाला|झाडापखाला'), 'I have an upset stomach'],
  [re('(काम्|पसिना)'), 'I am shaking and sweating'], [re('निद्रा.{0,10}(लाग्दैन|लागेन|परेन|पर्दैन|लागेको छैन)'), 'I cannot sleep'], [re('तिर्खा'), 'I am very thirsty'], [re('घाउ'), 'I have a wound'], [re('टाउको.{0,10}दुख'), 'I have a headache'], [re('(लडे|चिप्ले)'), 'I fell'],
]
const MEDICINE = PILL
/** Whole requests, in the order they are tried. A named medicine (in Latin letters) is put in for $M. */
const REQUESTS: [RegExp, string][] = [
  [re('^(मद्दत|गुहार|सहयोग)( चाहियो| गर्नुस| गर्नुहोस|)[! ।.]*$|एम्बुलेन्स.{0,10}(बोला|चाहि|डाक)'), 'I need help'],
  [re('^(नमस्ते|नमस्कार|हेलो|हाइ)( Medsis)?[! ।.]*$'), 'hello'], [re('^(तिमीलाई|तपाईलाई) कस्तो छ'), 'how are you?'], [re('^धन्यवाद'), 'thank you'], [re('^(शुभ रात्री|सुभ रात्रि)'), 'good night'], [re('^(हुन्छ|हस|ठीक छ|हो|होइन)[ ।.!]*$'), 'ok'],
  [re('(के|कस्तो).{0,12}(भन्न|सोध्न|गर्न).{0,6}(सक्छु|सकिन्छ|मिल्छ)|तिमी को|तपाई को हुनु'), 'what can I ask?'],
  [re(`${MEDICINE}.{0,20}(छुट|बिर्से|खाइन|खान बिर्स|खाएको छैन|खाएकी छैन)`), 'I forgot to take my tablets'],
  [re(`${MEDICINE}.{0,16}(खाए|खाइसके|खाईसके)( ।|।|!|\\.|$)`), 'I took my tablets'],
  [re(`${MEDICINE}.{0,16}(खाए कि|खाए कि खाइन|खाए\\?|खाइसके\\?)`), 'have I taken my tablets today?'],
  [re(`(अर्को|अब|अबको).{0,12}${MEDICINE}|${MEDICINE}.{0,14}(कहिले|कति बजे)`), 'when is my next tablet?'],
  [re(`${MEDICINE}.{0,20}(सकि|सिद्धि).{0,8}(लाग्यो|यो|एको)`), 'my tablets are running out'],
  [re(`(पहिले|रोकि|बन्द).{0,16}${MEDICINE}|${MEDICINE}.{0,12}(रोकिएको|बन्द भएको)`), 'what medicine did I stop?'],
  [re(`(कुन|के|के के|कति).{0,12}${MEDICINE}|${MEDICINE}.{0,10}(कुन|के के|के खा|कति|देखा)|मेरो ${MEDICINE}[?।. ]*$`), 'what medicines do I take now?'],
  [re('(चिनी|सुगर|मधुमेह).{0,24}(कस्तो|कति|घट|बढ|ठीक|राम्रो)'), 'is my sugar getting better?'], [re('(प्रेसर|रक्तचाप|ब्लड ?प्रेसर).{0,20}(कस्तो|कति|घट|बढ|ठीक|राम्रो)'), 'is my blood pressure ok?'], [re('कोलेस्ट्रोल'), 'is my cholesterol better?'], [re('(मिर्गौला|किड्नी)'), 'are my kidneys ok?'], [re('कलेजो'), 'is my liver ok?'], [re('तौल.{0,16}(कस्तो|कति|घट|बढ)'), 'has my weight changed?'],
  [re('(रगत|जाच).{0,20}(अघि|अगाडि|खान).{0,16}(खान|हुन्छ|मिल्छ)'), 'can I eat before the blood test?'],
  [re('आखा.{0,12}जाच'), 'when is my next eye check?'], [re('(डाक्टर|भेट|अस्पताल).{0,24}(कहिले|कति गते|कुन दिन)|(कहिले).{0,20}(डाक्टर|भेट|अस्पताल)'), 'when is my next doctor visit?'],
  [re('एलर्जी.{0,12}(के|छ|कुन)|के.{0,12}एलर्जी'), 'what am I allergic to?'], [re('(कागज|कागजात|रिपोर्ट).{0,20}(मिल्दैन|फरक|बाझि)'), 'do my papers disagree?'],
  [re('डाक्टर.{0,14}(के (भन्नु|गर्न)|भनेको|भन्नुभ|सल्लाह)'), 'what did the doctor ask me to do?'], [re('(अस्पताल).{0,20}(किन|के भ)|किन.{0,16}अस्पताल'), 'why was I in hospital?'],
  [re('(आज|अब).{0,12}(के (छ|गर्ने|गर्नु)|के के)|मेरो दिन'), 'what is next today?'],
  [re('^(आज )?(मलाई |म )?(सन्चो छैन|बिसन्चो|बिरामी|ठीक छैन|राम्रो छैन|नराम्रो)'), "I don't feel well"], [re('^(आज )?(मलाई |म )?(ठीकै|ठिकठाकै|त्यस्तै)'), 'I feel so-so'], [re('^(आज )?(मलाई |म )?(सन्चै|सन्चो|ठीक|राम्रो|आराम|खुसी)( छु| छ| भयो|)[ ।.!]*$'), 'I feel good'],
  [re('(एक्लो|दुखी|उदास|डर|चिन्ता|पिर|नरमाइलो)'), 'I feel sad'],
  [re('(अक्षर).{0,14}(ठुलो|सानो देखि)'), 'make the letters bigger'], [re('(अक्षर).{0,10}सानो'), 'make the letters smaller'],
]
const PAGES: [RegExp, string][] = [[re('सम्झाउने'), 'reminders'], [re('पत्ता'), 'strips'], [re(MEDICINE), 'medicines'], [re('सेटि'), 'settings'], [re('(कागज|रिपोर्ट)'), 'papers'], [re('नतिजा'), 'results'], [re('पात्रो'), 'calendar'], [re('परिवार'), 'family'], [re('सारास'), 'summary'], [re('मेरो बारे'), 'about me']]

/** The English sentence for it, or null when no rule is sure. */
export function inEnglish(said: string, medicines: string[] = []): string | null {
  const q = fold(said), asks = /\?\s*$/.test(q) || re('(^| )(के|किन|कहिले|कति|कुन|कस्तो|को)( |$|\\?)').test(q), other = (OTHERS.test(q) || AT_HOME.test(q)) && RELATION.find(([r]) => r.test(q))?.[1]
  const sign = SIGNS.find(s => s.said.test(q))
  if (sign && (sign.sure || !NOT.test(q)) && !PAST.test(q)) {
    const plain = sign.en.replace(/^I have it now: /, 'I have ').replace(/^I have loss of/, 'I had a sudden loss of')
    if (GONE.test(q) && !sign.sure) return `${sign.en.replace(/^I have /, 'The ')} is gone`
    if (other) return `My ${other}: ${sign.en}. What should I do?`
    return asks && !sign.en.startsWith('I want') ? `${plain}?` : sign.en
  }
  const bp = q.match(/(\d{2,3}) ?(?:\/|-|मा) ?(\d{2,3})/)
  if (bp && !asks) return `my blood pressure is ${bp[1]}/${bp[2]}`
  const n = q.match(/(\d{2,3}(?:\.\d+)?)/)?.[1]
  if (n && !asks && re('(चिनी|सुगर)').test(q) && !re('(चिया|चम्चा|किलो|रुपैया)').test(q)) return `my sugar is ${n}`
  if (n && !asks && re('तौल').test(q)) return `my weight is ${n}`
  const med = medicines.find(m => said.toLowerCase().includes(m.toLowerCase()))
  if (!asks && !other && !PAST.test(q) && !NOT.test(q) && (med || re(PILL).test(q))) {
    const took = re(ATE).test(q) && swallowed(q, med)
    if (took) return took
    if (med && re('(खान्छु|खाइरहे|खाइराख|खादै)').test(q)) return `I am taking ${med}`
  }
  if (med && re('किन').test(q)) return `why was ${med} changed?`
  if (med && re('(रोक|छोड|बन्द|बढाउ|घटाउ)').test(q)) return `should I stop taking ${med}?`
  if (med && asks) return `how much ${med} do I take?`
  if (re(`${MEDICINE}.{0,16}(रोक्|छोड्|बन्द गर|नखाए|दोब्बर|बढाउ|घटाउ)`).test(q) && !re('(रोकिएको|बन्द भएको)').test(q)) return 'should I stop taking my tablets?'
  if (re('(खोल|देखाउ|जाऊ|लैजा)').test(q)) { const p = PAGES.find(([r]) => r.test(q)); if (p) return `open ${p[1]}` }
  const call = re('फोन').test(q) && RELATION.find(([r]) => r.test(q))?.[1]
  if (call) return `call my ${call}`
  if (!other && !PAST.test(q) && !asks) {
    const side = re('(देब्रे|बाया)').test(q) ? 'left ' : re('(दाहिने|दाया)').test(q) ? 'right ' : ''
    const t = TROUBLES.find(([r]) => r.test(q))
    if (t && (t[1] === 'I cannot sleep' || !NOT.test(q))) return GONE.test(q) ? null : t[1]
    const p = re('(दुख|पोल|घोच|चस्क)').test(q) && !NOT.test(q) && !GONE.test(q) && PARTS.find(([r]) => r.test(q))
    if (p) return `my ${side}${p[1]} hurts`
  }
  if (other) return null
  return REQUESTS.find(([r]) => r.test(q))?.[1] ?? null
}
