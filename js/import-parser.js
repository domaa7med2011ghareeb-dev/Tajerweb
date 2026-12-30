// قارئ ملفات CSV وExcel (.xlsx) محلي بدون أي مكتبات خارجية، مع حماية ضد صيغ Excel والأكواد

function isDangerousFormulaOrCode(val){
  const s=String(val==null?'':val).trim();
  if(!s) return false;
  if(/^[=+\-@\t\r]/.test(s)) return true;
  if(/<script|<\/|javascript:|onerror\s*=|onload\s*=|onclick\s*=|<iframe|<svg/i.test(s)) return true;
  return false;
}

function normalizeHeaderKey(raw){
  const s=String(raw==null?'':raw).replace(/^\uFEFF/,'').trim().toLowerCase()
    .replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\s_-]+/g,'');
  if(!s) return '';
  if(['الاسم','اسمالمنتج','منتج','المنتج','name','product','productname','title'].includes(s)) return 'name';
  if(['السعر','سعرالبيع','سعر','price','sellprice','sellingprice'].includes(s)) return 'sell_price';
  if(['التكلفه','سعرالتكلفه','تكلفه','cost','costprice'].includes(s)) return 'cost_price';
  if(['الكميه','المخزون','كميه','مخزون','stock','qty','quantity'].includes(s)) return 'stock';
  if(['القسم','الفئه','التصنيف','قسم','فئه','category','cat'].includes(s)) return 'category';
  if(['رابطالصوره','الصوره','الصورهاختياري','اسمالصوره','صوره','الرابط','image','imageurl','img','photo','url'].includes(s)) return 'image_url';
  return '';
}

function detectCsvDelimiter(text){
  const firstLine=String(text||'').split(/\r?\n/)[0]||'';
  let commas=0,semis=0,inQ=false;
  for(let i=0;i<firstLine.length;i++){
    const c=firstLine[i];
    if(c==='"') inQ=!inQ;
    else if(!inQ){
      if(c===',') commas++;
      else if(c===';') semis++;
    }
  }
  return semis>commas?';':',';
}

function parseCsvRows(text){
  const clean=String(text||'').replace(/^\uFEFF/,'');
  const delim=detectCsvDelimiter(clean);
  const rows=[];
  let row=[];
  let cur='';
  let inQ=false;
  for(let i=0;i<clean.length;i++){
    const c=clean[i];
    if(inQ){
      if(c==='"'&&clean[i+1]==='"'){cur+='"';i++}
      else if(c==='"'){inQ=false}
      else{cur+=c}
    }else{
      if(c==='"'){inQ=true}
      else if(c===delim){row.push(cur);cur=''}
      else if(c==='\r'||c==='\n'){
        if(c==='\r'&&clean[i+1]==='\n') i++;
        row.push(cur);
        if(row.some(x=>String(x).trim()!=='')) rows.push(row);
        row=[];cur='';
      }else{cur+=c}
    }
  }
  row.push(cur);
  if(row.some(x=>String(x).trim()!=='')) rows.push(row);
  return rows;
}

function colRefToIndex(ref){
  const m=String(ref||'').match(/^([A-Za-z]+)/);
  if(!m) return -1;
  const letters=m[1].toUpperCase();
  let idx=0;
  for(let i=0;i<letters.length;i++){
    idx=idx*26+(letters.charCodeAt(i)-64);
  }
  return idx-1;
}

