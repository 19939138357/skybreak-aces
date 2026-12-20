import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
const out=await build({entryPoints:['main.js'],bundle:true,minify:true,write:false,legalComments:'inline',target:'es2020'})
const read=f=>readFile(f,'utf8')
const css=await read("style.css")
const html=(await read('template.html')).replace('/*style*/',()=>css).replace('/*script*/',()=>out.outputFiles[0].text.replaceAll('</script','<\\/script'))
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html+'\n<!-- Three.js\n'+await read('node_modules/three/LICENSE')+'-->\n')
