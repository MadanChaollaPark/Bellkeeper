import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bridge } from '../bridge/backend.mjs'
import { bundle } from './bundle.mjs'

test('desk packages a verified local run and rejects inconsistent report or evidence', async t => {
  const dir = await mkdtemp(join(tmpdir(),'bellkeeper-desk-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  bridge('prepare', dir, 'local')
  const report = bridge('run', dir, 'local')
  const evidence = bridge('verify', dir, 'local')
  const input = JSON.parse(await readFile(join(dir,'input.json'),'utf8'))
  assert.deepEqual(bundle(input,report,evidence), {input,report,evidence})
  assert.throws(()=>bundle(input,{...report,reviews:[]},evidence))
  assert.throws(()=>bundle({...input,notes:[]},report,evidence))
  for (const change of [
    {verified:false}, {mode:'openshell'}, {mode:'unknown'}, {reportHash:'0'.repeat(64)},
    {denials:['donor-read']}, {unexpected:true},
  ]) assert.throws(()=>bundle(input,report,{...evidence,...change}))
})
