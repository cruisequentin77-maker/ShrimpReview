import * as pdf from 'pdfjs-dist/build/pdf.mjs'
import 'pdfjs-dist/build/pdf.worker.mjs'
import {unzipSync,strFromU8} from 'fflate'
import Papa from 'papaparse'
const headers='成交日期 成交时间 证券代码 证券名称 买卖标志 成交数量 成交价格 成交金额 股份余额'.split(' ')
function sheet(data){
 const files=unzipSync(data,{filter:f=>/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(f.name)&&f.originalSize<30000000})
 const read=(path,tag)=>files[path]?[...new DOMParser().parseFromString(strFromU8(files[path]),'application/xml').getElementsByTagName(tag)]:[]
 const strs=read('xl/sharedStrings.xml','si').map(n=>n.textContent)
 return read('xl/worksheets/sheet1.xml','row').map(row=>{
   const r=[]
   for(const cell of row.getElementsByTagName('c')){
    const key=cell.getAttribute('r').replace(/\d/g,'')
    const idx=[...key].reduce((i,ch)=>26*i+ch.charCodeAt(0)-64,0)-1
    const v=cell.querySelector('v')?.textContent??cell.textContent
    r[idx]=cell.getAttribute('t')==='s'?strs[+v]:v
   }
   return r
 })
}
export async function parse(file){
 if(file.size>15000000)throw Error('请使用 15 MB 以内的文件')
 const data=new Uint8Array(await file.arrayBuffer())
 if(/\.pdf$/i.test(file.name)){
   const doc=await pdf.getDocument({data,isEvalSupported:false,useSystemFonts:true}).promise
   const rows=[];let total
   try{
    for(let i=1;i<=doc.numPages;i++){
     const groups=[]
     for(const item of (await (await doc.getPage(i)).getTextContent()).items){
       if(!item.str?.trim())continue
       const [,,,,x,y]=item.transform
       let line=groups.find(a=>Math.abs(a.y-y)<2)
       if(!line)groups.push(line={y,items:[]})
       line.items.push({x,text:item.str.trim()})
     }
     for(const line of groups){
       const s=line.items.sort((a,b)=>a.x-b.x).map(a=>a.text).join(' ')
       if(/^汇总/.test(s)) total=s.split(/\s+/).slice(-2).map(Number)
       if(!/^\d{8}\s/.test(s))continue
       const m=s.match(/^(\d{8})\s+(\S+)\s+(\d{6})\s+(.+?)\s+(买入|卖出|指定|红利|股息税)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)/)
       if(!m)throw Error('不支持的 PDF 行，第 '+i+' 页')
       rows.push(m.slice(1))
     }
    }
   }finally{await doc.destroy()}
   if(!total||![5,7].every((col,i)=>Math.abs(rows.reduce((s,r)=>s+Number(r[col]),0)-total[i])<.005))throw Error('PDF 汇总未核对通过，请改用模板 CSV')
   return rows
 }
 let rows
 if(/\.xlsx$/i.test(file.name))rows=sheet(data)
 else{
   let text=new TextDecoder().decode(data)
   if(text.includes('�'))text=new TextDecoder('gb18030').decode(data)
   const result=Papa.parse(text,{skipEmptyLines:'greedy'})
   if(result.errors.length)throw Error('CSV 列数不一致')
   rows=result.data
 }
 const start=rows.findIndex(r=>r.includes(headers[0]))
 const indices=headers.map(h=>rows[start]?.indexOf(h)??-1)
 if(indices.includes(-1))throw Error('表头不匹配，请参照示例文件')
 return rows.slice(start+1).filter(r=>r.some(Boolean)&&r[0]!=='汇总').map(r=>{
  const a=indices.map(i=>String(r[i]??'').trim())
  a[0]=a[0].replace(/[-\/]/g,'');a[2]=a[2].padStart(6,'0')
  return a
 })
}
