import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await mkdir('dist/server',{recursive:true}); await mkdir('dist/.openai',{recursive:true});
const [html,css,polish,campaignStyles,sidebarStyles,app,campaign,seed,worker,portfolio,sendSync] = await Promise.all(['src/index.html','src/app.css','src/polish.css','src/campaign.css','src/sidebar.css','src/app.js','src/campaign-copy.json','src/seed.json','src/worker.mjs','src/portfolio.mjs','src/send-sync.mjs'].map(p=>readFile(p,'utf8')));
const [fonts,...theme]=polish.split('\n');
const [analyticsJs,analyticsCss,delivery,favicon]=await Promise.all(['src/analytics.js','src/analytics.css','src/delivery.mjs','src/favicon.svg'].map(p=>readFile(p,'utf8')));
const queue=await readFile('src/outreach-queue.mjs','utf8');
const replies=await readFile('src/replies.mjs','utf8');
const productSeed=await readFile('src/product-marketing-seed.json','utf8');
const stylesheet=[fonts,css,...theme,campaignStyles,sidebarStyles,analyticsCss].join('\n');
const script='const campaignCopy='+JSON.stringify(JSON.parse(campaign))+';\n'+analyticsJs+'\n'+app;
const assetName=(ext,content)=>'/assets/app-'+createHash('sha256').update(content).digest('hex').slice(0,12)+'.'+ext;
const cssPath=assetName('css',stylesheet);
const jsPath=assetName('js',script);
const faviconPath=assetName('svg',favicon);
const assets={'/':html.replace('/app.css',cssPath).replace('/app.js',jsPath).replace('/favicon.svg',faviconPath),'/app.css':stylesheet,'/app.js':script,[cssPath]:stylesheet,[jsPath]:script,[faviconPath]:favicon};
await writeFile('dist/server/index.js', 'const assets = '+JSON.stringify(assets)+';\nconst starter = '+seed+';\nconst productMarketing = '+productSeed+';\n'+portfolio+'\n'+sendSync+'\n'+delivery+'\n'+replies+'\n'+queue+'\n'+worker);
if((await import('node:fs')).existsSync('.openai/hosting.json'))await copyFile('.openai/hosting.json','dist/.openai/hosting.json');

