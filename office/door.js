'use strict'
const doorKey=document.querySelector('main').dataset.key
const controls=Array.from(document.querySelectorAll('[data-place]'))
const selected=()=>controls.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>Number(b.dataset.place))
const save=document.querySelector('#save')
let korean=false
function draw(){
  const n=selected().length
  document.documentElement.lang=korean?'ko':'en'
  document.querySelector('#lang').textContent=korean?'English':'한국어'
  document.querySelector('#title').textContent=korean?'번호로 출석 확인':'Check in by number'
  document.querySelector('small').textContent='Bellkeeper   /   '+doorKey.slice(0,8)
  document.querySelector('p').textContent=korean?'담당자가 준 번호를 누르세요. 다시 누르면 표시를 취소할 수 있습니다. 창을 닫기 전에 표시한 번호를 저장해 담당자에게 전달하세요.':'Tap the number the clerk gave you. Tap again to correct a mark. Save your selection before closing and return the file to the clerk.'
  document.querySelector('output').textContent=n+' / '+controls.length+(korean?'명 표시':' marked')
  save.textContent=korean?'표시한 번호 저장':'Save marks'
  save.disabled=n===0
}
document.querySelector('#lang').onclick=()=>{korean=!korean;draw()}
for(const b of controls)b.onclick=()=>{b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));draw()}
save.onclick=()=>{
  const places=selected()
  if(!places.length)return
  const a=document.createElement('a')
  a.download='marks-'+doorKey.slice(0,8)+'.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,key:doorKey,places})],{type:'application/json'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),12000)
}
draw()
