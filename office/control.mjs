import {probeAll,uid} from './task/boundary.mjs'
process.setgroups([])
process.setgid(uid)
process.setuid(uid)
console.log(JSON.stringify({uid,targets:probeAll()}))
