import assert from 'node:assert/strict'
import { test } from 'node:test'
import { translator } from '../src/shared/nepali.ts'

const t = translator({ 'Today': 'आज', '{q} {n} mg': '{q} {n} mg', 'Your visit is {x}.': 'तपाईंको भेट {x} हो।', 'tomorrow': 'भोलि', '{q} was stopped on {d} by {q1}.': '{q1} ले {d} मा {q} रोक्नुभयो।', 'Not yet': 'अझै छैन' })
test('doses, names and quotes go through unchanged', () => {
  assert.equal(t('Metformin 1000 mg'), 'Metformin 1000 mg')
  assert.equal(t('Glimepiride was stopped on 8 November 2026 by Dr. S. Rai.'), 'Dr. S. Rai ले 8 नोभेम्बर 2026 मा Glimepiride रोक्नुभयो।')
  assert.equal(t('"Do not take. Today"'), '"Do not take. Today"')
})
test('several sentences are translated one by one, and unknown ones stay English', () => {
  assert.equal(t('Your visit is tomorrow. Not yet'), 'तपाईंको भेट भोलि हो। अझै छैन')
  assert.equal(t('Your visit is tomorrow. Take half of it.'), 'तपाईंको भेट भोलि हो। Take half of it.')
})
test('a phrase is also known as a sentence', () => assert.equal(t('Not yet.'), 'अझै छैन।'))
test('times', () => assert.equal(t('8:00 pm'), 'राति 8:00'))
test('lists and spaces', () => { assert.equal(t('Today and tomorrow'), 'आज र भोलि'); assert.equal(t(' Today '), ' आज ') })
