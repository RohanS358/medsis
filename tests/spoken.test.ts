/** The phone says things the same way: phone/rules/.../Spoken.kt reads the same file. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { sentences } from '../src/main/speech.ts'
test('both apps say it the same way', () => { for (const x of JSON.parse(readFileSync(new URL('./spoken.json', import.meta.url), 'utf8')) as { text: string; says: string[] }[]) assert.deepEqual(sentences([x.text]), x.says) })
