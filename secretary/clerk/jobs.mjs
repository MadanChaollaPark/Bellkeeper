// OpenClaw loads plugins from a capture directory. The separate host helper
// resolves the original trusted lab from its own location.
import {readFileSync} from 'node:fs'
import {protectWork,verify} from '../office/proof.mjs'
import assert from 'node:assert/strict'
const {action,args}=JSON.parse(readFileSync(0))
assert.equal(action,'allocate')
const [clerk,nonce]=args
const capture=protectWork({clerk},nonce)
const checks=verify({clerk},capture,nonce)
console.log(JSON.stringify({checks,proof:capture.proof}))
