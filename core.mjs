const num = x => {
  const v=String(x).replaceAll(',','').trim()
  if(!/^-?\d+(\.\d+)?$/.test(v)) throw Error('金额或数量无法识别')
  return Number(v)
}
export function analyze(rows){
  const live=new Map(), closed=[], actions=[], seen=new Set()
  const trades=[]
  for(const row of rows){
    const [date,time,code,name,kind,q,p,v,b]=row.map(s=>String(s).trim())
    if(kind==='指定')continue
    if(!/^\d{8}$/.test(date)||!/^\d{6}$/.test(code))throw Error('请核对日期和六位证券代码')
    if(['红利','股息税'].includes(kind)){actions.push({date,code,v:num(v)*(kind==='红利'?1:-1)});continue}
    if(!['买入','卖出'].includes(kind))throw Error('不支持的业务类型，请使用普通股票、ETF 历史成交')
    const t={date,time,code,name,buy:kind==='买入',q:num(q),p:num(p),v:num(v),b:num(b)}
    if(!/^\d\d:\d\d:\d\d$/.test(time)||!Number.isInteger(t.b)||!Number.isInteger(t.q)||t.b<0||t.p<=0||t.q<=0||Math.abs(t.p*t.q-t.v)>.01+t.q*.00005)throw Error('请检查成交时间、数量、价格和金额')
    const id=[code,date,time,kind,b].join('/')
    if(seen.has(id))throw Error('疑似重复成交，请核对文件')
    seen.add(id);trades.push(t)
  }
  if(!trades.length)throw Error('未识别到买卖记录')
  trades.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||(a.buy?-1:1)-(b.buy?-1:1)||(a.buy?1:-1)*(a.b-b.b))
  for(const t of trades){
    const z=live.get(t.code)??{code:t.code,name:t.name,start:t.date,first:t.v,qty:0,cost:0,peak:0,spent:0,g:0,rows:[]}
    if(z.qty+(t.buy?t.q:-t.q)!==t.b)throw Error(t.code+' 股份余额不连续，请补全期初持仓、送转或缺失记录')
    t.low=t.buy&&z.qty>0&&t.p<z.cost/z.qty-1e-6
    z.rows.push(t)
    if(t.buy){z.spent+=t.v;z.cost+=t.v;z.g-=t.v}
    else{z.cost*=t.b/z.qty;z.g+=t.v}
    z.peak=Math.max(z.peak,z.cost);z.qty=t.b;z.end=t.date
    if(z.qty)live.set(t.code,z)
    else{closed.push(z);live.delete(t.code)}
  }
  let unmatched=0
  for(const a of actions){
    const matches=closed.filter(z=>z.code===a.code&&z.start<=a.date&&z.end>=a.date)
    if(matches.length!==1||live.get(a.code)?.start<=a.date){unmatched++;continue}
    matches[0].g+=a.v;matches[0].div=true
  }
  for(const z of closed)z.g=+z.g.toFixed(2)
  const sorted=closed.slice().sort((a,b)=>a.first-b.first)
  const groups=Array.from({length:4},(_,i)=>sorted.slice(Math.floor(i*sorted.length/4),Math.floor((i+1)*sorted.length/4)))
  return {count:trades.length,closed,groups,open:[...live.values()],unmatched}
}
// Match the original sale to eligible original lots. Within a lot sell retained shares first.
export function delta(z,cap,last=false){
  if(z.div)return 0
  const lots=[];let change=0
  for(const t of z.rows){
    if(t.buy){
      const free=cap-lots.reduce((s,l)=>s+l.keep*l.p,0)
      const keep=cap===0?(t.low?0:t.q):Math.min(t.q,Math.max(0,Math.floor((free+1e-6)/(100*t.p))*100))
      lots.push({...t,keep,omit:t.q-keep})
    }else{
      let n=t.q
      for(const l of last?[...lots].reverse():lots){
        if(l.date===t.date)continue
        const sold=Math.min(n,l.keep);n-=sold;l.keep-=sold
        const skip=Math.min(n,l.omit);n-=skip;l.omit-=skip
        change+=skip*(l.p-t.p)
        if(!n)break
      }
      if(n)throw Error('存在日内回转交易，暂不支持此回放')
    }
  }
  return +change.toFixed(2)
}
