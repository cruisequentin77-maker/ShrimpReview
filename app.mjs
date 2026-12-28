import {analyze,delta} from './core.mjs'
import {parse} from './parse.mjs'
import sample from './example.csv'
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:2,minimumFractionDigits:2})
const sum=(a,f=z=>z.g)=>a.reduce((s,z)=>s+f(z),0)
const wins=a=>a.filter(z=>z.g>0).length
const el=(tag,parent,text='')=>{const e=document.createElement(tag);parent.append(e);e.textContent=text;return e}
function table(title,heads,rows){
 el('h2',$('view'),title)
 const wrap=el('section',$('view')),t=el('table',wrap)
 for(const [i,r] of [heads.split(' '),...rows].entries()){
  const tr=el('tr',t)
  for(const v of r){const td=el(i?'td':'th',tr,v);if(String(v).startsWith('-'))td.className='loss'}
 }
 return wrap
}
let version=0
async function run(file,demo=false){
 const id=++version
 $('view').replaceChildren();$('state').textContent='正在核对成交记录…'
 try{
  const {count,closed:a,groups,open,unmatched}=analyze(await parse(file))
  if(id!==version)return
  $('start').hidden=true
  $('state').textContent=(demo?'模拟数据 · ':'本地文件 · ')+count+' 笔买卖，'+open.length+' 轮未清仓，'+unmatched+' 条分红或税款未归入已清仓轮次。金额单位为元。'
  const stats=el('div',$('view'));stats.id='stats'
  for(const [k,v] of [['完整交易',a.length+' 轮'],['盈利轮次',wins(a)+' 轮'],['交易费用前盈亏',fmt(sum(a))]])el('b',el('article',stats,k),v)
  if(a.length){
    const lab=el('section',$('view'));lab.id='lab'
    el('strong',lab,'虾复盘   /   历史成交回放')
    const chips=el('div',lab),box=el('div',lab)
    const total=sum(a)
    const select=(button,c)=>{
      for(const btn of chips.children)btn.setAttribute('aria-pressed',String(button===btn))
      box.replaceChildren()
      try{
        const amount=c===null?total:sum(a,z=>z.g+delta(z,c))
        el('small',box,c===null?'原始盈亏 · 交易费用前':'模拟盈亏 · 按先进先出匹配')
        el('b',box,fmt(amount)+' 元')
        el('div',box,c===null?count+' 笔买卖  /  '+a.length+' 轮已清仓':'较原记录 '+(amount>=total?'+':'')+fmt(amount-total)+' 元')
      }catch{el('p',box,'存在当日回转，无法按隔日卖出规则模拟。')}
    }
    for(const [label,c] of [['原记录',null],['去掉低位补仓',0],['单股上限 2 万',20000]]){
      const btn=el('button',chips,label)
      btn.onclick=()=>select(btn,c)
      if(c===null)btn.click()
    }
    el('small',lab,'低位指买价低于当时持仓均价。历史模拟不预测未来。')
    const z=a.reduce((x,y)=>x.g<=y.g?x:y)
    if(z.g<0){
      const detail=el('details',lab)
      el('summary',detail,'最大单轮亏损  ·  '+z.name+'   '+fmt(z.g)+' 元')
      el('p',detail,'首笔 '+fmt(z.first)+' 元   /   峰值成本 '+fmt(z.peak)+' 元')
      for(const t of z.rows)el('div',detail,[t.date.slice(4),t.time,t.buy?'买入':'卖出',t.q+' 股',t.p+' 元'].join('　'))
    }
  }
  if(a.length>=4){
    table('第一笔买得越多，结果怎样？','首笔金额 轮数 胜率 合计盈亏 盈亏/买入额 单轮最差',groups.map(g=>[
      fmt(g[0].first)+' – '+fmt(g.at(-1).first),g.length,(100*wins(g)/g.length).toFixed(1)+'%',fmt(sum(g)),(100*sum(g)/sum(g,z=>z.spent)).toFixed(2)+'%',fmt(Math.min(...g.map(z=>z.g)))]))
    el('small',$('view'),'按首笔成交金额从小到大等分。盈亏除以累计买入额，不代表账户收益率。')
  }
  if(a.length){
   try{
    table('按原成交价重放','实验规则 先进先出盈亏 后进先出盈亏',[0,20000,30000,40000].map(c=>[c?'单股成本上限 '+c:'去掉低于均价的补单',...[false,true].map(last=>fmt(sum(a,z=>z.g+delta(z,c,last))))]))
    el('p',$('view'),'两列采用不同的卖出批次匹配顺序。按百股取整，含分红轮次保持原样，闲置资金不再投资。减少投入也会改变风险，结果不代表推荐仓位。')
   }catch{el('p',$('view'),'有交易不符合隔日卖出规则，已停用模拟。')}
   table('逐轮明细','证券 建仓 清仓 首笔金额 最高持仓成本 盈亏',a.sort((x,y)=>x.g-y.g).map(z=>[z.name,z.start,z.end,fmt(z.first),fmt(z.peak),fmt(z.g)])).id='more'
  }
  if(open.length)table('未清仓 · 不计盈亏','证券 建仓 余股 剩余成本',open.map(z=>[z.name,z.start,z.qty,fmt(z.cost)]))
 }catch(e){if(id===version){$('view').replaceChildren();$('state').textContent='未生成报告。'+e.message}}
}
$('file').onchange=e=>{if(e.target.files[0])run(e.target.files[0]);e.target.value=''}
$('demo').onclick=()=>run(new File([sample],'example.csv'),true)
$('clear').onclick=()=>{version++;$('view').replaceChildren();$('state').textContent='';$('start').hidden=false}

