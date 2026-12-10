const fileInput=document.getElementById('fileInput');
const dropzone=document.getElementById('dropzone');
const quality=document.getElementById('quality');
const qualityValue=document.getElementById('qualityValue');
const format=document.getElementById('format');
const compressBtn=document.getElementById('compressBtn');
const clearBtn=document.getElementById('clearBtn');
const results=document.getElementById('results');
const resultList=document.getElementById('resultList');
const downloadAll=document.getElementById('downloadAll');
let selectedFiles=[],outputs=[];

function formatBytes(bytes){if(bytes<1024)return bytes+' B';if(bytes<1048576)return (bytes/1024).toFixed(1)+' KB';return (bytes/1048576).toFixed(2)+' MB';}
function safeName(name){return name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_');}
function setFiles(files){
  const valid=[...files].filter(f=>['image/jpeg','image/png','image/webp',''].includes(f.type)||/\.(jpe?g|png|webp)$/i.test(f.name));
  const rejected=files.length-valid.length;
  selectedFiles=valid;
  compressBtn.disabled=!valid.length;clearBtn.disabled=!valid.length;
  dropzone.querySelector('strong').textContent=valid.length?`${valid.length} imagen(es) seleccionada(s)`:'Selecciona o arrastra tus imágenes aquí';
  dropzone.querySelector('span:last-of-type').textContent=valid.length?valid.map(f=>f.name).join(', ').slice(0,140):'JPG, PNG o WebP · Puedes seleccionar varias';
  if(rejected) alert('Se omitieron '+rejected+' archivo(s). Solo se admiten JPG, PNG y WebP.');
}
fileInput.addEventListener('change',e=>setFiles(e.target.files));
quality.addEventListener('input',()=>qualityValue.textContent=quality.value+'%');
['dragenter','dragover'].forEach(ev=>dropzone.addEventListener(ev,e=>{e.preventDefault();dropzone.classList.add('drag');}));
['dragleave','drop'].forEach(ev=>dropzone.addEventListener(ev,e=>{e.preventDefault();dropzone.classList.remove('drag');}));
dropzone.addEventListener('drop',e=>setFiles(e.dataTransfer.files));

function imageFromUrl(url){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve({source:img,width:img.naturalWidth,height:img.naturalHeight,cleanup:()=>{}});
    img.onerror=()=>reject(new Error('El navegador no pudo interpretar la imagen.'));
    img.src=url;
  });
}
function readAsDataURL(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('Android no pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}
async function loadImage(file){
  // Primero usa el decodificador directo del navegador; después prueba alternativas compatibles con Android.
  if('createImageBitmap' in window){
    try{
      const bitmap=await createImageBitmap(file);
      return {source:bitmap,width:bitmap.width,height:bitmap.height,cleanup:()=>bitmap.close&&bitmap.close()};
    }catch(e){}
  }
  let objectUrl;
  try{
    objectUrl=URL.createObjectURL(file);
    return await imageFromUrl(objectUrl).then(result=>({...result,cleanup:()=>URL.revokeObjectURL(objectUrl)}));
  }catch(e){
    if(objectUrl)URL.revokeObjectURL(objectUrl);
  }
  try{
    const dataUrl=await readAsDataURL(file);
    return await imageFromUrl(dataUrl);
  }catch(e){
    throw new Error(`No se pudo abrir "${file.name}". Comprueba que sea una imagen JPG, PNG o WebP válida. Si es una foto HEIC/HEIF renombrada como .jpg, conviértela primero a JPG desde la galería del teléfono.`);
  }
}
async function compress(file){
  const decoded=await loadImage(file);
  try{
    const maxW=parseInt(document.getElementById('maxWidth').value,10)||decoded.width;
    const maxH=parseInt(document.getElementById('maxHeight').value,10)||decoded.height;
    const scale=Math.min(1,maxW/decoded.width,maxH/decoded.height);
    const w=Math.max(1,Math.round(decoded.width*scale)),h=Math.max(1,Math.round(decoded.height*scale));
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Tu navegador no pudo iniciar el procesamiento de imagen.');
    if(format.value==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}
    ctx.drawImage(decoded.source,0,0,w,h);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,format.value,format.value==='image/png'?undefined:Number(quality.value)/100));
    if(!blob)throw new Error('El navegador no pudo crear la imagen comprimida.');
    const ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'}[format.value];
    return {blob,name:safeName(file.name)+'.'+ext,original:file.size,width:w,height:h};
  }finally{decoded.cleanup();}
}
compressBtn.addEventListener('click',async()=>{
  compressBtn.disabled=true;compressBtn.textContent='Comprimiendo…';outputs.forEach(o=>URL.revokeObjectURL(o.url));outputs=[];
  resultList.innerHTML='';results.hidden=false;
  try{
    for(const file of selectedFiles){const out=await compress(file);out.url=URL.createObjectURL(out.blob);outputs.push(out);}
    renderResults();
  }catch(err){alert(err.message||'Ocurrió un error al comprimir.');if(outputs.length)renderResults();}
  finally{compressBtn.disabled=!selectedFiles.length;compressBtn.textContent='Comprimir imágenes';}
});
function renderResults(){
  resultList.innerHTML='';
  outputs.forEach(o=>{
    const reduction=o.original?Math.round((1-o.blob.size/o.original)*100):0;
    const card=document.createElement('article');card.className='result-card';
    const img=document.createElement('img');img.src=o.url;img.alt='Vista previa de '+o.name;
    const info=document.createElement('div');
    const name=document.createElement('div');name.className='file-name';name.textContent=o.name;
    const meta=document.createElement('div');meta.className='file-meta';
    meta.textContent=`${formatBytes(o.original)} → ${formatBytes(o.blob.size)} · ${o.width} × ${o.height} px`;
    const saving=document.createElement('div');saving.className='saving';saving.textContent=reduction>0?`Reducción: ${reduction}%`:'El archivo no se redujo';
    info.append(name,meta,saving);
    const link=document.createElement('a');link.className='download';link.href=o.url;link.download=o.name;link.textContent='Descargar';
    card.append(img,info,link);resultList.append(card);
  });
  const original=outputs.reduce((s,o)=>s+o.original,0),final=outputs.reduce((s,o)=>s+o.blob.size,0);
  const pct=original?Math.round((1-final/original)*100):0;
  document.getElementById('summary').textContent=`${outputs.length} archivo(s) · ${formatBytes(original)} → ${formatBytes(final)} · ${pct>0?pct+'% menos':'sin reducción total'}`;
  downloadAll.disabled=!outputs.length;
}
downloadAll.addEventListener('click',()=>{
  outputs.forEach((o,i)=>setTimeout(()=>{const a=document.createElement('a');a.href=o.url;a.download=o.name;document.body.append(a);a.click();a.remove();},i*250));
});
clearBtn.addEventListener('click',()=>{
  outputs.forEach(o=>URL.revokeObjectURL(o.url));outputs=[];selectedFiles=[];fileInput.value='';
  compressBtn.disabled=true;clearBtn.disabled=true;dropzone.querySelector('strong').textContent='Selecciona o arrastra tus imágenes aquí';
  dropzone.querySelector('span:last-of-type').textContent='JPG, PNG o WebP · Puedes seleccionar varias';
  results.hidden=true;resultList.innerHTML='';downloadAll.disabled=true;
});
