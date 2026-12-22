import {mkdir,writeFile} from 'node:fs/promises'
await mkdir('.openai',{recursive:true})
try{
 await writeFile('.openai/hosting.json',JSON.stringify({project_id:'local-development',d1:'DB',r2:'BUCKET'},null,2)+'\n',{flag:'wx'})
}catch(error){if(error.code!=='EEXIST')throw error}
