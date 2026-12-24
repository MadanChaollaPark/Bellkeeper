// Bellkeeper Korean lunar calendar. No network, file access or date normalization.
// [lunar year, Gregorian first day, leap month or 0, ordered month lengths].
// The final month ends at the data boundary. Derived via korean-lunar-calendar 0.4.0.
/*
MIT License

Copyright (c) 2022 Jinil Lee

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const koreanYears=[
  [1999,"1999-02-16",0,[30,29,29,30,29,29,30,29,30,30,30,29]],
  [2000,"2000-02-05",0,[30,30,29,29,30,29,29,30,29,30,30,29]],
  [2001,"2001-01-24",4,[30,30,30,29,29,30,29,29,30,29,30,29,30]],
  [2002,"2002-02-12",0,[30,30,29,30,29,30,29,29,30,29,30,29]],
  [2003,"2003-02-01",0,[30,30,29,30,30,29,30,29,29,30,29,30]],
  [2004,"2004-01-22",2,[29,30,29,30,30,29,30,29,30,29,30,29,30]],
  [2005,"2005-02-09",0,[29,30,29,30,29,30,30,29,30,30,29,29]],
  [2006,"2006-01-29",7,[30,29,30,29,30,29,30,29,30,30,29,30,30]],
  [2007,"2007-02-18",0,[29,29,30,29,29,30,29,30,30,30,29,30]],
  [2008,"2008-02-07",0,[30,29,29,30,29,29,30,29,30,30,29,30]],
  [2009,"2009-01-26",5,[30,30,29,29,30,29,29,30,29,30,29,30,30]],
  [2010,"2010-02-14",0,[30,29,30,29,30,29,29,30,29,30,29,30]],
  [2011,"2011-02-03",0,[30,29,30,30,29,30,29,29,30,29,30,29]],
  [2012,"2012-01-23",3,[30,29,30,30,30,29,30,29,29,30,29,30,29]],
  [2013,"2013-02-10",0,[30,29,30,30,29,30,29,30,29,30,29,30]],
  [2014,"2014-01-31",9,[29,30,29,30,29,30,29,30,30,29,30,29,30]],
  [2015,"2015-02-19",0,[29,30,29,29,30,29,30,30,30,29,30,29]],
  [2016,"2016-02-08",0,[30,29,30,29,29,30,29,30,30,29,30,30]],
  [2017,"2017-01-28",5,[29,30,29,30,29,29,30,29,30,29,30,30,30]],
  [2018,"2018-02-16",0,[29,30,29,30,29,29,30,29,30,29,30,30]],
  [2019,"2019-02-05",0,[30,29,30,29,30,29,29,30,29,30,29,30]],
  [2020,"2020-01-25",4,[30,29,30,30,29,30,29,29,30,29,30,29,30]],
  [2021,"2021-02-12",0,[29,30,30,29,30,29,30,29,30,29,30,29]],
  [2022,"2022-02-01",0,[30,29,30,29,30,30,29,30,29,30,29,30]],
  [2023,"2023-01-22",2,[29,30,29,30,29,30,29,30,30,29,30,29,30]],
  [2024,"2024-02-10",0,[29,30,29,29,30,29,30,30,29,30,30,29]],
  [2025,"2025-01-29",6,[30,29,30,29,29,30,29,30,29,30,30,30,29]],
  [2026,"2026-02-17",0,[30,29,30,29,29,30,29,30,29,30,30,30]],
  [2027,"2027-02-07",0,[29,30,29,30,29,29,30,29,29,30,30,30]],
  [2028,"2028-01-27",5,[29,30,30,29,30,29,29,30,29,29,30,30,29]],
  [2029,"2029-02-13",0,[30,30,29,30,30,29,29,30,29,29,30,30]],
  [2030,"2030-02-03",0,[29,30,29,30,30,29,30,29,30,29,30,29]],
  [2031,"2031-01-23",3,[30,29,30,29,30,29,30,30,29,30,29,30,29]],
  [2032,"2032-02-11",0,[30,29,29,30,29,30,30,29,30,30,29,30]],
  [2033,"2033-01-31",11,[29,30,29,29,30,29,30,29,30,30,30,29,30]],
  [2034,"2034-02-19",0,[29,30,29,29,30,29,30,29,30,30,30,29]],
  [2035,"2035-02-08",0,[30,29,30,29,29,30,29,29,30,30,29,30]],
  [2036,"2036-01-28",6,[30,30,29,30,29,29,30,29,29,30,30,29,30]],
  [2037,"2037-02-15",0,[30,30,29,30,29,29,30,29,29,30,29,30]],
  [2038,"2038-02-04",0,[30,30,29,30,29,30,29,30,29,29,30,29]],
  [2039,"2039-01-24",5,[30,30,29,30,30,29,30,29,30,29,30,29,29]],
  [2040,"2040-02-12",0,[30,29,30,30,29,30,30,29,30,29,30,29]],
  [2041,"2041-02-01",0,[30,29,29,30,29,30,30,29,30,30,29,30]],
  [2042,"2042-01-22",2,[29,30,29,29,30,29,30,29,30,30,29,30,30]],
  [2043,"2043-02-10",0,[29,30,29,29,30,29,29,30,30,29,30,30]],
  [2044,"2044-01-30",7,[30,29,30,29,29,30,29,29,30,29,30,30,30]],
  [2045,"2045-02-17",0,[30,29,30,29,29,30,29,29,30,29,30,30]],
  [2046,"2046-02-06",0,[30,29,30,30,29,29,30,29,29,30,29,30]],
  [2047,"2047-01-26",5,[30,29,30,30,29,30,29,30,29,29,30,29,30]],
  [2048,"2048-02-14",0,[29,30,30,29,30,30,29,30,29,30,29,29]],
  [2049,"2049-02-02",0,[30,29,30,29,30,30,29,30,30,29,30,29]],
  [2050,"2050-01-23",3,[30,29,29,30,29,30,29,30,30,29,30,18]]
]
const isoPart=n=>String(n).padStart(2,'0')
const epochDay=x=>Date.parse(x+'T00:00:00Z')/86400000
const midnightIso=n=>new Date(n*86400000).toISOString().slice(0,10)
const moonMonths=koreanYears.flatMap(([year,first,extra,lengths])=>{
  let start=epochDay(first)
  return lengths.map((length,index)=>{
    const leap=!!extra&&index===extra
    const month=index+1-Number(!!extra&&index>=extra)
    const row={prefix:year+'-'+isoPart(month),leap,start,length}
    start+=length
    return row
  })
})
export function lunarLookup(direction,date){
  if(!['solar','lunar','leap'].includes(direction)||typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date))return null
  let n,month
  if(direction==='solar'){
    n=epochDay(date)
    if(!Number.isInteger(n)||midnightIso(n)!==date)return null
    month=moonMonths.find(x=>n>=x.start&&n<x.start+x.length)
  }else{
    const d=Number(date.slice(8))
    month=moonMonths.find(x=>x.prefix===date.slice(0,7)&&x.leap===(direction==='leap'))
    if(!month||d===0||d>month.length)return null
    n=month.start+d-1
  }
  if(!month||n<epochDay('2000-01-01')||n>epochDay('2050-12-31'))return null
  return {solar:midnightIso(n),lunar:month.prefix+'-'+isoPart(n-month.start+1),leap:month.leap}
}
export function nextAnniversary(original,asOf){
  const lunar=lunarLookup('solar',original)
  if(!lunar||!lunarLookup('solar',asOf))return null
  // An exact same-month and same-day proposal only. A leap month or absent
  // day 30 must be resolved by the family, never silently moved.
  if(lunar.leap)return null
  const now=lunarLookup('solar',asOf)
  const start=Math.max(Number(lunar.lunar.slice(0,4))+1,Number(now.lunar.slice(0,4)))
  const passed=now.lunar.slice(5)>lunar.lunar.slice(5)||now.leap&&now.lunar.slice(5,7)===lunar.lunar.slice(5,7)
  const y=start===Number(now.lunar.slice(0,4))&&passed?start+1:start
  const proposed=lunarLookup('lunar',String(y)+lunar.lunar.slice(4))
  if(!proposed||proposed.solar<asOf)return null
  return proposed
}