async function inflateRawBytes(bytes){
  if(typeof DecompressionStream==='undefined') throw new Error('NO_DEFLATE');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab=await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function readZipEntries(buf){
  const u8=new Uint8Array(buf);
  const dv=new DataView(buf);
  let eocd=-1;
  const minOff=Math.max(0,u8.length-65557);
  for(let i=u8.length-22;i>=minOff;i--){
    if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}
  }
  if(eocd<0) throw new Error('BAD_XLSX');
  const cdOff=dv.getUint32(eocd+16,true);
  const cdCount=dv.getUint16(eocd+10,true);
  const dec=new TextDecoder('utf-8');
  const texts={};
  const bins={};
  let pos=cdOff;
  for(let n=0;n<cdCount&&pos+46<=u8.length;n++){
    if(dv.getUint32(pos,true)!==0x02014b50) break;
    const comp=dv.getUint16(pos+10,true);
    const compSz=dv.getUint32(pos+20,true);
    const nameLen=dv.getUint16(pos+28,true);
    const extraLen=dv.getUint16(pos+30,true);
    const cmtLen=dv.getUint16(pos+32,true);
    const locOff=dv.getUint32(pos+42,true);
    const name=dec.decode(u8.subarray(pos+46,pos+46+nameLen));
    pos+=46+nameLen+extraLen+cmtLen;
    if(locOff+30>u8.length||dv.getUint32(locOff,true)!==0x04034b50) continue;
    const lNameLen=dv.getUint16(locOff+26,true);
    const lExtraLen=dv.getUint16(locOff+28,true);
    const dataStart=locOff+30+lNameLen+lExtraLen;
    const raw=u8.subarray(dataStart,dataStart+compSz);
    let dataBytes=null;
    if(comp===0) dataBytes=raw;
    else if(comp===8) dataBytes=await inflateRawBytes(raw);
    if(!dataBytes) continue;
    if(/^xl\/media\//i.test(name)) bins[name]=dataBytes;
    else texts[name]=dec.decode(dataBytes);
  }
  return {texts,bins};
}

function detectImageBytesMime(b){
  if(!b||b.length<4) return '';
  if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF) return 'image/jpeg';
  if(b.length>=8&&b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47&&b[4]===0x0D&&b[5]===0x0A&&b[6]===0x1A&&b[7]===0x0A) return 'image/png';
  if(b.length>=12&&b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50) return 'image/webp';
  return '';
}

function resolveZipRelPath(baseDir,target){
  const t=String(target||'').replace(/\\/g,'/');
  if(!t) return '';
  if(t.startsWith('/')) return t.slice(1);
  const parts=(baseDir?baseDir.split('/'):[]).concat(t.split('/'));
  const stack=[];
  for(const p of parts){
    if(!p||p==='.') continue;
    if(p==='..') stack.pop();
    else stack.push(p);
  }
  return stack.join('/');
}

