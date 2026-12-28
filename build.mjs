import fs from 'node:fs'
import {build} from 'esbuild'
const result=await build({entryPoints:['app.mjs'],loader:{'.csv':'text'},bundle:true,format:'iife',minify:true,write:false,legalComments:'inline',target:'es2022'})
fs.mkdirSync('dist',{recursive:true})
const js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
fs.writeFileSync('dist/ShrimpReview.html',fs.readFileSync('index.html','utf8').replace('/*BUNDLE*/',()=>js))
fs.writeFileSync('dist/NOTICE.txt',['pdfjs-dist','papaparse','fflate'].map(n=>n+'\n'+fs.readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n'))
