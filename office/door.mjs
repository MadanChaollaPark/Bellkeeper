import {project} from './model.mjs'
import {perform} from './tasks.mjs'

// Only the random handoff label and public numbers leave the operator's tab.
// A returned number is a suggestion. It is never proof of physical presence.
export function issueDoor(doc,event,key=crypto.randomUUID()){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(key))throw Error('label')
  const service=perform('services',project(doc).services)
  const index=doc.events.findIndex(e=>e.id===event)
  const e=doc.events[index]
  if(!e||e.date>doc.day||e.end<doc.day)throw Error('date')
  const links=service.rolls[index].ready.flatMap((row,i)=>{
    const a=service.assignments.find(a=>a.index===row)
    return doc.registrations[row].attended?[]:[{row,place:a.number||i+1}]
  })
  if(!links.length)throw Error('empty')
  return {doc,event,key,links}
}
export function doorPage(pass,template){
  const numbers=pass.links.map(x=>x.place).sort((a,b)=>a-b)
  if(!numbers.length||numbers.some(x=>!Number.isInteger(x)||x<1||x>9999)||new Set(numbers).size!==numbers.length)throw Error('place')
  if(!/^[a-f0-9-]{36}$/.test(pass.key))throw Error('key')
  const cells=numbers.map(x=>'<button aria-pressed="false" data-place="'+x+'">'+x+'</button>').join('')
  return template.replace('KEY_HERE',pass.key).replace('CELLS_HERE',cells)
}
export function reviewDoor(pass,doc,raw){
  if(!pass||pass.doc!==doc||typeof raw!=='string'||raw.length>16384)throw Error('handoff')
  const packet=JSON.parse(raw)
  const {places}=packet
  if(!Array.isArray(places)||!places.length||places.length>pass.links.length||
     new Set(places).size!==places.length||raw!==JSON.stringify({version:1,key:pass.key,places}))throw Error('handoff')
  const links=issueDoor(doc,pass.event,pass.key).links
  if(JSON.stringify(links)!==JSON.stringify(pass.links))throw Error('stale')
  return places.map(place=>{
    const link=links.find(x=>x.place===place)
    if(!link)throw Error('place')
    return link
  })
}