function extractEmbeddedSheetImages(texts,bins,sheetKey,parser){
  const map={};
  const sheetBase=sheetKey.split('/').pop();
  const sheetRelsPath=`xl/worksheets/_rels/${sheetBase}.rels`;
  const sheetRelsXml=texts[sheetRelsPath];
  const drawingPaths=[];
  if(sheetRelsXml){
    const rDoc=parser.parseFromString(sheetRelsXml,'text/xml');
    const rels=rDoc.getElementsByTagName('Relationship');
    for(let i=0;i<rels.length;i++){
      const tp=rels[i].getAttribute('Type')||'';
      const tg=rels[i].getAttribute('Target')||'';
      if(/\/drawing$/i.test(tp)||/drawings\/drawing\d+\.xml/i.test(tg)){
        const full=resolveZipRelPath('xl/worksheets',tg);
        if(texts[full]) drawingPaths.push(full);
      }
    }
  }
  if(!drawingPaths.length&&texts['xl/drawings/drawing1.xml']) drawingPaths.push('xl/drawings/drawing1.xml');

  for(const dPath of drawingPaths){
    const dBase=dPath.split('/').pop();
    const dRelsPath=`xl/drawings/_rels/${dBase}.rels`;
    const dRelsXml=texts[dRelsPath];
    const rIdMap={};
    if(dRelsXml){
      const drDoc=parser.parseFromString(dRelsXml,'text/xml');
      const rels=drDoc.getElementsByTagName('Relationship');
      for(let i=0;i<rels.length;i++){
        const id=rels[i].getAttribute('Id')||'';
        const tg=rels[i].getAttribute('Target')||'';
        if(id&&tg) rIdMap[id]=resolveZipRelPath('xl/drawings',tg);
      }
    }
    const dDoc=parser.parseFromString(texts[dPath],'text/xml');
    const anchors=[
      ...Array.from(dDoc.getElementsByTagNameNS('*','twoCellAnchor')),
      ...Array.from(dDoc.getElementsByTagNameNS('*','oneCellAnchor'))
    ];
    for(const anc of anchors){
      const fromEl=anc.getElementsByTagNameNS('*','from')[0];
      const rowEl=fromEl?fromEl.getElementsByTagNameNS('*','row')[0]:null;
      const blipEl=anc.getElementsByTagNameNS('*','blip')[0];
      if(!rowEl||!blipEl) continue;
      const rowIdx=Number(rowEl.textContent);
      if(!Number.isInteger(rowIdx)||rowIdx<0) continue;
      let rId='';
      for(const attr of Array.from(blipEl.attributes||[])){
        if(attr.localName==='embed'||attr.name==='r:embed'){rId=attr.value;break}
      }
      const mediaPath=rIdMap[rId];
      const bytes=mediaPath?bins[mediaPath]:null;
      if(!bytes) continue;
      const mime=detectImageBytesMime(bytes);
      if(!mime) continue;
      const ext=mime==='image/png'?'png':(mime==='image/webp'?'webp':'jpg');
      const fname=mediaPath.split('/').pop()||`excel-row-${rowIdx+1}.${ext}`;
      if(!map[rowIdx+1]){
        const file=(typeof File==='function')?new File([bytes],fname,{type:mime}):null;
        const previewUrl=(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'&&file)?URL.createObjectURL(file):'';
        map[rowIdx+1]={name:fname,file,previewUrl};
      }
    }
  }
  return map;
}

async function parseXlsxRows(buf){
  const {texts,bins}=await readZipEntries(buf);
  const parser=new DOMParser();
  const shared=[];
  const ssXml=texts['xl/sharedStrings.xml'];
  if(ssXml){
    const doc=parser.parseFromString(ssXml,'text/xml');
    const sis=doc.getElementsByTagName('si');
    for(let i=0;i<sis.length;i++){
      const ts=sis[i].getElementsByTagName('t');
      let txt='';
      for(let j=0;j<ts.length;j++) txt+=ts[j].textContent||'';
      shared.push(txt);
    }
  }
  const sheetKey=Object.keys(texts).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort()[0];
  if(!sheetKey) throw new Error('BAD_XLSX');
  const embeddedMap=extractEmbeddedSheetImages(texts,bins,sheetKey,parser);
  const sDoc=parser.parseFromString(texts[sheetKey],'text/xml');
  const rowEls=sDoc.getElementsByTagName('row');
  const rows=[];
  const rowNums=[];
  for(let r=0;r<rowEls.length;r++){
    const rAttr=Number(rowEls[r].getAttribute('r'));
    const excelRowNum=Number.isInteger(rAttr)&&rAttr>0?rAttr:(r+1);
    const cells=rowEls[r].getElementsByTagName('c');
    const out=[];
    for(let c=0;c<cells.length;c++){
      const cel=cells[c];
      const idx=colRefToIndex(cel.getAttribute('r')||'');
      const t=cel.getAttribute('t')||'';
      let val='';
      if(t==='inlineStr'){
        const ts=cel.getElementsByTagName('t');
        for(let j=0;j<ts.length;j++) val+=ts[j].textContent||'';
      }else{
        const vEl=cel.getElementsByTagName('v')[0];
        const raw=vEl?vEl.textContent||'':'';
        if(t==='s') val=shared[Number(raw)]||'';
        else val=raw;
      }
      if(idx>=0) out[idx]=String(val);
      else out.push(String(val));
    }
    if(out.some(x=>String(x||'').trim()!=='')||embeddedMap[excelRowNum]){
      rows.push(out);
      rowNums.push(excelRowNum);
    }
  }
  return {rows,rowNums,embeddedMap};
}

function validateBulkImportRows(rawRows,L_BI,extra){
  if(!Array.isArray(rawRows)||rawRows.length<2) return {error:L_BI.errEmpty||'الملف فارغ أو لا يحتوي على صفوف منتجات.',rows:[]};
  const hdr=rawRows[0].map(normalizeHeaderKey);
  const colMap={};
  hdr.forEach((k,i)=>{if(k&&colMap[k]===undefined) colMap[k]=i});
  if(colMap.name===undefined||colMap.sell_price===undefined){
    return {error:L_BI.errBadCols||'الأعمدة المطلوبة غير موجودة (الاسم، السعر). حمّل القالب للتأكد من الترتيب.',rows:[]};
  }
  const rowNums=(extra&&Array.isArray(extra.rowNums))?extra.rowNums:null;
  const embeddedMap=(extra&&extra.embeddedMap)?extra.embeddedMap:{};

  const out=[];
  for(let r=1;r<rawRows.length;r++){
    const arr=rawRows[r]||[];
    const excelRow=rowNums&&rowNums[r]?rowNums[r]:(r+1);
    const emb=embeddedMap[excelRow]||null;
    if(!emb&&!arr.some(x=>String(x||'').trim()!=='')) continue;
    const getCol=(k)=>colMap[k]!==undefined?String(arr[colMap[k]]==null?'':arr[colMap[k]]).trim():'';
    const rawName=getCol('name');
    const rawSell=getCol('sell_price');
    const rawCost=getCol('cost_price');
    const rawStock=getCol('stock');
    const rawCat=getCol('category');
    const rawImg=getCol('image_url');

    const reasons=[];
    if(isDangerousFormulaOrCode(rawName)||isDangerousFormulaOrCode(rawCat)||isDangerousFormulaOrCode(rawImg)){
      reasons.push(L_BI.errUnsafe||'يحتوي على صيغة Excel أو كود غير مسموح');
    }
    if(!rawName||rawName.length>120){
      reasons.push(L_BI.errName||'الاسم مطلوب (1 إلى 120 حرفًا)');
    }
    const sellPrice=parseMoneyInput(rawSell);
    if(!rawSell||Number.isNaN(sellPrice)||sellPrice<0||sellPrice>100000000000){
      reasons.push(L_BI.errPrice||'سعر البيع غير صالح');
    }
    const costPrice=rawCost===''?0:parseMoneyInput(rawCost);
    if(Number.isNaN(costPrice)||costPrice<0||costPrice>100000000000){
      reasons.push(L_BI.errCost||'التكلفة غير صالحة');
    }
    const stock=rawStock===''?0:parseIntInput(rawStock,0,100000000);
    if(!Number.isInteger(stock)||stock<0||stock>100000000){
      reasons.push(L_BI.errStock||'الكمية يجب أن تكون رقمًا صحيحًا (0 أو أكثر)');
    }
    const category=rawCat.slice(0,40);
    let imageUrl='';
    let pendingImgName='';
    let needImgReason='';
    let matchedFile=emb?emb.file:null;
    let matchedPrev=emb?emb.previewUrl:'';
    let shownImg=rawImg||(emb?emb.name:'');
    if(rawImg&&!emb){
      const cleanImg=rawImg.replace(/[\u0000-\u001F\u007F]/g,'').trim();
      if(/^https:\/\/[^\s<>"'`]+$/i.test(cleanImg)&&cleanImg.length<=1000){
        imageUrl=cleanImg;
        matchedPrev=cleanImg;
      }else{
        const baseName=cleanImg.split(/[\\/]/).pop().trim();
        if(/^[a-zA-Z0-9._\-\u0600-\u06FF ]+\.(jpe?g|png|webp)$/i.test(baseName)&&!isDangerousFormulaOrCode(baseName)){
          pendingImgName=baseName;
          needImgReason=String(L_BI.errNeedImg||'ارفع صورة "{file}" أو اختر الصور مع الملف').replace('{file}',baseName);
          reasons.push(needImgReason);
        }else{
          reasons.push(L_BI.errImg||'رابط الصورة يجب أن يبدأ بـ https:// أو يكون اسم صورة صحيحًا');
        }
      }
    }

    out.push({
      rowNum:excelRow,
      valid:reasons.length===0,
      reasons,
      pendingImgName,
      needImgReason,
      file:matchedFile,
      previewUrl:matchedPrev,
      item:{
        name:rawName,
        sell_price:Number.isNaN(sellPrice)?0:sellPrice,
        cost_price:Number.isNaN(costPrice)?0:costPrice,
        stock:Number.isInteger(stock)?stock:0,
        category:category||null,
        image_url:imageUrl||null
      },
      display:{name:rawName,sell:rawSell,cost:rawCost||'0',stock:rawStock||'0',category:rawCat,image_url:shownImg}
    });
  }
  if(!out.length) return {error:L_BI.errEmpty||'الملف فارغ أو لا يحتوي على صفوف منتجات.',rows:[]};
  return {error:'',rows:out};
}

function findUploadedImageMatch(pendingName,uploadedList){
  const target=String(pendingName||'').trim().toLowerCase();
  if(!target||!Array.isArray(uploadedList)||!uploadedList.length) return null;
  const targetStem=target.replace(/\.[^.]+$/,'');
  return uploadedList.find(u=>{
    const un=String((u&&u.name)||'').trim().toLowerCase();
    return un===target||un.replace(/\.[^.]+$/,'')===targetStem;
  })||null;
}

function reconcileBulkImportImages(rows,uploadedList){
  if(!Array.isArray(rows)||!Array.isArray(uploadedList)||!uploadedList.length) return 0;
  let matched=0;
  rows.forEach(r=>{
    if(!r||!r.pendingImgName) return;
    const hit=findUploadedImageMatch(r.pendingImgName,uploadedList);
    if(!hit) return;
    if(hit.url){
      r.item.image_url=hit.url;
      r.display.image_url=hit.url;
    }
    if(hit.file) r.file=hit.file;
    if(hit.previewUrl) r.previewUrl=hit.previewUrl;
    if(r.needImgReason){
      r.reasons=r.reasons.filter(x=>x!==r.needImgReason);
    }
    r.valid=r.reasons.length===0;
    matched++;
  });
  return matched;
}

async function parseBulkImportFile(file,L_BI){
  if(!file) return {error:L_BI.errRead||'تعذر قراءة الملف.',rows:[]};
  if(file.size>5*1024*1024) return {error:L_BI.errSize||'حجم الملف يتجاوز 5 ميجابايت.',rows:[]};
  const fname=String(file.name||'').toLowerCase();
  const buf=await file.arrayBuffer();
  const u8=new Uint8Array(buf);
  if(u8.length>=4&&u8[0]===0xD0&&u8[1]===0xCF&&u8[2]===0x11&&u8[3]===0xE0){
    return {error:L_BI.errOldXls||'صيغة .xls القديمة غير مدعومة، احفظ الملف بصيغة .xlsx أو .csv.',rows:[]};
  }
  let rawRows=[];
  let extra=null;
  if(fname.endsWith('.xlsx')||(u8.length>=2&&u8[0]===0x50&&u8[1]===0x4B)){
    try{
      const parsedX=await parseXlsxRows(buf);
      rawRows=parsedX.rows;
      extra={rowNums:parsedX.rowNums,embeddedMap:parsedX.embeddedMap};
    }catch(_){
      return {error:L_BI.errRead||'تعذر قراءة ملف Excel (.xlsx). تأكد أن الملف غير محمي بكلمة مرور.',rows:[]};
    }
  }else if(fname.endsWith('.csv')||/text\/csv|application\/vnd\.ms-excel|text\/plain/.test(file.type||'')){
    const text=new TextDecoder('utf-8').decode(u8);
    rawRows=parseCsvRows(text);
  }else{
    return {error:L_BI.errType||'يرجى رفع ملف Excel (.xlsx) أو CSV (.csv) فقط.',rows:[]};
  }
  return validateBulkImportRows(rawRows,L_BI,extra);
}
