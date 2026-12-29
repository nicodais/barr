import { driverTip, driveFlags } from '../src/driver-language.js'
import assert from 'node:assert/strict'
for (const id of ['welcome', 'menu', 'compass', 'tyres']) {
  const sample = { id, text: 'English' }
  assert.equal(driverTip(sample, 'en'), sample.text)
  const phrase = driverTip(sample, 'ar')
  assert.match(phrase, /\p{Script=Arabic}/u)
  assert.doesNotMatch(phrase, /[A-Za-z]/)
}
for (const a of [
  ['TIPPING'],
  ['DRIFT', 'TIPPING'],
  ['AIR 2.3s', 'DRIFT'],
  ['SOFT CLIMB', 'BANK 32°'],
  ['ROLLED'],
]) {
  const out = driveFlags(a, 'ar')
  assert.match(out, /\p{Script=Arabic}/u)
  assert.doesNotMatch(out, /[A-Za-z]/)
  assert.equal(driveFlags(a, 'en'), a.join('   '))
}
assert.equal(driveFlags([], 'ar'), '')
assert.match(driveFlags(['AIR 2.3s'], 'ar'), /2\.3/)
assert.match(driveFlags(['BANK 32°'], 'ar'), /32°/)
console.log('Verified bilingual first-run hints, angle and air-time warnings')
