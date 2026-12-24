// Fictional aliases and non-routable contact placeholders. No production export.
export function sample(){
  const people=[
    ['연꽃 01','H0001','lotus','active','2026-12-26',30000,'letter','2027-06-30','연못 01'],
    ['연꽃 02','H0001','lotus','active','2027-01-02',20000,'letter','2027-02-28','연못 02'],
    ['솔잎 03','H0002','pine','active','2027-03-12',20000,'sms','2026-12-31','TEST-03'],
    ['새싹 04','H0003','youth','active','2026-12-27',10000,'sms','2026-12-19','TEST-04'],
    ['여울 05','H0004','guest','guest','',0,'none','',''],
    ['솔잎 06','H0005','pine','active','2027-04-10',30000,'sms','2027-04-30','TEST-03'],
    ['새싹 07','H0006','youth','paused','2027-11-10',0,'none','',''],
    ['연꽃 08','H0007','lotus','active','2027-01-08',30000,'none','',''],
    ['여울 09','H0008','pine','active','',20000,'letter','2026-12-23','바람 09']
  ].map(([name,family,group,status,birthday,due,channel,until,contact],i)=>({id:'P000'+(i+1),name,family,group,status,birthday,due,channel,until,contact}))
  const events=[
    ['새해 연등','lantern','2026-12-24','18:00','2027-01-03',4,50000],
    ['동지 기도','prayer','2026-12-22','09:00','2026-12-29',12,30000],
    ['새해 명상','retreat','2027-01-03','10:00','2027-01-04',8,0]
  ].map(([title,kind,date,time,end,capacity,fee],i)=>({id:'V000'+(i+1),title,kind,date,time,end,capacity,fee}))
  const registrations=[
    [1,1,2,'가족 건강'],[3,1,0,'평안'],[2,1,0,'학업 성취'],[4,1,0,''],[6,1,0,'마음의 평화'],
    [8,2,0,'새해 소망'],[3,2,0,'건강'],[9,3,0,'']
  ].map(([p,v,seat,prayer],i)=>({id:'R000'+(i+1),person:'P000'+p,event:'V000'+v,seat,prayer,status:'active'}))
  const memorials=[{id:'M0001',person:'P0001',name:'구름 01',relation:'조부',date:'2026-12-17',time:'10:00'}]
  const appointments=[{id:'A0001',title:'공양 준비',date:'2026-12-23',time:'10:00'},{id:'A0002',title:'사무 인계',date:'2026-12-23',time:'16:30'}]
  const entries=[
    [1,'gift',100000,'building'],[3,'gift',50000,'relief'],[1,'gift',30000,'meals'],[0,'gift',20000,'general'],
    [1,'dues',30000],[2,'dues',10000],[6,'dues',30000],[1,'event',50000,'general',1],
    [3,'event',25000,'general',2],[8,'event',30000,'general',6],[0,'expense',52000,'meals'],[0,'income',7000]
  ].map(([p,kind,amount,fund='general',reg],i)=>({id:'T'+String(i+1).padStart(4,'0'),date:'2026-12-'+(11+i),kind,
    person:p?'P000'+p:'',registration:reg?'R000'+reg:'',period:kind==='dues'?'2026-12':'',amount,fund,reference:i<3?'TX-'+(100101+i):'SAMPLE-'+(101+i),void:false}))
  return {version:1,day:'2026-12-23',opening:250000,people,events,registrations,memorials,entries,appointments}
}
