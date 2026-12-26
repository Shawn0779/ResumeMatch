import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreMatch, scoreResume} from './src/scoring.mts'

test('omitted criteria redistribute weight while zero matches retain their weight', () => {
  const inputs = {reqSkills: [], keywords: [], evidence: [{score: 80}], checks: [{pass: true}]}
  assert.equal(scoreMatch(inputs).score, 100)
  assert.equal(scoreMatch({...inputs, reqSkills: [{hit: false}]}).score, 47)
  assert.equal(scoreMatch({...inputs, keywords: [{hit: false}]}).score, 73)
})

test('a resume-only review differs from a job match of zero', () => {
  assert.equal(scoreResume(35, 40, 25, null).score, 100)
  assert.equal(scoreResume(35, 40, 25, 0).score, 30)
  assert.equal(scoreResume(35, 40, 25, 73).score, 81)
})
