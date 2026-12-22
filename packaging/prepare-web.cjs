const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'build/package/web');
if(!out.startsWith(path.join(root,'build/package')+path.sep))throw Error('Invalid package output path');
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/bootstrap\/5.3.3\/css\/bootstrap.min.css/g,'bootstrap.min.css').replace(/https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/Chart.js\/4.4.0\/chart.umd.min.js/g,'chart.umd.min.js').replace(/https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/bootstrap\/5.3.3\/js\/bootstrap.bundle.min.js/g,'bootstrap.bundle.min.js').replace(/<link[^>]*href="https:\/\/fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g,'');
html=html.replace('href="bootstrap.min.css" rel="stylesheet" crossorigin="anonymous"', 'href="bootstrap.min.css" rel="stylesheet"');
html=html.replace('<head>' ,'<head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; worker-src \'self\' blob:; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: https: http:; font-src \'self\' data: blob:; connect-src \'self\'; frame-src \'none\'; object-src \'none\'; base-uri \'self\'">');
html=html.replace('</head>','<script src="backup.cjs"></script><script src="native.js"></script></head>');
fs.writeFileSync(path.join(out,'index.html'),html);
function copyTree(src,dest){fs.mkdirSync(dest,{recursive:true});for(const entry of fs.readdirSync(src,{withFileTypes:true})){const from=path.join(src,entry.name),to=path.join(dest,entry.name);if(entry.isDirectory())copyTree(from,to);else fs.copyFileSync(from,to);}}
copyTree(path.join(root,'web'),path.join(out,'web'));
for(const file of ['backup.cjs','native.js'])fs.copyFileSync(path.join(__dirname,'web',file),path.join(out,file));
for(const file of ['bootstrap.min.css','bootstrap.bundle.min.js','chart.umd.min.js'])fs.copyFileSync(path.join(__dirname,'web/vendor',file),path.join(out,file));
if(/(?:src|href)="https?:\/\//.test(html))throw Error('Offline page has external assets');
console.log('Offline web prepared:',out);
