import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analyze,delta} from './core.mjs'
const rows=readFileSync('example.csv','utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','))
test('unsorted trades, quartiles, prices and caps',()=>{
 const r=analyze([...rows].reverse())
 assert.equal(r.count,9)
 assert.deepEqual(r.groups.map(a=>a[0].g),[100,-2000,500,-2000])
 const b=r.groups[1][0]
 assert.equal(b.peak,11000)
 assert.equal(delta(b,0),500)
 assert.equal(delta(r.groups[3][0],20000),700)
})
test('partial sells remain outside closed P&L',()=>{
 const r=analyze([rows[0],rows[2],rows[3]])
 assert.equal(r.closed.length,0)
 assert.equal(r.open.length,2)
})
test('fail on missing, duplicate and incorrect money',()=>{
 assert.throws(()=>analyze([rows[1]]),/余额/)
 assert.throws(()=>analyze([rows[0],rows[0]]),/重复/)
 const bad=rows[0].slice();bad[7]='102'
 assert.throws(()=>analyze([bad]),/金额/)
})
test('dividends are matched only in a unique closed date interval',()=>{
 const div=['20240102','0','000001','样例甲','红利',0,0,12,100]
 const r=analyze([rows[0],rows[1],div,['20240105','0','000001','样例甲','股息税',0,0,1,0]])
 assert.equal(r.closed[0].g,112);assert.equal(r.unmatched,1)
 assert.equal(delta(r.closed[0],100),0)
})
test('FIFO and LIFO are separate replay assumptions',()=>{
 const z=analyze([rows[2],rows[3],['20240104','10:00:00','000002','乙','卖出',500,9,4500,500],['20240105','10:00:00','000002','乙','卖出',500,13,6500,0]]).closed[0]
 assert.equal(delta(z,0,false),-1500)
 assert.equal(delta(z,0,true),500)
})
