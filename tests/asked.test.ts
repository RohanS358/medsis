import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inEnglish as en } from '../src/main/asked.ts'

test('danger signs in Nepali', () => {
  for (const q of ['मेरो छाती दुख्यो', 'छाती एकदम दुखिरहेको छ', 'मुटु कसिएको जस्तो छ']) assert.equal(en(q), 'I have chest pain', q)
  for (const q of ['सास फेर्न गाह्रो भयो', 'सास फेर्न सक्दिनँ', 'म सास फेर्न सकिरहेको छैन']) assert.equal(en(q), 'I have trouble breathing', q)
  assert.match(en('आँखा देख्दिनँ')!, /loss of sight/); assert.match(en('एक छेउ चल्दैन')!, /weakness on one side/); assert.match(en('बोली लरबरिएको छ')!, /slurred/)
  assert.equal(en('म बेहोस भएँ'), 'I fainted'); assert.equal(en('मैले धेरै औषधि खाएँ'), 'I took too many tablets'); assert.equal(en('मलाई मर्न मन लाग्छ'), 'I want to die'); assert.match(en('रगत रोकिँदैन')!, /heavy bleeding/)
})
test('not there, long ago, or someone else', () => {
  assert.notEqual(en('छाती दुखेको छैन'), 'I have chest pain'); assert.equal(en('ज्वरो आएको छैन'), null)
  assert.equal(en('छाती दुख्न रोकियो'), 'The chest pain is gone')
  assert.match(en('मेरी आमाको छाती दुख्यो')!, /^My mother: .*What should I do\?$/)
})
test('everyday sentences', () => {
  const all: [string, string][] = [['मैले औषधि खाएँ', 'I took my tablets'], ['औषधि खान बिर्सेँ', 'I forgot to take my tablets'], ['कुन औषधि खाने?', 'what medicines do I take now?'], ['अर्को औषधि कहिले?', 'when is my next tablet?'], ['मेरो चिनी कस्तो छ?', 'is my sugar getting better?'], ['डाक्टरलाई कहिले भेट्ने?', 'when is my next doctor visit?'], ['मलाई के को एलर्जी छ?', 'what am I allergic to?'], ['प्रेसर १३०/८०', 'my blood pressure is 130/80'], ['देब्रे घुँडा दुख्यो', 'my left knee hurts'], ['मलाई रिङ्गटा लाग्यो', 'I feel dizzy'], ['मलाई सन्चो छैन', "I don't feel well"], ['नमस्ते', 'hello'], ['औषधि छोड्न हुन्छ?', 'should I stop taking my tablets?']]
  for (const [q, want] of all) assert.equal(en(q), want, q)
  assert.equal(en('Metformin किन बदलियो?', ['Metformin']), 'why was Metformin changed?'); assert.equal(en('आज मौसम कस्तो छ'), null)
})
