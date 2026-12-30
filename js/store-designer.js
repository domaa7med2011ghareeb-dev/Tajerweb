// مصمم المتاجر الذكي وعارض الواجهة السباعية الموحد لتاجر ويب
// يعتمد حصريًا على JSON المعتمد (الهوية، التخطيط، الخط، الألوان، النصوص، التصنيفات) بدون HTML/CSS مولد.

const TW_DESIGN_THEMES={
  'pizza-dining':{
    id:'pizza-dining',
    label:'مطعم وبيتزا',
    tplId:'restaurant',
    defaultLayout:'hero-bold',
    defaultFont:'cairo',
    bg:'#FCF8F3',
    surface:'#FFFFFF',
    heroBg:'linear-gradient(135deg,#27150E 0%,#451A03 55%,#7C2D12 100%)',
    heroFg:'#FFFDF8',
    fg:'#231711',
    muted:'#6B5449',
    accent:'#C2410C',
    accentFg:'#FFFFFF',
    border:'#EBD8C8',
    cardRadius:'16px',
    btnRadius:'10px',
    defaultCats:['مارجريتا وكلاسيك','بيتزا مميزة','أطباق جانبية','مشروبات'],
    defaultTitle:'بيتزا طازجة من الفرن الحجري',
    defaultSub:'عجينة مخمرة ببطء مع جبنة طبيعية وصلصة إيطالية أصلية تصلك ساخنة.',
    samples:[
      {name:'بيتزا مارجريتا كلاسيك',category:'مارجريتا وكلاسيك',price:145},
      {name:'بيتزا بيبروني مدخن',category:'بيتزا مميزة',price:185},
      {name:'بيتزا فور تشيز',category:'مارجريتا وكلاسيك',price:175},
      {name:'خبز بالثوم والجبن',category:'أطباق جانبية',price:75}
    ]
  },
  'perfume-luxury':{
    id:'perfume-luxury',
    label:'عطور وبخور فاخر',
    tplId:'salon',
    defaultLayout:'hero-centered',
    defaultFont:'amiri',
    bg:'#F7F4EE',
    surface:'#FFFDF9',
    heroBg:'linear-gradient(160deg,#11100E 0%,#1E1B16 60%,#2E261A 100%)',
    heroFg:'#F7F1E3',
    fg:'#191612',
    muted:'#665D4E',
    accent:'#9A7B2C',
    accentFg:'#FFFFFF',
    border:'#DFD5BE',
    cardRadius:'6px',
    btnRadius:'4px',
    defaultCats:['عود وشرقي','زهور وفانيليا','مسك وعنبر','هدايا ومجموعات'],
    defaultTitle:'توقيع عطري يدوم طويلاً',
    defaultSub:'توليفات عود ومسك وزهور منتقاة بثبات عالٍ وأناقة هادئة لكل مناسبة.',
    samples:[
      {name:'عود ملكي مركز',category:'عود وشرقي',price:650},
      {name:'مسك أبيض صافي',category:'مسك وعنبر',price:380},
      {name:'عطر زهور الليل',category:'زهور وفانيليا',price:520},
      {name:'بوكس التميز العطري',category:'هدايا ومجموعات',price:950}
    ]
  },
  'fashion-editorial':{
    id:'fashion-editorial',
    label:'ملابس وأزياء',
    tplId:'store',
    defaultLayout:'hero-editorial',
    defaultFont:'almarai',
    bg:'#FAF8FA',
    surface:'#FFFFFF',
    heroBg:'linear-gradient(135deg,#F3E6EC 0%,#FBF6F8 55%,#EFE3E8 100%)',
    heroFg:'#24131B',
    fg:'#1F1319',
    muted:'#68525C',
    accent:'#881337',
    accentFg:'#FFFFFF',
    border:'#E9DCE2',
    cardRadius:'2px',
    btnRadius:'999px',
    defaultCats:['كاجوال يومي','كلاسيك ومناسبات','حقائب وأحذية','إكسسوارات'],
    defaultTitle:'أناقة يومية بخامات مختارة',
    defaultSub:'قصّات عصرية مريحة وألوان متناغمة تناسب إطلالتك اليومية والرسمية.',
    samples:[
      {name:'قميص كتان طبيعي',category:'كاجوال يومي',price:480},
      {name:'بليزر عملي بقصة مريحة',category:'كلاسيك ومناسبات',price:1150},
      {name:'تيشيرت قطن ممشط',category:'كاجوال يومي',price:290},
      {name:'حقيبة جلد يومية',category:'حقائب وأحذية',price:790}
    ]
  },
  'sweets-bakery':{
    id:'sweets-bakery',
    label:'حلويات ومخبوزات',
    tplId:'restaurant',
    defaultLayout:'hero-framed',
    defaultFont:'tajawal',
    bg:'#FDF8F2',
    surface:'#FFFFFF',
    heroBg:'linear-gradient(135deg,#F9E8D9 0%,#FDF4EC 65%,#F5DEC9 100%)',
    heroFg:'#2B180F',
    fg:'#2B180F',
    muted:'#735648',
    accent:'#9A4A28',
    accentFg:'#FFFFFF',
    border:'#EEDCCB',
    cardRadius:'22px',
    btnRadius:'999px',
    defaultCats:['تورت وكيك','حلويات شرقية','مخبوزات','بوكسات هدايا'],
    defaultTitle:'حلويات ومخبوزات بيتي طازجة',
    defaultSub:'تُخبز يوميًا بمكونات طبيعية وسمن بلدي لتصل إليك دافئة وشهيّة.',
    samples:[
      {name:'تورتة شوكولاتة بلجيكي',category:'تورت وكيك',price:420},
      {name:'بسبوسة باللوز البلدي',category:'حلويات شرقية',price:210},
      {name:'كرواسون زبدة فرنسي',category:'مخبوزات',price:85},
      {name:'بوكس الضيافة المشكل',category:'بوكسات هدايا',price:340}
    ]
  },
  'clinic-wellness':{
    id:'clinic-wellness',
    label:'عيادة وعناية',
    tplId:'clinic',
    defaultLayout:'hero-split',
    defaultFont:'ibm-plex',
    bg:'#F3FAF9',
    surface:'#FFFFFF',
    heroBg:'linear-gradient(135deg,#DCF2EE 0%,#F1FAF8 60%,#D3ECE8 100%)',
    heroFg:'#0E2826',
    fg:'#0E2826',
    muted:'#4A6865',
    accent:'#0F766E',
    accentFg:'#FFFFFF',
    border:'#C6E2DE',
    cardRadius:'12px',
    btnRadius:'8px',
    defaultCats:['العناية بالبشرة','العناية بالشعر','مستلزمات طبية','باقات العناية'],
    defaultTitle:'عناية متخصصة وموثوقة لراحتك',
    defaultSub:'منتجات وخدمات عناية صحية وتجميلية مختارة بمعايير واضحة وآمنة.',
    samples:[
      {name:'غسول لطيف للبشرة الحساسة',category:'العناية بالبشرة',price:260},
      {name:'سيروم ترطيب مركز',category:'العناية بالبشرة',price:410},
      {name:'زيت تقوية طبيعي',category:'العناية بالشعر',price:320},
      {name:'مجموعة العناية اليومية',category:'باقات العناية',price:690}
    ]
  },
  'modern-retail':{
    id:'modern-retail',
    label:'متجر عصري متنوع',
    tplId:'store',
    defaultLayout:'hero-minimal',
    defaultFont:'cairo',
    bg:'#F4F6FA',
    surface:'#FFFFFF',
    heroBg:'linear-gradient(135deg,#172554 0%,#1E3A8A 60%,#1D4ED8 100%)',
    heroFg:'#FFFFFF',
    fg:'#141B2D',
    muted:'#51607A',
    accent:'#1D4ED8',
    accentFg:'#FFFFFF',
    border:'#D6DFEE',
    cardRadius:'10px',
    btnRadius:'6px',
    defaultCats:['الأكثر طلبًا','وصل حديثًا','عروض التوفير','منتجات أساسية'],
    defaultTitle:'تشكيلة منتقاة بجودة مضمونة',
    defaultSub:'تسوق احتياجاتك بسهولة مع عرض واضح للأسعار وطلب مباشر عبر واتساب.',
    samples:[
      {name:'منتج عملي للاستخدام اليومي',category:'الأكثر طلبًا',price:250},
      {name:'طقم منزلي متكامل',category:'وصل حديثًا',price:540},
      {name:'إصدار خاص محدود',category:'عروض التوفير',price:390},
      {name:'ملحق إضافي عملي',category:'منتجات أساسية',price:140}
    ]
  }
};

const TW_FONT_OPTIONS=[
  {id:'cairo',label:'القاهرة (Cairo)',css:"'Cairo','Inter',sans-serif"},
  {id:'amiri',label:'أميري الكلاسيكي (Amiri)',css:"'Amiri','Cairo',serif"},
  {id:'tajawal',label:'تجول العصري (Tajawal)',css:"'Tajawal','Cairo',sans-serif"},
  {id:'almarai',label:'المراعي الأنيق (Almarai)',css:"'Almarai','Cairo',sans-serif"},
  {id:'ibm-plex',label:'آي بي إم المنظم (IBM Plex)',css:"'IBM Plex Sans Arabic','Cairo',sans-serif"}
];

const TW_COLOR_SWATCHES=['#C2410C','#9A7B2C','#881337','#9A4A28','#0F766E','#1D4ED8','#2F6F4E','#334155'];
const TW_INTRO_SWATCHES=['#000000','#111827','#1E3A8A','#3B0764','#7C2D12','#064E3B'];

const TW_ACTIVITY_SUGGESTIONS=[
  'بيتزا ومطاعم','عطور وبخور','ملابس وأزياء','حلويات ومخبوزات','عيادة وعناية','إلكترونيات وهدايا'
];

function canUseStoreDesigner(){
  if(typeof isAdminUser==='function'&&isAdminUser()) return true;
  if(!state.session||isAnonymousSession(state.session)) return false;
  const p=typeof getUserPlanId==='function'?getUserPlanId():String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  return p==='plus'||p==='pro';
}

function canUseProManualEditor(){
  if(typeof isAdminUser==='function'&&isAdminUser()) return true;
  if(!state.session||isAnonymousSession(state.session)) return false;
  const p=typeof getUserPlanId==='function'?getUserPlanId():String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  return p==='pro';
}

function ensureManualEditsObj(spec){
  if(!spec||typeof spec!=='object') return {deleted_texts:[],text_overrides:{},custom_blocks:[],saved:false};
  const me=(spec.manual_edits&&typeof spec.manual_edits==='object'&&!Array.isArray(spec.manual_edits))?spec.manual_edits:{};
  return {
    deleted_texts:Array.isArray(me.deleted_texts)?me.deleted_texts.map(x=>String(x||'').trim()).filter(Boolean):[],
    text_overrides:(me.text_overrides&&typeof me.text_overrides==='object'&&!Array.isArray(me.text_overrides))?{...me.text_overrides}:{},
    custom_blocks:Array.isArray(me.custom_blocks)?me.custom_blocks.filter(b=>b&&typeof b==='object'&&b.id).map(b=>({
      id:String(b.id),
      slot:['before_hero','after_hero','before_products','after_products','before_footer'].includes(b.slot)?b.slot:'after_hero',
      text:cleanPlainDesignerText(b.text,400),
      align:b.align==='start'?'start':'center',
      tone:b.tone==='accent'?'accent':'card'
    })):[],
    saved:Boolean(me.saved)
  };
}

const TW_INTRO_MEDIA_MAX=50*1024*1024;
const TW_INTRO_MEDIA_MIME={'video/mp4':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};

function safeIntroMediaUrl(u,allowBlob){
  const s=String(u||'').trim();
  if(!s) return '';
  if(allowBlob&&/^blob:https?:\/\//i.test(s)) return s;
  const su=safeUrl(s);
  return /^https:\/\//i.test(su)?su:'';
}

function cleanIntroMediaSpec(m,allowBlob){
  if(!m||typeof m!=='object') return null;
  const url=safeIntroMediaUrl(m.previewUrl||m.url,allowBlob);
  if(!url) return null;
  const type=m.type==='video'?'video':'image';
  return {type,url};
}

function renderIntroMediaPickerHtml(mediaObj){
  const m=mediaObj&&typeof mediaObj==='object'?mediaObj:{};
  const err=m.error?`<p class="err" style="margin:0">${esc(m.error)}</p>`:'';
  const hasMedia=Boolean(m.previewUrl||m.url);
  const labelTxt=hasMedia?(m.type==='video'?'✓ فيديو الدخلة جاهز (تغيير)':'✓ صورة الدخلة جاهزة (تغيير)'):'🎬 دخلة بمزاجك (رفع فيديو MP4/WebM أو صورة)';
  return `<div class="tw-wiz-intro-media stack">
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
      <label class="btn ghost sm tw-wiz-file-lbl">
        <span>${esc(labelTxt)}</span>
        <input type="file" accept="video/mp4,video/webm,image/jpeg,image/png,image/webp" data-wiz-intro-media="1" hidden>
      </label>
      ${hasMedia?`<button type="button" class="btn ghost sm" data-act="wizClearIntroMedia">× إزالة الوسائط</button>`:''}
    </div>
    <span class="note">فيديو (MP4/WebM) أو صورة — الحد الأقصى 50MB (حد خطة الاستضافة الحالي).</span>
    ${err}
  </div>`;
}

async function handleWizIntroMediaSelect(input){
  const w=getWizardState();
  const file=input&&input.files&&input.files[0];
  if(!file) return;
  const type=String(file.type||'').toLowerCase();
  const fname=String(file.name||'').toLowerCase();
  let ext=TW_INTRO_MEDIA_MIME[type]||'';
  if(!ext){
    if(/\.mp4$/i.test(fname)) ext='mp4';
    else if(/\.webm$/i.test(fname)) ext='webm';
    else if(/\.jpe?g$/i.test(fname)) ext='jpg';
    else if(/\.png$/i.test(fname)) ext='png';
    else if(/\.webp$/i.test(fname)) ext='webp';
  }
  if(!ext){
    w.form.intro_media={error:'الصيغ المدعومة فقط: فيديو MP4/WebM أو صورة JPG/PNG/WebP.'};
    if(input) input.value='';
    render();
    return;
  }
  if(file.size>TW_INTRO_MEDIA_MAX){
    w.form.intro_media={error:'الحجم أكبر من المسموح (الحد الأقصى 50 ميجابايت).'};
    if(input) input.value='';
    render();
    return;
  }
  const isVideo=ext==='mp4'||ext==='webm';
  const prevUrl=(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function')?URL.createObjectURL(file):'';
  const nextMedia={type:isVideo?'video':'image',ext,file,mime:type||(isVideo?`video/${ext}`:`image/${ext==='jpg'?'jpeg':ext}`),previewUrl:prevUrl,url:'',error:''};
  w.form.intro_media=nextMedia;
  w.form.intro_enabled=true;
  if(w.spec){
    pushWizardUndo();
    w.spec.intro_enabled=true;
    w.spec.intro_media={type:nextMedia.type,url:prevUrl};
    w.sfIntroDone=false;
  }
  render();
  if(w.active&&w.spec&&w.spec.intro_enabled) scheduleStorefrontIntroHide();
}

async function uploadWizardIntroMedia(storeId,mediaObj){
  if(!mediaObj) return null;
  if(mediaObj.file){
    if(!sb||!sb.storage||typeof sb.storage.from!=='function') throw new Error('تعذر الاتصال بخدمة تخزين الوسائط.');
    const ext=mediaObj.ext||(mediaObj.type==='video'?'mp4':'jpg');
    const rnd=typeof randomImgName==='function'?randomImgName(ext):`${Date.now().toString(36)}.${ext}`;
    const path=`${storeId}/intro-${rnd}`;
    const up=await sb.storage.from('store-intros').upload(path,mediaObj.file,{contentType:mediaObj.mime||mediaObj.file.type,upsert:false});
    if(up&&up.error) throw up.error;
    const pub=sb.storage.from('store-intros').getPublicUrl(path);
    const pubUrl=safeIntroMediaUrl(pub&&pub.data&&pub.data.publicUrl,false);
    if(!pubUrl) throw new Error('تعذر الحصول على رابط الوسائط.');
    return {type:mediaObj.type,url:pubUrl};
  }
  return cleanIntroMediaSpec(mediaObj,false);
}

const TW_HEX_RE=/^#[0-9a-fA-F]{6}$/;

function cleanGradientColors(arr){
  if(!Array.isArray(arr)) return [];
  return arr.map(c=>String(c||'').trim()).filter(c=>TW_HEX_RE.test(c)).slice(0,3);
}

function buildColorCssBg(solidHex,gradArr,fallback){
  const cleanGrad=cleanGradientColors(gradArr);
  if(cleanGrad.length>=2) return `linear-gradient(135deg,${cleanGrad.join(',')})`;
  const s=String(solidHex||'').trim();
  if(TW_HEX_RE.test(s)) return s;
  return fallback||'#C2410C';
}

function renderCustomColorPopover(kind,baseHex,gradArr){
  const g=cleanGradientColors(gradArr);
  const isGrad=g.length>=2;
  const c1=g[0]||(TW_HEX_RE.test(String(baseHex||''))?baseHex:'#C2410C');
  const c2=g[1]||'#F59E0B';
  const c3=g[2]||'';
  return `<div class="tw-color-custom-box stack" data-custom-color-box="${esc(kind)}">
    <div class="row" style="gap:6px">
      <button type="button" class="btn sm ${!isGrad?'':'ghost'}" data-act="wizSetColorMode" data-target="${esc(kind)}" data-mode="single">لون واحد</button>
      <button type="button" class="btn sm ${isGrad?'':'ghost'}" data-act="wizSetColorMode" data-target="${esc(kind)}" data-mode="gradient">تدرج (2–3 ألوان)</button>
    </div>
    <div class="tw-color-pickers row">
      <label class="tw-cp-item"><span>لون 1</span><input type="color" data-wiz-cp="${esc(kind)}" data-idx="0" value="${esc(c1)}"></label>
      ${isGrad?`<label class="tw-cp-item"><span>لون 2</span><input type="color" data-wiz-cp="${esc(kind)}" data-idx="1" value="${esc(c2)}"></label>`:''}
      ${isGrad?(c3
        ?`<label class="tw-cp-item"><span>لون 3</span><input type="color" data-wiz-cp="${esc(kind)}" data-idx="2" value="${esc(c3)}"><button type="button" class="btn ghost sm" data-act="wizToggleThirdColor" data-target="${esc(kind)}" aria-label="إزالة اللون الثالث">×</button></label>`
        :`<button type="button" class="btn ghost sm" data-act="wizToggleThirdColor" data-target="${esc(kind)}">+ لون 3</button>`):''}
      <span class="tw-cp-preview" style="background:${esc(buildColorCssBg(c1,isGrad?(c3?[c1,c2,c3]:[c1,c2]):[],c1))}" aria-hidden="true"></span>
    </div>
  </div>`;
}

function createEmptyWizardState(){
  return {
    active:false,
    loading:false,
    approving:false,
    dirty:false,
    confirmClose:false,
    targetStoreId:'',
    savedSpec:null,
    savedProductsSnapshot:null,
    error:'',
    notice:'',
    editOpen:false,
    manualMode:false,
    manualSavedNotice:'',
    customColorOpen:{},
    bulkImport:null,
    bulkImgs:[],
    bulkErr:'',
    bulkOk:'',
    editPrompt:'',
    needContactBar:false,
    excludeThemes:[],
    undoStack:[],
    spec:null,
    sfIntroDone:false,
    sfActiveCat:'الكل',
    sfCartOpen:false,
    sfCart:[],
    sfOrderDone:null,
    form:{
      name:'',
      activity:'',
      preferred_color:'',
      preferred_gradient:[],
      intro_enabled:false,
      intro_color:'#000000',
      intro_gradient:[],
      intro_media:null,
      slug:'',
      store_type:'shop',
      phone:'',
      whatsapp:'',
      products:[{tempId:'wp-1',dbId:'',name:'',price:'',file:null,previewUrl:'',imageError:''}]
    }
  };
}

function introContrastFg(hex){
  const m=String(hex||'').trim().match(/^#([0-9a-fA-F]{6})$/);
  if(!m) return '#FFFFFF';
  const r=parseInt(m[1].slice(0,2),16);
  const g=parseInt(m[1].slice(2,4),16);
  const b=parseInt(m[1].slice(4,6),16);
  const yiq=(r*299+g*587+b*114)/1000;
  return yiq>=150?'#111111':'#FFFFFF';
}

function getWizardState(){
  if(!state.wizard) state.wizard=createEmptyWizardState();
  return state.wizard;
}

function cleanPlainDesignerText(val,maxLen){
  return String(val==null?'':val)
    .replace(/<[^>]*>/g,' ')
    .replace(/[\uD800-\uDFFF\uFFFD]/g,'')
    .replace(/[\u200B-\u200D\uFEFF]/g,'')
    .replace(/\s+/g,' ')
    .trim()
    .slice(0,maxLen||80);
}

function buildCustomActivityCopy(activity){
  const clean=cleanPlainDesignerText(activity,60);
  const a=clean.toLowerCase();
  if(/إلكترون|موبايل|هاتف|لابتوب|كمبيوتر|أجهزة|سماعات|electronic|phone|tech|mobile/.test(a)){
    return {
      title:'أحدث الأجهزة والإكسسوارات بضمان حقيقي',
      sub:'تشكيلة مختارة من الإلكترونيات الأصلية وملحقاتها مع طلب سريع عبر واتساب.',
      cats:['هواتف وملحقات','سماعات وشواحن','أجهزة ذكية','عروض وباقات']
    };
  }
  if(/مكتب|كتب|أدوات مدرس|قرطاس|رسم|ورق|book|stationery|school/.test(a)){
    return {
      title:'كل مستلزمات القراءة والدراسة في مكان واحد',
      sub:'كتب وأدوات مكتبية ومدرسية بجودة عالية وأسعار مناسبة للجميع.',
      cats:['كتب وروايات','أدوات مدرسية','مستلزمات مكتبية','هدايا وأطقم']
    };
  }
  if(/سوبر|بقال|عطارة|توابل|عسل|تمور|سمن|مأكولات|grocery|honey|spice/.test(a)){
    return {
      title:`منتجات ${clean} طازجة ومختارة بعناية`,
      sub:`تشكيلة يومية من ${clean} بجودة مضمونة وتوصيل سريع لباب البيت.`,
      cats:['الأكثر طلبًا',`${clean} مميز`,'عروض التوفير','عبوات عائلية']
    };
  }
  if(/أثاث|ديكور|مفروش|ستائر|سجاد|منزل|مطبخ|decor|furniture|home/.test(a)){
    return {
      title:'لمسة دافئة وأنيقة لكل ركن في بيتك',
      sub:`تصميمات عملية من ${clean} تجمع بين المتانة والذوق الرفيع.`,
      cats:['غرف ومعيشة','ديكور وإضاءة','مفروشات','قطع مميزة']
    };
  }
  if(/هدايا|إكسسوار|ساعات|فضة|ذهب|مجوهرات|ورد|gift|watch|accessor|flower/.test(a)){
    return {
      title:'هدايا وإكسسوارات تصنع لحظات لا تُنسى',
      sub:`تغليف أنيق وقطع مختارة من ${clean} تناسب كل المناسبات.`,
      cats:['هدايا ومناسبات','إكسسوارات','أطقم فاخرة','وصل حديثًا']
    };
  }
  if(/رياض|جيم|لياقة|كورة|سباح|sport|gym|fitness/.test(a)){
    return {
      title:'تجهيزات رياضية لأداء أقوى كل يوم',
      sub:`ملابس ومستلزمات ${clean} بخامات مريحة وعملية.`,
      cats:['ملابس رياضية','معدات تمرين','مكملات وإكسسوار','عروض الباقات']
    };
  }
  if(/حيوان|قطط|كلاب|طيور|أليف|pet|vet/.test(a)){
    return {
      title:'رعاية متكاملة لصديقك الأليف',
      sub:`مستلزمات وطعام ${clean} المختارة بعناية وصحة مضمونة.`,
      cats:['طعام وتغذية','إكسسوارات وألعاب','عناية ونظافة','عروض شهرية']
    };
  }
  if(clean&&!/^تجارة عامة$/.test(clean)){
    return {
      title:`${clean} — جودة مختارة وتجربة طلب سهلة`,
      sub:`اكتشف أحدث منتجات ${clean} بأسعار واضحة وتواصل مباشر عبر واتساب.`,
      cats:['الأكثر طلبًا',`${clean} مميز`,'عروض وباقات','وصل حديثًا']
    };
  }
  return null;
}

const TW_LAYOUT_CYCLE=['hero-bold','hero-centered','hero-editorial','hero-framed','hero-split','hero-minimal'];
const TW_PALETTE_CYCLE=['#C2410C','#1D4ED8','#9A7B2C','#0F766E','#881337','#7C3AED','#2F6F4E','#B45309'];

function inferThemeFromActivityClient(activity,excludeThemes){
  const a=String(activity||'').toLowerCase();
  let best='modern-retail';
  if(/بيتزا|مطعم|أكل|برجر|شاورما|كافيه|كشري|مشويات|مأكولات|pizza|burger|food|restaurant/.test(a)) best='pizza-dining';
  else if(/عطر|عطور|عود|مسك|بخور|برفان|perfume|oud|fragrance/.test(a)) best='perfume-luxury';
  else if(/ملابس|فاشون|هدوم|أزياء|عبايات|طرح|أحذية|fashion|clothes|wear/.test(a)) best='fashion-editorial';
  else if(/حلويات|كيك|تورت|مخبز|كعك|بسكوت|sweet|cake|bakery/.test(a)) best='sweets-bakery';
  else if(/عيادة|طب|صحة|تجميل|صيدل|عناية|بشرة|clinic|skin|care|pharma/.test(a)) best='clinic-wellness';
  const excl=Array.isArray(excludeThemes)?excludeThemes:[];
  if(excl.includes(best)){
    const keys=Object.keys(TW_DESIGN_THEMES);
    const next=keys.find(k=>!excl.includes(k));
    if(next) return next;
  }
  return best;
}

function buildBuiltinDesignSpec(opts){
  const o=opts||{};
  const brand=sanitizeDisplayStoreName(cleanPlainDesignerText(o.name,80))||'متجري';
  const activity=cleanPlainDesignerText(o.activity,60)||'تجارة عامة';
  const excl=Array.isArray(o.excludeThemes)?o.excludeThemes:[];
  const themeId=TW_DESIGN_THEMES[o.forceTheme]?o.forceTheme:inferThemeFromActivityClient(activity,excl);
  const th=TW_DESIGN_THEMES[themeId]||TW_DESIGN_THEMES['modern-retail'];
  const customCopy=(themeId==='modern-retail')?buildCustomActivityCopy(activity):null;
  const prefColor=TW_HEX_RE.test(String(o.preferredColor||'').trim())?String(o.preferredColor).trim():th.accent;
  const prefGrad=cleanGradientColors(o.preferredGradient);
  const introEnabled=Boolean(o.introEnabled);
  const introColor=TW_HEX_RE.test(String(o.introColor||'').trim())?String(o.introColor).trim():'#000000';
  const introGrad=cleanGradientColors(o.introGradient);
  const userProducts=Array.isArray(o.products)?o.products.filter(p=>cleanPlainDesignerText(p&&p.name,60)):[];
  return {
    design_version:5,
    theme_id:th.id,
    layout_id:o.forceLayout||th.defaultLayout,
    font_id:o.forceFont||th.defaultFont,
    accent_color:o.forceAccent||prefColor,
    accent_gradient:prefGrad,
    intro_enabled:introEnabled,
    intro_color:introColor,
    intro_gradient:introGrad,
    intro_media:cleanIntroMediaSpec(o.introMedia,true),
    brand_name:brand,
    activity,
    texts:{
      hero_title:(customCopy&&customCopy.title)||th.defaultTitle,
      hero_subtitle:(customCopy&&customCopy.sub)||th.defaultSub,
      hero_cta:'تسوق الآن'
    },
    categories:(customCopy&&customCopy.cats)||th.defaultCats.slice(),
    sample_products:userProducts.length?[]:th.samples.map(s=>({...s,is_example:true}))
  };
}

function validateClientDesignSpec(raw,opts){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) return null;
  const serialized=JSON.stringify(raw);
  if(/<\s*(?:script|style|div|section|html|body|iframe|svg)\b|javascript:/i.test(serialized)) return null;
  const fb=buildBuiltinDesignSpec(opts);
  const excl=Array.isArray(opts&&opts.excludeThemes)?opts.excludeThemes:[];
  const themeId=(TW_DESIGN_THEMES[raw.theme_id]&&!excl.includes(raw.theme_id))?raw.theme_id:fb.theme_id;
  const th=TW_DESIGN_THEMES[themeId];
  const fontId=TW_FONT_OPTIONS.some(f=>f.id===raw.font_id)?raw.font_id:th.defaultFont;
  const layoutId=String(raw.layout_id||th.defaultLayout);
  const accent=TW_HEX_RE.test(String(raw.accent_color||'').trim())?String(raw.accent_color).trim():fb.accent_color;
  const accentGrad=cleanGradientColors(raw.accent_gradient);
  const introEnabled=(opts&&opts.introEnabled!==undefined)?Boolean(opts.introEnabled):Boolean(raw.intro_enabled);
  const rawIntroCol=String((opts&&opts.introColor)||raw.intro_color||'').trim();
  const introColor=TW_HEX_RE.test(rawIntroCol)?rawIntroCol:'#000000';
  const introGrad=cleanGradientColors((opts&&opts.introGradient!==undefined)?opts.introGradient:raw.intro_gradient);
  const texts=raw.texts&&typeof raw.texts==='object'?raw.texts:{};
  const title=cleanPlainDesignerText(texts.hero_title,70)||fb.texts.hero_title;
  const sub=cleanPlainDesignerText(texts.hero_subtitle,150)||fb.texts.hero_subtitle;
  const cta=cleanPlainDesignerText(texts.hero_cta,30)||'تسوق الآن';
  const cats=Array.isArray(raw.categories)?raw.categories.map(c=>cleanPlainDesignerText(c,32)).filter(Boolean).slice(0,6):[];
  const hasUserProducts=Boolean(opts&&Array.isArray(opts.products)&&opts.products.some(p=>cleanPlainDesignerText(p&&p.name,60)));
  let samples=[];
  if(!hasUserProducts&&Array.isArray(raw.sample_products)){
    samples=raw.sample_products.slice(0,4).map(p=>({
      name:cleanPlainDesignerText(p&&p.name,60),
      category:cleanPlainDesignerText(p&&p.category,32)||(cats[0]||th.defaultCats[0]),
      price:Math.max(10,Math.min(500000,Math.round(Number(p&&p.price)||150))),
      is_example:true
    })).filter(x=>x.name);
  }
  if(!hasUserProducts&&samples.length<4){
    const seen=new Set(samples.map(x=>x.name));
    for(const fbSample of th.samples){
      if(samples.length>=4) break;
      if(!seen.has(fbSample.name)){
        samples.push({...fbSample,is_example:true});
        seen.add(fbSample.name);
      }
    }
  }
  return {
    design_version:5,
    theme_id:themeId,
    layout_id:layoutId,
    font_id:fontId,
    accent_color:accent,
    accent_gradient:accentGrad,
    intro_enabled:introEnabled,
    intro_color:introColor,
    intro_gradient:introGrad,
    intro_media:cleanIntroMediaSpec((opts&&opts.introMedia!==undefined)?opts.introMedia:raw.intro_media,true),
    brand_name:fb.brand_name,
    activity:fb.activity,
    texts:{hero_title:title,hero_subtitle:sub,hero_cta:cta},
    categories:cats.length>=2?cats:th.defaultCats.slice(),
    sample_products:samples,
    manual_edits:ensureManualEditsObj(raw)
  };
}

function extractStoreDesignSpec(aiFiles){
  if(!Array.isArray(aiFiles)) return null;
  const specFile=aiFiles.find(f=>f&&f.path==='store-spec.json');
  if(!specFile||!specFile.content) return null;
  try{
    const parsed=JSON.parse(specFile.content);
    if(parsed&&Number(parsed.design_version)===5) return parsed;
  }catch(_){}
  return null;
}

function sfVectorArtworkSvg(themeId){
  if(themeId==='pizza-dining'){
    return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
      <circle cx="60" cy="70" r="42" fill="none" stroke="currentColor" stroke-width="2" stroke-opacity=".28"/>
      <path d="M60 22 L98 96 A44 44 0 0 1 22 96 Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="55" cy="64" r="6" fill="currentColor" fill-opacity=".45"/>
      <circle cx="70" cy="80" r="5" fill="currentColor" fill-opacity=".45"/>
      <circle cx="48" cy="84" r="4.5" fill="currentColor" fill-opacity=".35"/>
      <path d="M26 95 Q60 112 94 95" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    </svg>`;
  }
  if(themeId==='perfume-luxury'){
    return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
      <rect x="46" y="20" width="28" height="16" rx="3" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.8"/>
      <rect x="52" y="36" width="16" height="10" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <rect x="30" y="46" width="60" height="70" rx="10" fill="currentColor" fill-opacity=".09" stroke="currentColor" stroke-width="2"/>
      <rect x="41" y="62" width="38" height="36" rx="4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-opacity=".6"/>
      <line x1="48" y1="80" x2="72" y2="80" stroke="currentColor" stroke-width="1.4" stroke-opacity=".6"/>
    </svg>`;
  }
  if(themeId==='fashion-editorial'){
    return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
      <path d="M60 22 C65 22 68 25 68 29 C68 33 64 36 60 38 L60 44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M60 44 L22 66 L32 76 L42 70 L42 114 L78 114 L78 70 L88 76 L98 66 Z" fill="currentColor" fill-opacity=".11" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      <path d="M49 49 Q60 60 71 49" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity=".5"/>
    </svg>`;
  }
  if(themeId==='sweets-bakery'){
    return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
      <path d="M26 78 C26 48 94 48 94 78 Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="2"/>
      <circle cx="60" cy="40" r="6" fill="currentColor" fill-opacity=".4"/>
      <rect x="20" y="78" width="80" height="20" rx="6" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2"/>
      <line x1="16" y1="106" x2="104" y2="106" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`;
  }
  if(themeId==='clinic-wellness'){
    return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
      <rect x="44" y="24" width="32" height="14" rx="4" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.8"/>
      <rect x="34" y="38" width="52" height="76" rx="14" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="2"/>
      <line x1="60" y1="62" x2="60" y2="90" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      <line x1="46" y1="76" x2="74" y2="76" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 120 140" class="tw-sf-art" aria-hidden="true">
    <polygon points="60,24 96,44 96,94 60,114 24,94 24,44" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="24,44 60,64 96,44" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <line x1="60" y1="64" x2="60" y2="114" stroke="currentColor" stroke-width="1.8"/>
  </svg>`;
}

let twSfIntroTimer=null;
function scheduleStorefrontIntroHide(){
  if(twSfIntroTimer) clearTimeout(twSfIntroTimer);
  const introEl=document.getElementById('twSfIntro');
  if(!introEl||introEl.classList.contains('is-done')) return;
  const vid=introEl.querySelector('video.tw-sf-intro-media');
  const isImg=Boolean(introEl.querySelector('img.tw-sf-intro-media'));
  const hideNow=()=>{
    const el=document.getElementById('twSfIntro');
    if(el){
      const v=el.querySelector('video.tw-sf-intro-media');
      if(v){try{v.pause();}catch(_){}}
      el.classList.add('is-done');
    }
    const w=getWizardState();
    w.sfIntroDone=true;
    if(state.storeView) state.storeView.sfIntroDone=true;
  };
  if(vid){
    return;
  }
  twSfIntroTimer=setTimeout(hideNow,isImg?3000:2500);
}

function startStorefrontVideoIntro(){
  const introEl=document.getElementById('twSfIntro');
  if(!introEl) return;
  const gate=introEl.querySelector('.tw-sf-intro-gate');
  if(gate) gate.hidden=true;
  const vid=introEl.querySelector('video.tw-sf-intro-media');
  const blurVid=introEl.querySelector('video.tw-sf-intro-blur');
  if(!vid) return;
  const hideNow=()=>{
    const el=document.getElementById('twSfIntro');
    if(el) el.classList.add('is-done');
    const w=getWizardState();
    w.sfIntroDone=true;
    if(state.storeView) state.storeView.sfIntroDone=true;
  };
  vid.addEventListener('ended',hideNow,{once:true});
  vid.addEventListener('error',hideNow,{once:true});
  try{
    vid.muted=false;
    vid.volume=1;
    vid.currentTime=0;
    const p=vid.play();
    if(p&&typeof p.catch==='function') p.catch(()=>{});
  }catch(_){}
  if(blurVid){
    try{blurVid.currentTime=0;const bp=blurVid.play();if(bp&&typeof bp.catch==='function')bp.catch(()=>{});}catch(_){}
  }
}

function skipStorefrontIntroNow(){
  if(twSfIntroTimer) clearTimeout(twSfIntroTimer);
  const el=document.getElementById('twSfIntro');
  if(el){
    const vid=el.querySelector('video.tw-sf-intro-media');
    const blurVid=el.querySelector('video.tw-sf-intro-blur');
    if(vid){try{vid.pause();}catch(_){}}
    if(blurVid){try{blurVid.pause();}catch(_){}}
    el.classList.add('is-done');
  }
  const w=getWizardState();
  w.sfIntroDone=true;
  if(state.storeView) state.storeView.sfIntroDone=true;
}

function getDesignedStoreItems(isPreview,dbProducts,spec){
  const w=getWizardState();
  const th=TW_DESIGN_THEMES[spec.theme_id]||TW_DESIGN_THEMES['modern-retail'];
  const cats=Array.isArray(spec.categories)&&spec.categories.length?spec.categories:th.defaultCats;
  if(isPreview){
    const userProds=(w.form.products||[])
      .map((p,idx)=>({
        id:'wp-'+idx,
        name:cleanPlainDesignerText(p.name,60),
        price:Math.max(0,Number(p.price)||0),
        category:cleanPlainDesignerText(p.category,32)||cats[idx%cats.length],
        image:p.previewUrl||'',
        is_example:false,
        stock:25
      }))
      .filter(p=>p.name);
    if(userProds.length) return userProds;
    return (spec.sample_products||th.samples).map((sp,idx)=>({
      id:'sample-'+idx,
      name:cleanPlainDesignerText(sp.name,60),
      price:Number(sp.price)||150,
      category:cleanPlainDesignerText(sp.category,32)||cats[0],
      image:'',
      is_example:true,
      stock:25
    }));
  }
  const realProds=Array.isArray(dbProducts)?dbProducts:[];
  if(realProds.length){
    return realProds.map((p,idx)=>({
      id:String(p.id),
      name:cleanPlainDesignerText(p.name,80),
      price:Number(p.sell_price)||0,
      description:cleanPlainDesignerText(p.description,120),
      category:cleanPlainDesignerText(p.category,32)||cats[idx%cats.length],
      image:p.image_url&&safeUrl(p.image_url)!=='#'?safeUrl(p.image_url):'',
      is_example:false,
      stock:Number(p.stock)||0
    }));
  }
  return (spec.sample_products||th.samples).map((sp,idx)=>({
    id:'sample-'+idx,
    name:cleanPlainDesignerText(sp.name,60),
    price:Number(sp.price)||150,
    category:cleanPlainDesignerText(sp.category,32)||cats[0],
    image:'',
    is_example:true,
    stock:0
  }));
}

function renderDesignedGridHtml(isPreview,items,activeCat,themeId){
  const shownItems=activeCat==='الكل'?items:items.filter(it=>it.category===activeCat);
  const L=(typeof T!=='undefined'&&T[state.lang])||{};
  const cartArr=isPreview?(getWizardState().sfCart||[]):(state.cart||[]);
  return `<div class="tw-sf-grid">
      ${shownItems.length?shownItems.map(it=>{
        const imgBox=it.image
          ?`<img class="tw-sf-card-img" src="${esc(it.image)}" alt="${esc(it.name)}" loading="lazy" decoding="async">`
          :`<div class="tw-sf-card-art">${sfVectorArtworkSvg(themeId)}</div>`;
        const exampleBadge=it.is_example?`<span class="tw-sf-example-badge">مثال</span>`:'';
        const canAdd=isPreview||(!it.is_example&&it.stock>0);
        const inCart=canAdd&&cartArr.some(c=>String(c.id)===String(it.id));
        const btnTxt=it.is_example&&!isPreview?'منتج مثال':(canAdd?(inCart?(L.addedToCart||'تمت الإضافة للسلة ✓'):(L.addToCart||'أضف للسلة')):'غير متاح');
        return `<article class="tw-sf-card">
          <div class="tw-sf-media">
            ${imgBox}
            ${exampleBadge}
          </div>
          <div class="tw-sf-card-body">
            <span class="tw-sf-card-cat">${esc(it.category)}</span>
            <h3>${esc(it.name)}</h3>
            ${it.description?`<p class="tw-sf-card-desc">${esc(it.description)}</p>`:''}
            <div class="tw-sf-card-foot">
              <strong class="tw-sf-price">${fmt(it.price)}</strong>
              <button type="button" class="tw-sf-add-btn${inCart?' is-added':''}" data-act="${isPreview?'wizAddCart':'sfLiveAddCart'}" data-id="${esc(it.id)}" data-name="${esc(it.name)}" data-price="${Number(it.price)}" data-can-add="${canAdd?'1':'0'}" ${canAdd&&!inCart?'':'disabled'}>${esc(btnTxt)}</button>
            </div>
          </div>
        </article>`;
      }).join(''):`<p class="tw-sf-empty-cat">لا توجد منتجات في هذا القسم حاليًا.</p>`}
    </div>`;
}

function renderDesignedCartListHtml(isPreview,cartItems,cartSum){
  return (cartItems&&cartItems.length)
    ?`<ul class="tw-sf-cart-list">${cartItems.map(it=>`<li class="tw-sf-cart-item">
        <div class="tw-sf-cart-info">
          <strong>${esc(it.name)}</strong>
          <span>${fmt(Number(it.sell_price)*Number(it.qty))}</span>
        </div>
        <div class="tw-sf-qty">
          <button type="button" class="btn ghost sm" data-act="${isPreview?'wizCartDec':'sfCartDec'}" data-id="${esc(it.id)}">-</button>
          <strong>${Number(it.qty)}</strong>
          <button type="button" class="btn ghost sm" data-act="${isPreview?'wizCartInc':'sfCartInc'}" data-id="${esc(it.id)}">+</button>
          <button type="button" class="btn ghost sm" data-act="${isPreview?'wizCartDel':'sfCartDel'}" data-id="${esc(it.id)}">×</button>
        </div>
      </li>`).join('')}</ul>
      <div class="tw-sf-cart-total"><span>الإجمالي</span><strong>${fmt(cartSum)}</strong></div>`
    :`<p class="tw-sf-cart-empty">السلة فارغة — أضف منتجات لبدء الطلب.</p>`;
}

function updateDesignedCategoryUi(isPreview,nextCat){
  const w=getWizardState();
  const cleanCat=String(nextCat||'الكل');
  if(isPreview){
    w.sfActiveCat=cleanCat;
  }else if(state.storeView){
    state.storeView.sfActiveCat=cleanCat;
  }
  const nav=document.querySelector('.tw-sf-cats');
  if(nav){
    nav.querySelectorAll('.tw-sf-cat').forEach(btn=>{
      btn.classList.toggle('is-active',String(btn.dataset.cat||'')===cleanCat);
    });
  }
  const gridSec=document.getElementById('twSfProducts');
  const spec=isPreview?w.spec:(state.storeView&&typeof extractStoreDesignSpec==='function'?extractStoreDesignSpec(state.storeView.aiFiles):null);
  if(gridSec&&spec){
    const dbProds=isPreview?[]:(state.storeView&&Array.isArray(state.storeView.products)?state.storeView.products:[]);
    const items=getDesignedStoreItems(isPreview,dbProds,spec);
    gridSec.innerHTML=renderDesignedGridHtml(isPreview,items,cleanCat,spec.theme_id);
  }
}

function updateDesignedCartUi(isPreview,shakeCart){
  const w=getWizardState();
  const cartOpen=isPreview?Boolean(w.sfCartOpen):Boolean(state.storeView&&state.storeView.sfCartOpen);
  const cartItems=isPreview?w.sfCart:state.cart;
  const cartCount=(cartItems||[]).reduce((sum,it)=>sum+Number(it.qty||0),0);
  const cartSum=cartTotal(cartItems||[]);
  const L=(typeof T!=='undefined'&&T[state.lang])||{};

  const countEl=document.querySelector('.tw-sf-cart-count');
  if(countEl) countEl.textContent=String(cartCount);
  const cartBtn=document.querySelector('.tw-sf-cart-btn');
  if(cartBtn){
    cartBtn.setAttribute('aria-expanded',cartOpen?'true':'false');
    if(shakeCart){
      cartBtn.classList.remove('is-shaking');
      void cartBtn.offsetWidth;
      cartBtn.classList.add('is-shaking');
    }
  }
  const inCartIds=new Set((cartItems||[]).map(c=>String(c.id)));
  document.querySelectorAll('.tw-sf-add-btn[data-can-add="1"]').forEach(btn=>{
    const added=inCartIds.has(String(btn.dataset.id||''));
    btn.disabled=added;
    btn.classList.toggle('is-added',added);
    btn.textContent=added?(L.addedToCart||'تمت الإضافة للسلة ✓'):(L.addToCart||'أضف للسلة');
  });

  const backdrop=document.querySelector('.tw-sf-backdrop');
  if(backdrop){
    backdrop.classList.toggle('is-open',cartOpen);
    backdrop.hidden=!cartOpen;
  }
  const drawer=document.querySelector('.tw-sf-drawer');
  if(drawer){
    drawer.classList.toggle('is-open',cartOpen);
    if(cartOpen) drawer.removeAttribute('aria-hidden');
    else drawer.setAttribute('aria-hidden','true');
  }
  const wrap=document.querySelector('.tw-sf-cart-wrap');
  if(wrap){
    wrap.innerHTML=renderDesignedCartListHtml(isPreview,cartItems,cartSum);
  }
  const submitBtn=document.querySelector('.tw-sf-checkout button[type="submit"]');
  if(submitBtn) submitBtn.disabled=!(cartItems&&cartItems.length);
}

function renderDesignedStorefrontView(store,dbProducts,spec,opts){
  const o=opts||{};
  const isPreview=o.mode==='preview';
  const th=TW_DESIGN_THEMES[spec.theme_id]||TW_DESIGN_THEMES['modern-retail'];
  const fontOpt=TW_FONT_OPTIONS.find(f=>f.id===spec.font_id)||TW_FONT_OPTIONS[0];
  const accent=/^#[0-9a-fA-F]{6}$/.test(String(spec.accent_color||''))?spec.accent_color:th.accent;
  const brandName=sanitizeDisplayStoreName(spec.brand_name||(store&&store.name)||'متجري');
  const cats=Array.isArray(spec.categories)&&spec.categories.length?spec.categories:th.defaultCats;

  const w=getWizardState();
  const activeCat=isPreview?(w.sfActiveCat||'الكل'):((state.storeView&&state.storeView.sfActiveCat)||'الكل');
  const introDone=isPreview?Boolean(w.sfIntroDone):Boolean(state.storeView&&state.storeView.sfIntroDone);
  const cartOpen=isPreview?Boolean(w.sfCartOpen):Boolean(state.storeView&&state.storeView.sfCartOpen);

  // تحديد المنتجات: منتجات العميل أولاً بدون وسم "مثال"، وفي غيابها أمثلة موسومة بـ "مثال"
  const items=getDesignedStoreItems(isPreview,dbProducts,spec);
  const cartItems=isPreview?w.sfCart:state.cart;
  const cartCount=(cartItems||[]).reduce((sum,it)=>sum+Number(it.qty||0),0);
  const cartSum=cartTotal(cartItems||[]);
  const me=ensureManualEditsObj(spec);
  const delSet=new Set(me.deleted_texts);
  const getManualTxt=(key,fallbackVal)=>{
    if(delSet.has(key)) return '';
    if(Object.prototype.hasOwnProperty.call(me.text_overrides,key)){
      return cleanPlainDesignerText(me.text_overrides[key],300);
    }
    return fallbackVal;
  };
  const showManualSlots=Boolean(isPreview&&w.manualMode&&canUseProManualEditor());
  const P=(T[state.lang]&&T[state.lang].plansUi)||{};
  const renderSlotBlocks=slotName=>{
    const blocks=me.custom_blocks.filter(b=>b.slot===slotName&&b.text);
    const blocksHtml=blocks.map(b=>`<div class="tw-sf-custom-block tw-sf-cb-${esc(b.tone)} tw-sf-cb-${esc(b.align)}" data-cb-id="${esc(b.id)}">
      <p>${esc(b.text)}</p>
      ${showManualSlots?`<div class="tw-sf-cb-tools">
        <button type="button" class="btn ghost sm" data-act="wizManualFocusBlock" data-id="${esc(b.id)}">✏️</button>
        <button type="button" class="btn ghost sm" data-act="wizManualDelBlock" data-id="${esc(b.id)}" aria-label="${esc(P.manualDelBlockBtn||'حذف')}">×</button>
      </div>`:''}
    </div>`).join('');
    const addBtnHtml=showManualSlots
      ?`<div class="tw-sf-slot-add"><button type="button" class="btn ghost sm tw-sf-add-slot-btn" data-act="wizManualAddBlock" data-slot="${esc(slotName)}">${esc(P.manualAddTextBtn||'+ إضافة نص هنا')}</button></div>`
      :'';
    return (blocksHtml||addBtnHtml)?`<div class="tw-sf-slot" data-slot="${esc(slotName)}">${blocksHtml}${addBtnHtml}</div>`:'';
  };

  const accentBgCss=buildColorCssBg(accent,spec.accent_gradient,accent);
  const hasAccentGrad=cleanGradientColors(spec.accent_gradient).length>=2;
  const introSolid=TW_HEX_RE.test(String(spec.intro_color||''))?spec.intro_color:'#000000';
  const introGrad=cleanGradientColors(spec.intro_gradient);
  const introBgCss=buildColorCssBg(introSolid,introGrad,introSolid);
  const baseIntroHex=introGrad[0]||introSolid;
  const introIsLight=introContrastFg(baseIntroHex)==='#111111';
  const enterBg=introIsLight?'#0F172A':'#FFFFFF';
  const enterFg=introIsLight?'#FFFFFF':'#0F172A';
  const enterBorder=TW_HEX_RE.test(String(accent||''))?accent:(introIsLight?'#FFFFFF':'#0F172A');

  const rootStyle=[
    `--sf-bg:${th.bg}`,
    `--sf-surface:${th.surface}`,
    `--sf-fg:${th.fg}`,
    `--sf-muted:${th.muted}`,
    `--sf-accent:${accent}`,
    `--sf-accent-bg:${accentBgCss}`,
    `--sf-accent-fg:${th.accentFg}`,
    `--sf-border:${th.border}`,
    `--sf-hero-bg:${hasAccentGrad?accentBgCss:th.heroBg}`,
    `--sf-hero-fg:${hasAccentGrad?'#FFFFFF':th.heroFg}`,
    `--sf-font:${fontOpt.css}`,
    `--sf-card-r:${th.cardRadius}`,
    `--sf-btn-r:${th.btnRadius}`,
    `--sf-intro-bg:${introBgCss}`,
    `--sf-intro-fg:${introContrastFg(baseIntroHex)}`,
    `--sf-enter-bg:${enterBg}`,
    `--sf-enter-fg:${enterFg}`,
    `--sf-enter-border:${enterBorder}`
  ].join(';');

  const introEnabled=Boolean(spec.intro_enabled);
  const introMedia=cleanIntroMediaSpec(isPreview?(w.form&&w.form.intro_media?w.form.intro_media:spec.intro_media):spec.intro_media,isPreview);
  const introClass=`tw-sf-intro${isPreview?' is-preview':''}${introDone?' is-done':''}${introMedia?' has-media':''}`;

  // 1) افتتاحية 2.5 ثانية على اللون المختار، أو 10 ثوانٍ للصورة، أو شاشة "ادخل المتجر" للفيديو بصوته الأصلي
  const isVideoIntro=Boolean(introMedia&&introMedia.type==='video');
  const introContentHtml=introMedia
    ?(isVideoIntro
      ?`<video class="tw-sf-intro-blur" src="${esc(introMedia.url)}" muted loop playsinline aria-hidden="true"></video>
        <video class="tw-sf-intro-media" src="${esc(introMedia.url)}" playsinline preload="auto"></video>
        <div class="tw-sf-intro-gate">
          <button type="button" class="tw-sf-enter-btn" data-act="${isPreview?'wizEnterStoreVideo':'sfEnterStoreVideo'}">ادخل المتجر</button>
        </div>`
      :`<img class="tw-sf-intro-blur" src="${esc(introMedia.url)}" alt="" aria-hidden="true">
        <div class="tw-sf-intro-img-stage">
          <img class="tw-sf-intro-media is-img-float" src="${esc(introMedia.url)}" alt="${esc(brandName)}">
          <div class="tw-sf-intro-shadow" aria-hidden="true"></div>
        </div>`)
    :`<div class="tw-sf-intro-inner">
        <div class="tw-sf-handwriting">${esc(brandName)}</div>
        <div class="tw-sf-intro-line" aria-hidden="true"></div>
      </div>`;
  const introHtml=introEnabled
    ?`<div id="twSfIntro" class="${introClass}" role="dialog" aria-modal="true" aria-label="${esc(brandName)}"${introDone?' hidden':''}>
      ${introContentHtml}
      <button type="button" class="tw-sf-skip" data-act="${isPreview?'wizSkipIntro':'sfSkipIntro'}">${isVideoIntro?'تخطي المقدمة':'تخطي'}</button>
    </div>`
    :'';

  // 2) هيدر ثابت: الشعار + الاسم والسلة
  const rawLogo=store&&store.logo_url?(typeof safeImgPreview==='function'?safeImgPreview(store.logo_url):(safeUrl(store.logo_url)!=='#'?safeUrl(store.logo_url):'')):'';
  const headerLogoHtml=rawLogo?`<img class="tw-sf-header-logo" src="${esc(rawLogo)}" alt="${esc(brandName)}" width="40" height="40">`:'';
  const shownBrand=getManualTxt('brand_name',brandName);
  const headerHtml=`<header class="tw-sf-header">
    <div class="tw-sf-brand-wrap">
      ${headerLogoHtml}
      ${shownBrand?`<div class="tw-sf-brand">${esc(shownBrand)}</div>`:''}
    </div>
    <button type="button" class="tw-sf-cart-btn" data-act="${isPreview?'wizToggleCart':'sfToggleCart'}" aria-expanded="${cartOpen?'true':'false'}">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 10.5a2 2 0 0 0 2 1.5h7.6a2 2 0 0 0 1.9-1.4L21 7H6"/></svg>
      <span>السلة</span>
      <span class="tw-sf-cart-count">${cartCount}</span>
    </button>
  </header>`;

  // 3) واجهة: عنوان كبير، جملة، زر "تسوق الآن"
  const shownPill=getManualTxt('activity_pill',spec.activity||th.label);
  const shownHeroTitle=getManualTxt('hero_title',(spec.texts&&spec.texts.hero_title)||th.defaultTitle);
  const shownHeroSub=getManualTxt('hero_subtitle',(spec.texts&&spec.texts.hero_subtitle)||th.defaultSub);
  const shownHeroCta=getManualTxt('hero_cta',(spec.texts&&spec.texts.hero_cta)||'تسوق الآن');
  const heroHtml=`<section class="tw-sf-hero" data-layout="${esc(spec.layout_id||th.defaultLayout)}">
    <div class="tw-sf-hero-copy">
      ${shownPill?`<span class="tw-sf-activity-pill">${esc(shownPill)}</span>`:''}
      ${shownHeroTitle?`<h1>${esc(shownHeroTitle)}</h1>`:''}
      ${shownHeroSub?`<p>${esc(shownHeroSub)}</p>`:''}
      ${shownHeroCta?`<div class="tw-sf-hero-actions">
        <button type="button" class="tw-sf-cta" data-act="sfScrollShop">${esc(shownHeroCta)}</button>
      </div>`:''}
    </div>
    <div class="tw-sf-hero-visual" aria-hidden="true">${sfVectorArtworkSvg(th.id)}</div>
  </section>`;

  // 4) فلترة بالأقسام (تجمع أقسام المنتجات الحقيقية مع أقسام التصميم تلقائيًا)
  const itemCats=items.map(it=>cleanPlainDesignerText(it.category,40)).filter(Boolean);
  const mergedCats=[];
  const seenCats=new Set();
  [...(Array.isArray(cats)?cats:[]),...itemCats].forEach(c=>{
    const clean=cleanPlainDesignerText(c,40);
    if(clean&&!seenCats.has(clean)){seenCats.add(clean);mergedCats.push(clean);}
  });
  const allCats=['الكل',...mergedCats];
  const shownProdHeading=getManualTxt('products_heading','');
  const catsHtml=`<nav class="tw-sf-cats" aria-label="الأقسام">
    ${allCats.map(c=>`<button type="button" class="tw-sf-cat${activeCat===c?' is-active':''}" data-act="${isPreview?'wizSelectCat':'sfSelectCat'}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
  </nav>`;

  // 5) كروت منتجات بصور 4:5 (عمودان على الموبايل و4 على اللاب)
  const gridHtml=`${shownProdHeading?`<h2 class="tw-sf-sec-title">${esc(shownProdHeading)}</h2>`:''}<section id="twSfProducts" class="tw-sf-products">${renderDesignedGridHtml(isPreview,items,activeCat,th.id)}</section>`;

  // 6) سلة جانبية + الطلب
  let drawerBodyHtml='';
  if(isPreview&&w.sfOrderDone){
    const ord=w.sfOrderDone;
    const waHref=storeWaUrl({name:brandName,whatsapp:w.form.whatsapp||w.form.phone||'201000000000'},ord);
    drawerBodyHtml=`<div class="tw-sf-order-ok">
      <div class="ok">✓</div>
      <h3>تم إرسال طلبك التجريبي</h3>
      <p class="note">${esc(brandName)} — رقم: <code dir="ltr">${esc(ord.orderId)}</code></p>
      <p class="banner">${esc((T[state.lang]&&T[state.lang].orderWaImportant)||'')}</p>
      <p class="tw-sf-price">${fmt(ord.total)}</p>
      <div class="stack">
        ${waHref?`<a class="tw-sf-cta" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">تأكيد عبر واتساب</a>`:''}
        <button type="button" class="tw-sf-secondary" data-act="wizResetPreviewOrder">طلب جديد</button>
      </div>
    </div>`;
  }else{
    const listHtml=renderDesignedCartListHtml(isPreview,cartItems,cartSum);

    const L=T[state.lang];
    const formName=isPreview?'wiz-preview-order':'place-store-order';
    const errId=isPreview?'wizOrderErr':'storeOrderErr';
    const checkoutForm=`<form data-form="${formName}" class="stack tw-sf-checkout" novalidate>
      <h3>إتمام الطلب</h3>
      <label><span class="lbl">${esc(L.custName)} *</span><input name="customer_name" minlength="2" maxlength="100" required></label>
      <label><span class="lbl">${esc(L.custPhone)} *</span><input name="customer_phone" type="tel" dir="ltr" maxlength="30" required></label>
      <label><span class="lbl">${esc(L.custAddress)} *</span><input name="address" minlength="5" maxlength="300" required></label>
      <p class="err" id="${errId}" aria-live="polite" hidden></p>
      <button type="submit" class="tw-sf-cta" ${cartItems&&cartItems.length?'':'disabled'}>${esc(L.placeOrderBtn)}</button>
    </form>`;
    drawerBodyHtml=`<div class="tw-sf-cart-wrap">${listHtml}</div>${checkoutForm}`;
  }

  const drawerHtml=`<div class="tw-sf-backdrop${cartOpen?' is-open':''}" data-act="${isPreview?'wizCloseCart':'sfCloseCart'}"${cartOpen?'':' hidden'}></div>
  <aside class="tw-sf-drawer${cartOpen?' is-open':''}" aria-label="السلة والطلب"${cartOpen?'':' aria-hidden="true"'}>
    <div class="tw-sf-drawer-head">
      <strong>السلة والطلب</strong>
      <button type="button" class="btn ghost sm" data-act="${isPreview?'wizCloseCart':'sfCloseCart'}" aria-label="إغلاق">×</button>
    </div>
    <div class="tw-sf-drawer-body">${drawerBodyHtml}</div>
  </aside>`;

  // 7) فوتر باسم المتجر + المدينة + المواعيد + حسابات التواصل
  const cityTxt=store&&store.city?String(store.city).trim():'';
  const hoursTxt=store&&store.working_hours?String(store.working_hours).trim():'';
  const baseDesc=store&&store.description?String(store.description).trim():'';
  const descTxt=getManualTxt('footer_desc',baseDesc);
  const socialItems=[
    {net:'instagram',lbl:'Instagram',val:store&&store.instagram},
    {net:'facebook',lbl:'Facebook',val:store&&store.facebook},
    {net:'tiktok',lbl:'TikTok',val:store&&store.tiktok}
  ].map(item=>{
    const href=typeof buildSocialUrl==='function'?buildSocialUrl(item.net,item.val):'';
    if(!href||href==='#') return '';
    const ico=typeof storeIconSvg==='function'?storeIconSvg(item.net):'';
    const handle=typeof normalizeSocialHandle==='function'?normalizeSocialHandle(item.val):String(item.val||'');
    return `<a class="tw-sf-social" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(item.lbl+': '+handle)}">${ico}<span>${esc(item.lbl)}</span></a>`;
  }).filter(Boolean).join('');
  const pinIco=typeof storeIconSvg==='function'?storeIconSvg('pin'):'';
  const clockIco=typeof storeIconSvg==='function'?storeIconSvg('clock'):'';

  const footerHtml=`<footer class="tw-sf-footer">
    <div class="tw-sf-footer-top">
      <div class="tw-sf-footer-brand">
        <strong>${esc(brandName)}</strong>
        ${descTxt?`<p class="tw-sf-footer-desc">${esc(descTxt)}</p>`:''}
        ${(cityTxt||hoursTxt)?`<div class="tw-sf-footer-facts">
          ${cityTxt?`<span class="tw-sf-footer-fact">${pinIco}<span>${esc(cityTxt)}</span></span>`:''}
          ${hoursTxt?`<span class="tw-sf-footer-fact">${clockIco}<span>${esc(hoursTxt)}</span></span>`:''}
        </div>`:''}
      </div>
      ${socialItems?`<div class="tw-sf-footer-socials">${socialItems}</div>`:''}
    </div>
    <div class="tw-sf-footer-bottom">
      <span>مدعوم بواسطة تاجر ويب</span>
    </div>
  </footer>`;

  return `<div class="tw-sf-root${isPreview?' is-preview':''}${showManualSlots?' is-manual-edit':''}" data-sf-theme="${esc(th.id)}" style="${esc(rootStyle)}">
    ${introHtml}
    ${headerHtml}
    <main ${isPreview?'':'id="mainContent" tabindex="-1" '}class="tw-sf-main">
      ${renderSlotBlocks('before_hero')}
      ${heroHtml}
      ${renderSlotBlocks('after_hero')}
      ${catsHtml}
      ${renderSlotBlocks('before_products')}
      ${gridHtml}
      ${renderSlotBlocks('after_products')}
    </main>
    ${renderSlotBlocks('before_footer')}
    ${footerHtml}
    ${drawerHtml}
  </div>`;
}

function pushWizardUndo(){
  const w=getWizardState();
  if(!w.spec) return;
  w.undoStack.push({
    spec:JSON.parse(JSON.stringify(w.spec)),
    products:w.form.products.map(p=>({...p}))
  });
  w.dirty=true;
  if(w.undoStack.length>25) w.undoStack.shift();
}

function undoWizardChange(){
  const w=getWizardState();
  if(!w.undoStack.length) return;
  const prev=w.undoStack.pop();
  w.spec=prev.spec;
  w.form.products=prev.products;
  w.form.name=prev.spec.brand_name||w.form.name;
  w.form.intro_enabled=Boolean(prev.spec.intro_enabled);
  w.form.intro_color=prev.spec.intro_color||'#000000';
  w.dirty=true;
  w.notice='تم التراجع عن آخر تعديل.';
  w.error='';
  render();
}

async function callStoreDesignerApi(payload){
  const twCfg=(typeof window!=='undefined'&&window.TW_CONFIG)?window.TW_CONFIG:{};
  if(!sb||!twCfg.SUPABASE_URL||!twCfg.SUPABASE_KEY) return null;
  let token='';
  try{
    const {data}=await sb.auth.getSession();
    token=data&&data.session?data.session.access_token:'';
  }catch(_){}
  if(!token) return null;
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),22000);
  try{
    const res=await fetch(`${twCfg.SUPABASE_URL}/functions/v1/store-designer`,{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'apikey':twCfg.SUPABASE_KEY,
        'Authorization':`Bearer ${token}`
      },
      body:JSON.stringify(payload),
      signal:ctrl.signal
    });
    if(!res.ok) return null;
    return await res.json();
  }catch(_){
    return null;
  }finally{
    clearTimeout(timer);
  }
}

function syncWizardFormInputs(formEl){
  const w=getWizardState();
  if(!formEl) return;
  const n=formEl.querySelector('input[name="name"]');
  const a=formEl.querySelector('input[name="activity"]');
  const c=formEl.querySelector('input[name="preferred_color"]');
  const s=formEl.querySelector('input[name="slug"]');
  const t=formEl.querySelector('select[name="store_type"]');
  const ph=formEl.querySelector('input[name="phone"]');
  const wa=formEl.querySelector('input[name="whatsapp"]');
  if(n) w.form.name=n.value;
  if(a) w.form.activity=a.value;
  if(c&&formEl.dataset.useColor==='1') w.form.preferred_color=c.value;
  const ic=formEl.querySelector('input[name="intro_color"]');
  const it=formEl.querySelector('input[data-wiz-intro-toggle="1"]');
  if(it) w.form.intro_enabled=Boolean(it.checked);
  if(ic) w.form.intro_color=ic.value||'#000000';
  if(s) w.form.slug=s.value;
  if(t) w.form.store_type=t.value;
  if(ph) w.form.phone=ph.value;
  if(wa) w.form.whatsapp=wa.value;
}

async function runWizardDesign(redesign){
  const w=getWizardState();
  if(!canUseStoreDesigner()){
    const P=(T[state.lang]&&T[state.lang].plansUi)||{};
    w.error=P.designLockedMsg||'ميزة صمّملي متجري متاحة ابتداءً من باقة تاجر بلس.';
    render();
    return;
  }
  const formEl=document.querySelector('form[data-form="create-store"]');
  if(formEl) syncWizardFormInputs(formEl);

  const brandName=sanitizeDisplayStoreName(cleanPlainDesignerText(w.form.name,80));
  const activity=cleanPlainDesignerText(w.form.activity,60)||cleanPlainDesignerText(w.spec&&w.spec.activity,60);
  if(!cleanPlainDesignerText(w.form.name,80)||cleanPlainDesignerText(w.form.name,80).length<2){
    w.error='اكتب اسم المتجر أولاً (حرفين على الأقل).';
    render();
    return;
  }
  if(!activity){
    w.error='اكتب نشاط المتجر (مثلاً: بيتزا، عطور، ملابس).';
    render();
    return;
  }

  if(!w.form.slug&&typeof slugify==='function'){
    const auto=slugify(brandName);
    if(STORE_SLUG_RE.test(auto)) w.form.slug=auto;
    else w.form.slug='store-'+Math.random().toString(36).slice(2,7);
  }

  let prevLayout='';
  let prevFont='';
  let prevAccent='';
  let redesignStep=0;
  if(redesign&&w.spec){
    pushWizardUndo();
    prevLayout=String(w.spec.layout_id||'');
    prevFont=String(w.spec.font_id||'');
    prevAccent=String(w.spec.accent_color||'');
    redesignStep=(Number(w.redesignStep)||0)+1;
    w.redesignStep=redesignStep;
  }else{
    w.redesignStep=0;
  }
  w.excludeThemes=[];

  w.loading=true;
  w.error='';
  w.notice='';
  w.active=true;
  w.dirty=true;
  w.confirmClose=false;
  w.sfIntroDone=!w.form.intro_enabled;
  w.sfActiveCat='الكل';
  w.sfCartOpen=false;
  w.sfOrderDone=null;
  render();

  const cleanProds=(w.form.products||[]).filter(p=>cleanPlainDesignerText(p.name,60)).map(p=>({
    name:cleanPlainDesignerText(p.name,60),
    price:Math.max(0,parseMoneyInput(p.price)||0)
  }));

  const opts={
    name:brandName,
    activity,
    preferredColor:w.form.preferred_color,
    preferredGradient:w.form.preferred_gradient,
    introEnabled:Boolean(w.form.intro_enabled),
    introColor:w.form.intro_color||'#000000',
    introGradient:w.form.intro_gradient,
    introMedia:w.form.intro_media||null,
    products:cleanProds,
    excludeThemes:w.excludeThemes
  };

  let spec=null;
  // محاولة الذكاء الاصطناعي (JSON فقط) مع إعادة محاولة مرة واحدة ثم قالب جاهز
  for(let attempt=1;attempt<=2;attempt++){
    const res=await callStoreDesignerApi({
      mode:'design',
      name:brandName,
      activity,
      preferred_color:w.form.preferred_color,
      products:cleanProds,
      exclude_themes:w.excludeThemes
    });
    if(res&&res.ok&&res.spec){
      spec=validateClientDesignSpec(res.spec,opts);
      if(spec) break;
    }
  }
  if(!spec){
    spec=buildBuiltinDesignSpec(opts);
  }
  if(redesign){
    const layIdx=TW_LAYOUT_CYCLE.indexOf(prevLayout);
    const nextLayout=TW_LAYOUT_CYCLE[(layIdx>=0?layIdx+1:redesignStep)%TW_LAYOUT_CYCLE.length];
    const fontIdx=TW_FONT_OPTIONS.findIndex(f=>f.id===prevFont);
    const nextFont=TW_FONT_OPTIONS[(fontIdx>=0?fontIdx+1:redesignStep)%TW_FONT_OPTIONS.length].id;
    const palPool=TW_PALETTE_CYCLE.filter(c=>c.toUpperCase()!==prevAccent.toUpperCase());
    const nextAccent=palPool[redesignStep%palPool.length]||TW_PALETTE_CYCLE[0];
    spec.layout_id=nextLayout;
    spec.font_id=nextFont;
    if(!w.form.preferred_color) spec.accent_color=nextAccent;
  }

  w.spec=spec;
  w.loading=false;
  render();
  if(spec.intro_enabled) scheduleStorefrontIntroHide();
}

async function applyWizardShortEdit(){
  const w=getWizardState();
  if(!w.spec) return;
  const req=cleanPlainDesignerText(w.editPrompt,300);
  if(req.length<2){
    w.error='اكتب التعديل القصير المطلوب أولاً.';
    render();
    return;
  }

  w.loading=true;
  w.error='';
  w.notice='';
  render();

  const prevJson=JSON.stringify(w.spec);
  let nextSpec=null;
  let serverReply='';
  let serverChanged=false;

  const res=await callStoreDesignerApi({
    mode:'edit',
    name:w.spec.brand_name,
    activity:w.spec.activity,
    preferred_color:w.form.preferred_color,
    products:(w.form.products||[]).filter(p=>cleanPlainDesignerText(p.name,60)),
    prompt:req,
    current_spec:w.spec
  });

  if(res&&res.ok){
    serverChanged=Boolean(res.changed);
    serverReply=cleanPlainDesignerText(res.reply,200);
    if(serverChanged&&res.spec){
      nextSpec=validateClientDesignSpec(res.spec,{
        name:w.spec.brand_name,
        activity:w.spec.activity,
        preferredColor:w.spec.accent_color,
        introEnabled:Boolean(w.spec.intro_enabled),
        introColor:w.spec.intro_color||'#000000',
        products:w.form.products
      });
    }
  }else{
    // تطبيق محلي ذكي للأوامر الواضحة عند عدم توفر السيرفر فقط، ورفض ادعاء "تم" إذا لم يتغير شيء
    const cloned=JSON.parse(JSON.stringify(w.spec));
    let localChanged=false;
    if(/أحمر|احمر|عنابي/.test(req)){cloned.accent_color='#B91C1C';localChanged=true;}
    else if(/أزرق|ازرق|كحلي/.test(req)){cloned.accent_color='#1D4ED8';localChanged=true;}
    else if(/أخضر|اخضر|زمرد/.test(req)){cloned.accent_color='#0F766E';localChanged=true;}
    else if(/ذهبي|ذهب|جولد/.test(req)){cloned.accent_color='#9A7B2C';localChanged=true;}
    else if(/فوشيا|وردي|بينك/.test(req)){cloned.accent_color='#9D174D';localChanged=true;}
    if(/أميري|كلاسيك|فخم/.test(req)){cloned.font_id='amiri';localChanged=true;}
    else if(/تجول|عصري|ناعم/.test(req)){cloned.font_id='tajawal';localChanged=true;}
    if(localChanged){
      nextSpec=cloned;
      serverChanged=true;
    }
  }

  w.loading=false;
  if(nextSpec&&serverChanged&&JSON.stringify(nextSpec)!==prevJson){
    pushWizardUndo();
    w.spec=nextSpec;
    w.editPrompt='';
    w.notice=serverReply||'تم تحديث المعاينة.';
  }else{
    w.notice=serverReply||'لم يتم تطبيق أي تغيير (الطلب غير واضح أو مطابق للحالي).';
  }
  render();
}

async function persistWizardStoreAssets(storeRow,w,isNewStore){
  if(!storeRow||!storeRow.id||!sb||!sb.from) return;
  const spec=w&&w.spec?w.spec:null;
  const cleanName=sanitizeDisplayStoreName((spec&&spec.brand_name)||storeRow.name);

  // تسجيل المتجر في الحالة أولاً قبل رفع الصور لأن uploadStoreImage تتحقق من getDashStore().id
  const list=Array.isArray(state.myStores)?state.myStores.slice():[];
  const existingIdx=list.findIndex(s=>s.id===storeRow.id);
  if(existingIdx>=0) list[existingIdx]=Object.assign({},list[existingIdx],storeRow,{name:cleanName});
  else list.push(Object.assign({},storeRow,{name:cleanName}));
  state.myStores=list;
  if(state.session&&state.session.user) state.myStoresUid=state.session.user.id;
  state.myStoresError=false;
  if(state.dash){
    state.dash.storeId=storeRow.id;
    state.dash.newStoreOpen=false;
    state.dash.prodsLoadedKey='';
    state.dash.productsLoadedFor='';
  }

  const th=TW_DESIGN_THEMES[(spec&&spec.theme_id)||'modern-retail']||TW_DESIGN_THEMES['modern-retail'];
  const cats=spec&&Array.isArray(spec.categories)&&spec.categories.length?spec.categories:th.defaultCats;
  const userProds=(w&&w.form&&Array.isArray(w.form.products)?w.form.products:[]).filter(p=>cleanPlainDesignerText(p.name,80));

  // عند تعديل متجر قائم: تعطيل المنتجات التي حذفها التاجر في لوحة التعديل
  if(!isNewStore&&Array.isArray(w.savedProductsSnapshot)){
    const keptIds=new Set(userProds.map(p=>p.dbId).filter(Boolean));
    for(const oldP of w.savedProductsSnapshot){
      if(oldP&&oldP.dbId&&!keptIds.has(oldP.dbId)){
        await sb.from('products').update({is_active:false}).eq('id',oldP.dbId).eq('store_id',storeRow.id);
      }
    }
  }

  const uploadedFileCache=new Map();
  if(typeof uploadStoreImage==='function'){
    const fileTasks=[];
    for(const p of userProds){
      if(p.file){
        const fKey=`${p.file.name||''}:${p.file.size||0}`;
        if(!uploadedFileCache.has(fKey)){
          uploadedFileCache.set(fKey,null);
          fileTasks.push({fKey,file:p.file});
        }
      }
    }
    for(let b=0;b<fileTasks.length;b+=4){
      await Promise.all(fileTasks.slice(b,b+4).map(async t=>{
        try{
          const upUrl=await uploadStoreImage(storeRow.id,t.file,'',T[state.lang].dash);
          if(upUrl) uploadedFileCache.set(t.fKey,upUrl);
        }catch(_){}
      }));
    }
  }
  const newProdPayloads=[];
  const updateTasks=[];
  for(let i=0;i<userProds.length;i++){
    const p=userProds[i];
    let imgUrl=(p.previewUrl&&!/^data:/i.test(p.previewUrl)&&safeUrl(p.previewUrl)!=='#')?safeUrl(p.previewUrl):null;
    if(p.file){
      const fKey=`${p.file.name||''}:${p.file.size||0}`;
      const upUrl=uploadedFileCache.get(fKey);
      if(upUrl) imgUrl=upUrl;
    }
    const pName=cleanPlainDesignerText(p.name,100);
    const pPrice=Math.max(0,parseMoneyInput(p.price)||0);
    const pCost=Math.max(0,parseMoneyInput(p.cost_price)||0);
    const pStock=Number.isInteger(Number(p.stock))&&Number(p.stock)>=0?Math.min(100000,Number(p.stock)):50;
    const catLabel=cleanPlainDesignerText(p.category,40)||cats[i%cats.length]||'';
    if(!isNewStore&&p.dbId){
      const upd={name:pName,sell_price:pPrice};
      if(imgUrl) upd.image_url=imgUrl;
      updateTasks.push(sb.from('products').update(upd).eq('id',p.dbId).eq('store_id',storeRow.id));
    }else{
      newProdPayloads.push({
        name:pName,
        category:catLabel||null,
        cost_price:pCost,
        sell_price:pPrice,
        stock:pStock,
        image_url:imgUrl
      });
    }
  }
  if(updateTasks.length) await Promise.all(updateTasks);
  const rawMedia=(spec&&w&&w.form&&w.form.intro_media)?w.form.intro_media:(spec&&spec.intro_media);
  const mediaPromise=(spec&&sb.rpc&&spec.intro_enabled&&rawMedia&&(rawMedia.file||rawMedia.url))
    ?uploadWizardIntroMedia(storeRow.id,rawMedia).catch(()=>cleanIntroMediaSpec(rawMedia,false))
    :Promise.resolve(null);
  const prodsPromise=newProdPayloads.length?(async()=>{
    let rpcDone=false;
    if(sb.rpc){
      const {error:rpcErr}=await sb.rpc('bulk_import_products',{p_store_id:storeRow.id,p_items:newProdPayloads});
      if(!rpcErr) rpcDone=true;
    }
    if(!rpcDone){
      const insRows=newProdPayloads.map(x=>Object.assign({store_id:storeRow.id,description:x.category,is_active:true},x));
      await sb.from('products').insert(insRows);
    }
  })():Promise.resolve();
  const [savedMedia]=await Promise.all([mediaPromise,prodsPromise]);

  if(spec&&sb.rpc){
    const meOut=ensureManualEditsObj(spec);
    const savedSpec=Object.assign({},spec,{
      brand_name:cleanName,
      intro_enabled:Boolean(spec.intro_enabled),
      intro_color:TW_HEX_RE.test(String(spec.intro_color||''))?spec.intro_color:'#000000',
      intro_media:savedMedia,
      sample_products:userProds.length?[]:(Array.isArray(spec.sample_products)?spec.sample_products:[]),
      manual_edits:canUseProManualEditor()?meOut:undefined
    });
    if(!canUseProManualEditor()) delete savedSpec.manual_edits;
    const {error:wsErr}=await sb.rpc('save_ai_workspace',{
      p_store_id:storeRow.id,
      p_title:cleanName,
      p_tier_mode:canUseProManualEditor()?'architect':'standard',
      p_files:[{path:'store-spec.json',content:JSON.stringify(savedSpec,null,2)}],
      p_audit:null
    });
    if(wsErr) throw wsErr;
    if(state.ai) state.ai.loadedForStore='';
  }

  // إبطال كاش العرض العام ليظهر التصميم والمنتجات فورًا عند فتح رابط المتجر
  if(state.storeView&&state.storeView.slug===storeRow.slug) state.storeView=null;
  if(typeof loadDashProducts==='function') loadDashProducts(true);
  if(typeof ensureDashTabLoaded==='function') ensureDashTabLoaded(true);
}

async function openWizardForExistingStore(){
  const store=typeof getDashStore==='function'?getDashStore():null;
  if(!store||!sb) return;
  if(!canUseStoreDesigner()){
    const P=(T[state.lang]&&T[state.lang].plansUi)||{};
    if(state.dash) state.dash.planLockErr=P.designLockedMsg||'ميزة صمّملي متجري متاحة ابتداءً من باقة تاجر بلس.';
    render();
    return;
  }
  const w=createEmptyWizardState();
  state.wizard=w;
  w.targetStoreId=store.id;
  w.active=true;
  w.loading=true;
  w.editOpen=true;
  w.dirty=false;
  w.form.name=sanitizeDisplayStoreName(store.name);
  w.form.slug=store.slug||'';
  w.form.whatsapp=store.whatsapp||store.phone||'';
  w.form.phone=store.phone||store.whatsapp||'';
  w.form.store_type=store.store_type==='home_business'?'home_business':'shop';
  render();

  try{
    let prods=[];
    if(Array.isArray(state.dash&&state.dash.products)&&state.dash.productsLoadedFor===store.id){
      prods=state.dash.products.filter(p=>p&&p.is_active!==false);
    }else if(sb.from){
      const pr=await sb.from('products').select('id,name,category,description,sell_price,image_url,is_active').eq('store_id',store.id).eq('is_active',true).order('created_at',{ascending:true});
      if(!pr.error&&Array.isArray(pr.data)) prods=pr.data;
    }

    let existingSpec=null;
    if(sb.rpc&&store.slug){
      try{
        const aiRes=await sb.rpc('get_public_store_ai',{p_slug:store.slug});
        if(aiRes&&!aiRes.error&&aiRes.data&&Array.isArray(aiRes.data.files)){
          existingSpec=extractStoreDesignSpec(aiRes.data.files);
        }
      }catch(_){}
    }

    const mappedProds=prods.map((p,idx)=>({
      tempId:'dbp-'+String(p.id||idx),
      dbId:String(p.id||''),
      name:String(p.name||''),
      price:String(Number(p.sell_price)||0),
      category:String(p.category||p.description||''),
      file:null,
      previewUrl:p.image_url||'',
      imageError:''
    }));

    w.form.products=mappedProds.length?mappedProds:[{tempId:'wp-1',dbId:'',name:'',price:'',file:null,previewUrl:'',imageError:''}];
    w.savedProductsSnapshot=w.form.products.map(p=>({...p}));

    const guessedActivity=(existingSpec&&existingSpec.activity)||store.field||'تجارة عامة';
    w.form.activity=guessedActivity;
    const spec=existingSpec
      ?validateClientDesignSpec(existingSpec,{
        name:store.name,
        activity:guessedActivity,
        preferredColor:existingSpec.accent_color,
        introEnabled:Boolean(existingSpec.intro_enabled),
        introColor:existingSpec.intro_color||'#000000',
        products:mappedProds
      })
      :buildBuiltinDesignSpec({
        name:store.name,
        activity:guessedActivity,
        introEnabled:false,
        introColor:'#000000',
        products:mappedProds
      });

    w.spec=spec;
    w.savedSpec=JSON.parse(JSON.stringify(spec));
    w.form.preferred_color=spec.accent_color||'';
    w.form.intro_enabled=Boolean(spec.intro_enabled);
    w.form.intro_color=spec.intro_color||'#000000';
    w.form.intro_media=spec.intro_media?{...spec.intro_media,previewUrl:spec.intro_media.url||''}:null;
    w.sfIntroDone=!w.form.intro_enabled;
    w.dirty=false;
    w.loading=false;
    render();
    if(spec.intro_enabled) scheduleStorefrontIntroHide();
  }catch(_){
    w.loading=false;
    w.error='تعذر تحميل بيانات المتجر للتصميم.';
    render();
  }
}

function requestCloseWizardPreview(){
  const w=getWizardState();
  if(w.dirty&&w.spec){
    w.confirmClose=true;
    render();
    return;
  }
  w.active=false;
  w.editOpen=false;
  w.confirmClose=false;
  w.targetStoreId='';
  render();
}

function confirmWizardCloseYes(){
  const w=getWizardState();
  w.confirmClose=false;
  approveWizardDesign();
}

function confirmWizardCloseNo(){
  const w=getWizardState();
  w.confirmClose=false;
  w.active=false;
  w.editOpen=false;
  w.dirty=false;
  w.needContactBar=false;
  w.error='';
  w.notice='';
  if(w.savedSpec){
    w.spec=JSON.parse(JSON.stringify(w.savedSpec));
    w.form.intro_enabled=Boolean(w.savedSpec.intro_enabled);
    w.form.intro_color=w.savedSpec.intro_color||'#000000';
  }else{
    w.spec=null;
  }
  if(Array.isArray(w.savedProductsSnapshot)){
    w.form.products=w.savedProductsSnapshot.map(p=>({...p}));
  }
  w.targetStoreId='';
  render();
}

async function approveWizardDesign(){
  const w=getWizardState();
  if(!w.spec||w.approving) return;
  if(!state.session||!state.session.user){
    location.hash='login';
    return;
  }
  if(!sb||!sb.from){
    w.error='تعذر الاتصال بقاعدة البيانات.';
    render();
    return;
  }

  const th=TW_DESIGN_THEMES[w.spec.theme_id]||TW_DESIGN_THEMES['modern-retail'];
  const cleanName=sanitizeDisplayStoreName(w.spec.brand_name);

  // تحديث متجر قائم
  if(w.targetStoreId){
    const storeRow=(Array.isArray(state.myStores)?state.myStores:[]).find(s=>s.id===w.targetStoreId);
    if(!storeRow){w.targetStoreId='';return;}
    w.approving=true;
    w.slowWait=false;
    w.error='';
    w.notice='';
    render();
    const waitTimer=setTimeout(()=>{
      if(w.approving){
        w.slowWait=true;
        const el=document.getElementById('wizSlowWaitMsg');
        if(el) el.hidden=false;
      }
    },4000);
    try{
      if(cleanName&&cleanName!==storeRow.name){
        await sb.from('stores').update({name:cleanName}).eq('id',storeRow.id).eq('owner_id',state.session.user.id);
        storeRow.name=cleanName;
      }
      await persistWizardStoreAssets(storeRow,w,false);
      state.storeCreatedOk=true;
      state.wizard=createEmptyWizardState();
      render();
    }catch(e){
      w.approving=false;
      w.slowWait=false;
      w.error=storeErrMsg(e);
      render();
    }finally{
      clearTimeout(waitTimer);
    }
    return;
  }

  // إنشاء متجر جديد
  let slug=String(w.form.slug||'').trim().toLowerCase();
  if(!STORE_SLUG_RE.test(slug)){
    const base=typeof slugify==='function'?slugify(w.spec.brand_name):'';
    slug=STORE_SLUG_RE.test(base)?base:'store-'+Math.random().toString(36).slice(2,7);
    w.form.slug=slug;
  }
  const whatsapp=normalizePhoneInput(w.form.whatsapp||w.form.phone);
  const phone=normalizePhoneInput(w.form.phone||whatsapp);
  if(!validPhone(whatsapp)){
    w.needContactBar=true;
    w.error='اكتب رقم واتساب صحيح قبل اعتماد المتجر.';
    render();
    return;
  }

  w.approving=true;
  w.slowWait=false;
  w.error='';
  w.notice='';
  render();

  const tplId=getTemplatesList().some(t=>t.id===th.tplId)?th.tplId:'store';
  const storeType=w.form.store_type==='home_business'?'home_business':'shop';
  const waitTimer2=setTimeout(()=>{
    if(w.approving){
      w.slowWait=true;
      const el=document.getElementById('wizSlowWaitMsg');
      if(el) el.hidden=false;
    }
  },4000);

  try{
    let finalSlug=slug;
    if(typeof isReservedSlug==='function'&&isReservedSlug(finalSlug)){
      finalSlug=finalSlug+'-'+Math.random().toString(36).slice(2,5);
    }

    let created=null;
    let insErr=null;
    for(let tries=0;tries<2;tries++){
      const res=await sb.from('stores')
        .insert({
          owner_id:state.session.user.id,
          name:cleanName,
          slug:finalSlug,
          template_id:tplId,
          store_type:storeType,
          phone,
          whatsapp
        })
        .select('id,name,slug,template_id,store_type,phone,whatsapp,logo_url,description,working_hours,city,instagram,facebook,tiktok,is_active,created_at')
        .single();
      if(!res.error&&res.data){
        created=res.data;
        break;
      }
      insErr=res.error;
      if(String(res.error&&res.error.code||'')==='23505'){
        finalSlug=`${slug.slice(0,32)}-${Math.random().toString(36).slice(2,6)}`;
      }else{
        break;
      }
    }

    if(!created){
      w.approving=false;
      w.slowWait=false;
      w.error=storeErrMsg(insErr);
      render();
      return;
    }

    await persistWizardStoreAssets(created,w,true);
    state.storeCreatedOk=true;
    state.wizard=createEmptyWizardState();
    render();
  }catch(e){
    w.approving=false;
    w.slowWait=false;
    w.error=storeErrMsg(e);
    render();
  }finally{
    clearTimeout(waitTimer2);
  }
}

function renderWizardPreviewOverlay(){
  const w=getWizardState();
  if(!w.active) return '';

  const spec=w.spec;
  const categories=spec&&Array.isArray(spec.categories)?spec.categories:[];
  const P=(T[state.lang]&&T[state.lang].plansUi)||{};
  const isPro=canUseProManualEditor();
  const me=ensureManualEditsObj(spec);
  const activeStore=w.targetStoreId?(Array.isArray(state.myStores)?state.myStores.find(x=>x.id===w.targetStoreId):null):null;
  const manualFields=spec?[
    {key:'brand_name',lbl:'اسم المتجر في الهيدر',val:spec.brand_name||''},
    {key:'activity_pill',lbl:'شارة النشاط',val:spec.activity||''},
    {key:'hero_title',lbl:'العنوان الرئيسي',val:(spec.texts&&spec.texts.hero_title)||''},
    {key:'hero_subtitle',lbl:'الوصف الترحيبي',val:(spec.texts&&spec.texts.hero_subtitle)||''},
    {key:'hero_cta',lbl:'نص زر البداية',val:(spec.texts&&spec.texts.hero_cta)||'تسوق الآن'},
    {key:'products_heading',lbl:'عنوان قسم المنتجات (اختياري)',val:''},
    {key:'footer_desc',lbl:'نص تعريفي إضافي في الفوتر',val:(activeStore&&activeStore.description)||''}
  ]:[];
  const slotLabels={before_hero:'فوق الواجهة',after_hero:'بعد الواجهة',before_products:'قبل المنتجات',after_products:'بعد المنتجات',before_footer:'قبل الفوتر'};

  const editPanel=(w.editOpen&&spec)?`<aside class="tw-wiz-edit-panel stack" aria-label="تعديل التصميم">
    <div class="tw-wiz-edit-head">
      <strong>${w.manualMode&&isPro?esc(P.manualEditTitle||'التعديل اليدوي (تاجر برو)'):'تعديل المتجر'}</strong>
      <button type="button" class="btn ghost sm" data-act="wizToggleEdit">×</button>
    </div>

    ${w.manualMode&&isPro?`<div class="tw-wiz-manual-panel stack">
      <p class="note" style="margin:0">${esc(P.manualPricesNote||'أسعار وبيانات المنتجات من لوحة التحكم.')}</p>
      <div class="tw-wiz-field">
        <span class="lbl">تعديل أو حذف أي نص في الصفحة</span>
        ${manualFields.map(mf=>{
          const isDel=me.deleted_texts.includes(mf.key);
          const curVal=Object.prototype.hasOwnProperty.call(me.text_overrides,mf.key)?me.text_overrides[mf.key]:mf.val;
          return `<div class="tw-wiz-manual-item">
            <div class="dhead">
              <label class="lbl" for="wizMan_${esc(mf.key)}">${esc(mf.lbl)}</label>
              <button type="button" class="btn ghost sm" data-act="wizManualToggleDel" data-key="${esc(mf.key)}">${isDel?esc(P.manualRestoreTextBtn||'استعادة'):esc(P.manualDeleteTextBtn||'حذف النص')}</button>
            </div>
            ${isDel?`<span class="note">تم حذف هذا النص من العرض (اضغط استعادة لإرجاعه).</span>`
              :`<input id="wizMan_${esc(mf.key)}" type="text" data-wiz-manual-text="${esc(mf.key)}" value="${esc(curVal)}" maxlength="220">`}
          </div>`;
        }).join('')}
      </div>
      <div class="tw-wiz-field">
        <span class="lbl">فقرات ونصوص مضافة بين أجزاء الصفحة</span>
        ${me.custom_blocks.map(b=>`<div class="tw-wiz-manual-block-edit" data-block-id="${esc(b.id)}">
          <div class="dhead">
            <span class="badge">${esc(slotLabels[b.slot]||b.slot)}</span>
            <button type="button" class="btn ghost sm" data-act="wizManualDelBlock" data-id="${esc(b.id)}">×</button>
          </div>
          <textarea rows="2" maxlength="400" data-wiz-manual-block="${esc(b.id)}" placeholder="${esc(P.manualBlockPh||'اكتب النص هنا...')}">${esc(b.text)}</textarea>
          <div class="row">
            <select data-wiz-manual-block-prop="slot" data-id="${esc(b.id)}">
              ${Object.keys(slotLabels).map(sk=>`<option value="${sk}"${b.slot===sk?' selected':''}>${esc(slotLabels[sk])}</option>`).join('')}
            </select>
            <select data-wiz-manual-block-prop="tone" data-id="${esc(b.id)}">
              <option value="card"${b.tone==='card'?' selected':''}>خلفية هادئة</option>
              <option value="accent"${b.tone==='accent'?' selected':''}>لون مميز</option>
            </select>
          </div>
        </div>`).join('')}
        <button type="button" class="btn sm ghost" data-act="wizManualAddBlock" data-slot="after_hero">${esc(P.manualAddTextBtn||'+ إضافة نص هنا')}</button>
      </div>
      <div class="row" style="gap:8px">
        <button type="button" class="btn sm" data-act="wizManualSave">${esc(P.manualSaveBtn||'حفظ التعديلات')}</button>
        <button type="button" class="btn sm ghost" data-act="wizApprove"${w.loading||w.approving?' disabled':''}>اعتمد الآن</button>
      </div>
    </div>`:''}

    <div class="tw-wiz-field">
      <span class="lbl">اسم المتجر</span>
      <input type="text" data-wiz-edit="brand_name" value="${esc(spec.brand_name)}" maxlength="80">
    </div>

    <div class="tw-wiz-field">
      <span class="lbl">اللون المميز</span>
      <div class="tw-wiz-swatches">
        ${TW_COLOR_SWATCHES.map(col=>`<button type="button" class="tw-wiz-swatch${spec.accent_color.toUpperCase()===col&&!(spec.accent_gradient&&spec.accent_gradient.length>=2)?' is-active':''}" data-act="wizSetColor" data-color="${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}
        <button type="button" class="btn ghost sm${(w.customColorOpen&&w.customColorOpen.edit_accent)?' is-active':''}" data-act="wizToggleCustomColor" data-target="edit_accent">🎨 تخصيص</button>
      </div>
      ${(w.customColorOpen&&w.customColorOpen.edit_accent)?renderCustomColorPopover('edit_accent',spec.accent_color,spec.accent_gradient):''}
    </div>

    <div class="tw-wiz-field">
      <span class="lbl">الخط العربي</span>
      <select data-wiz-edit="font_id">
        ${TW_FONT_OPTIONS.map(f=>`<option value="${esc(f.id)}"${spec.font_id===f.id?' selected':''}>${esc(f.label)}</option>`).join('')}
      </select>
    </div>

    <div class="tw-wiz-field">
      <span class="lbl">الأقسام</span>
      <div class="tw-wiz-tags">
        ${categories.map((c,i)=>`<span class="tw-wiz-tag">${esc(c)} <button type="button" data-act="wizDelCat" data-i="${i}" aria-label="حذف القسم">×</button></span>`).join('')}
      </div>
      <div class="row">
        <input type="text" id="wizNewCatInput" placeholder="أضف قسمًا جديدًا" maxlength="32">
        <button type="button" class="btn sm ghost" data-act="wizAddCat">إضافة</button>
      </div>
    </div>

    <div class="tw-wiz-field">
      <div class="tw-wiz-intro-opt">
        <label class="tw-wiz-intro-chk">
          <input type="checkbox" data-wiz-edit-intro-toggle="1" ${spec.intro_enabled?'checked':''}>
          <span>دخلة للموقع</span>
        </label>
        ${spec.intro_enabled?`<div class="tw-wiz-swatches">
          ${TW_INTRO_SWATCHES.map(col=>`<button type="button" class="tw-wiz-swatch${String(spec.intro_color||'#000000').toUpperCase()===col&&!(spec.intro_gradient&&spec.intro_gradient.length>=2)?' is-active':''}" data-act="wizSetIntroColor" data-color="${col}" style="background:${col}" aria-label="لون الدخلة ${col}"></button>`).join('')}
          <button type="button" class="btn ghost sm${(w.customColorOpen&&w.customColorOpen.edit_intro)?' is-active':''}" data-act="wizToggleCustomColor" data-target="edit_intro">🎨 تخصيص</button>
        </div>
        ${(w.customColorOpen&&w.customColorOpen.edit_intro)?renderCustomColorPopover('edit_intro',spec.intro_color,spec.intro_gradient):''}
        ${renderIntroMediaPickerHtml(w.form.intro_media||spec.intro_media)}`:''}
      </div>
    </div>

    <div class="tw-wiz-field">
      <span class="lbl">منتجاتك</span>
      <div class="stack">
        ${w.form.products.map((p,i)=>`<div class="tw-wiz-prod-mini">
          <input type="text" data-wiz-prod="name" data-i="${i}" value="${esc(p.name)}" placeholder="اسم المنتج">
          <input type="text" inputmode="decimal" dir="ltr" data-wiz-prod="price" data-i="${i}" value="${esc(p.price)}" placeholder="السعر (ج.م)">
          <button type="button" class="btn ghost tw-wiz-del-x" data-act="wizDelProd" data-i="${i}" aria-label="حذف">×</button>
        </div>`).join('')}
      </div>
      <button type="button" class="btn sm ghost" data-act="wizAddProd">+ إضافة منتج</button>
    </div>

    <div class="tw-wiz-field">
      <span class="lbl">طلب تعديل قصير</span>
      <div class="row">
        <input type="text" data-wiz-edit="short_prompt" value="${esc(w.editPrompt)}" placeholder="مثلاً: خليه بلون ذهبي وخط كلاسيك">
        <button type="button" class="btn sm" data-act="wizShortEdit"${w.loading?' disabled':''}>تطبيق</button>
      </div>
    </div>
  </aside>`:'';

  const contactBar=w.needContactBar?`<div class="tw-wiz-contact-bar">
    <span>أدخل رقم الواتساب (والرابط) لحفظ المتجر واعتماده:</span>
    <input type="tel" dir="ltr" data-wiz-contact="whatsapp" value="${esc(w.form.whatsapp||w.form.phone)}" placeholder="01001234567">
    <input type="text" dir="ltr" data-wiz-contact="slug" value="${esc(w.form.slug)}" placeholder="my-store">
    <button type="button" class="btn sm${w.approving?' tw-btn-busy':''}" data-act="wizApprove"${w.approving?' disabled aria-busy="true"':''}>تأكيد الاعتماد</button>
  </div>`:'';

  const previewStoreObj=activeStore||({name:spec?spec.brand_name:''});
  const stageHtml=w.loading
    ?`<div class="tw-wiz-loading"><div class="tw-wiz-spinner" aria-hidden="true"></div><p>جارٍ تصميم المتجر وتنسيق الهوية...</p></div>`
    :(spec?renderDesignedStorefrontView(previewStoreObj,[],spec,{mode:'preview'}):'');

  const confirmDialogHtml=w.confirmClose?`<div class="tw-wiz-confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="wizConfirmTitle">
    <div class="tw-wiz-confirm-box stack">
      <h3 id="wizConfirmTitle">تحب تحفظ التعديلات؟</h3>
      <div class="row">
        <button type="button" class="btn" data-act="wizConfirmSaveYes">نعم</button>
        <button type="button" class="btn ghost" data-act="wizConfirmSaveNo">لا</button>
      </div>
    </div>
  </div>`:'';

  return `<section class="tw-wiz-overlay" aria-label="معاينة وتعديل المتجر">
    <div class="tw-wiz-topbar">
      <div class="row">
        <button type="button" class="btn${w.approving?' tw-btn-busy':''}" data-act="wizApprove"${w.loading||w.approving?' disabled':''}${w.approving?' aria-busy="true"':''}>${w.approving?'جارٍ الحفظ...':'اعتمد'}</button>
        <button type="button" class="btn ghost" data-act="wizRedesign"${w.loading||w.approving?' disabled':''}>صمّم غيره</button>
        <button type="button" class="btn ghost" data-act="wizToggleEdit" aria-expanded="${w.editOpen?'true':'false'}">عدّل</button>
        ${isPro
          ?`<button type="button" class="btn ${w.manualMode?'':'ghost'}" data-act="wizToggleManual" aria-pressed="${w.manualMode?'true':'false'}">✏️ ${esc(P.manualEditBtn||'التعديل اليدوي')}</button>
             ${w.manualMode?`<button type="button" class="btn ghost sm" data-act="wizManualSave">${esc(P.manualSaveBtn||'حفظ')}</button>`:''}`
          :`<button type="button" class="btn ghost tw-btn-locked" data-act="wizLockedPro" aria-label="${esc(P.manualEditBtn||'التعديل اليدوي')} — ${esc(P.lockProTag||'تاجر برو')}">🔒 ${esc(P.manualEditBtn||'التعديل اليدوي')} <span class="tw-lock-tag">(${esc(P.lockProTag||'تاجر برو')})</span></button>`}
        <button type="button" class="btn ghost" data-act="wizUndo"${w.undoStack.length&&!w.loading?'':' disabled'}>تراجع</button>
        <span class="tw-wiz-save-hint">اضغط اعتمد لحفظ التصميم</span>
      </div>
      <button type="button" class="btn ghost sm" data-act="wizClosePreview">رجوع للنموذج</button>
    </div>
    ${contactBar}
    <p id="wizSlowWaitMsg" class="note tw-wiz-msg" role="status"${w.slowWait?'':' hidden'}>${esc((T[state.lang]&&T[state.lang].wizApproveWait)||'جاري التحميل، برجاء الانتظار...')}</p>
    ${w.error?`<p class="err tw-wiz-msg" role="alert">${esc(w.error)}</p>`:''}
    ${w.notice?`<p class="banner tw-wiz-msg" role="status">${esc(w.notice)}</p>`:''}
    <div class="tw-wiz-body${w.editOpen?' has-edit':''}">
      ${editPanel}
      <div class="tw-wiz-stage">${stageHtml}</div>
    </div>
    ${confirmDialogHtml}
  </section>`;
}

function applyWizardBulkToProducts(w){
  if(!w||!w.bulkImport||!Array.isArray(w.bulkImport.rows)) return 0;
  const rows=w.bulkImport.rows;
  if(w.bulkImport.limitErr||rows.some(r=>!r.valid)) return 0;
  const BI=((T[state.lang]&&T[state.lang].dash&&T[state.lang].dash.bulkImport))||{};
  w.form.products=rows.map((r,idx)=>({
    tempId:'wb-'+Date.now().toString(36)+'-'+idx,
    dbId:'',
    name:r.item.name,
    price:String(r.item.sell_price),
    cost_price:r.item.cost_price,
    stock:r.item.stock,
    category:r.item.category||'',
    file:r.file||null,
    previewUrl:r.previewUrl||r.item.image_url||'',
    imageError:''
  }));
  w.dirty=true;
  w.bulkOk=String(BI.wizAppliedMsg||'تم تحميل {n} منتج في قائمة التصميم! اضغط «صمّملي متجري» الآن.').replace('{n}',String(w.form.products.length));
  return w.form.products.length;
}

async function handleWizardBulkFileSelect(input){
  const w=getWizardState();
  const L=T[state.lang];
  const D=L.dash||{};
  const BI=D.bulkImport||{};
  const files=input&&input.files?Array.from(input.files):[];
  if(input) input.value='';
  if(!files.length) return;
  w.bulkErr='';
  w.bulkOk='';
  const imgFiles=files.filter(f=>(typeof PROD_IMG_MIME!=='undefined'&&PROD_IMG_MIME[String(f.type||'').toLowerCase()])||/\.(jpe?g|png|webp)$/i.test(String(f.name||'')));
  const sheetFile=files.find(f=>/\.(xlsx|csv)$/i.test(String(f.name||''))||/csv|spreadsheet|excel|text\/plain/i.test(String(f.type||'')))||files.find(f=>!imgFiles.includes(f));
  if(imgFiles.length){
    await handleWizardBulkImgsSelect({files:imgFiles});
    if(!sheetFile) return;
  }
  if(!sheetFile||typeof parseBulkImportFile!=='function'){w.bulkErr=BI.errRead||'';render();return;}
  const parsed=await parseBulkImportFile(sheetFile,BI);
  if(parsed.error){w.bulkImport=null;w.bulkErr=parsed.error;render();return;}
  const rows=parsed.rows||[];
  if(Array.isArray(w.bulkImgs)&&w.bulkImgs.length&&typeof reconcileBulkImportImages==='function'){
    reconcileBulkImportImages(rows,w.bulkImgs);
  }
  const plan=String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  const cap=(typeof PLAN_LIMITS!=='undefined'&&PLAN_LIMITS.FREE_PRODUCT_LIMIT)||200;
  let limitErr='';
  if((isAnonymousSession(state.session)||plan==='merchant')&&rows.length>cap){
    limitErr=String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}',String(cap));
  }
  w.bulkImport={fileName:String(sheetFile.name||''),rows,limitErr};
  applyWizardBulkToProducts(w);
  render();
}

async function handleWizardBulkImgsSelect(input){
  const w=getWizardState();
  const L=T[state.lang];
  const D=L.dash||{};
  const BI=D.bulkImport||{};
  const files=input&&input.files?Array.from(input.files):[];
  if(input) input.value='';
  if(!files.length) return;
  w.bulkErr='';
  w.bulkOk='';
  const added=[];
  for(const file of files){
    await new Promise(res=>{
      if(typeof validateImageSelection!=='function'){res();return;}
      validateImageSelection(file,'',D,(f,prev,err)=>{
        if(err&&err!=='read'){res();return;}
        if(err==='read'){
          if(f&&prev){
            added.push({name:f.name,file:f,previewUrl:String(prev)});
          }
          res();
        }
      });
    });
  }
  if(!Array.isArray(w.bulkImgs)) w.bulkImgs=[];
  added.forEach(u=>{
    const idx=w.bulkImgs.findIndex(x=>String(x.name||'').toLowerCase()===String(u.name||'').toLowerCase());
    if(idx>=0) w.bulkImgs[idx]=u;
    else w.bulkImgs.push(u);
  });
  let matched=0;
  if(w.bulkImport&&Array.isArray(w.bulkImport.rows)&&typeof reconcileBulkImportImages==='function'){
    matched=reconcileBulkImportImages(w.bulkImport.rows,w.bulkImgs);
    applyWizardBulkToProducts(w);
  }
  if(added.length&&!w.bulkOk){
    w.bulkOk=String(BI.imgMatchedMsg||'تم تجهيز {n} صورة وربط {m} صف تلقائيًا.').replace('{n}',String(added.length)).replace('{m}',String(matched));
  }else if(!added.length){
    w.bulkErr=D.errProdImgType||'';
  }
  render();
}

function buildDesignedStoreZipFiles(store,products,spec,serverPaid){
  const s=Object.assign({},store||{});
  const th=TW_DESIGN_THEMES[(spec&&spec.theme_id)||'modern-retail']||TW_DESIGN_THEMES['modern-retail'];
  const fontOpt=TW_FONT_OPTIONS.find(f=>f.id===(spec&&spec.font_id))||TW_FONT_OPTIONS[0];
  const accent=/^#[0-9a-fA-F]{6}$/.test(String((spec&&spec.accent_color)||''))?spec.accent_color:th.accent;
  const brandName=sanitizeDisplayStoreName((spec&&spec.brand_name)||s.name||'متجري');
  const accentBgCss=buildColorCssBg(accent,spec&&spec.accent_gradient,accent);
  const hasAccentGrad=cleanGradientColors(spec&&spec.accent_gradient).length>=2;
  const introSolid=TW_HEX_RE.test(String((spec&&spec.intro_color)||''))?spec.intro_color:'#000000';
  const introGrad=cleanGradientColors(spec&&spec.intro_gradient);
  const introBgCss=buildColorCssBg(introSolid,introGrad,introSolid);
  const baseIntroHex=introGrad[0]||introSolid;
  const introIsLight=introContrastFg(baseIntroHex)==='#111111';
  const rootVars={
    '--sf-bg':th.bg,'--sf-surface':th.surface,'--sf-fg':th.fg,'--sf-muted':th.muted,
    '--sf-accent':accent,'--sf-accent-bg':accentBgCss,'--sf-accent-fg':th.accentFg,
    '--sf-border':th.border,'--sf-hero-bg':hasAccentGrad?accentBgCss:th.heroBg,
    '--sf-hero-fg':hasAccentGrad?'#FFFFFF':th.heroFg,'--sf-font':fontOpt.css,
    '--sf-card-r':th.cardRadius,'--sf-btn-r':th.btnRadius,'--sf-intro-bg':introBgCss,
    '--sf-intro-fg':introContrastFg(baseIntroHex),
    '--sf-enter-bg':introIsLight?'#0F172A':'#FFFFFF',
    '--sf-enter-fg':introIsLight?'#FFFFFF':'#0F172A',
    '--sf-enter-border':TW_HEX_RE.test(String(accent||''))?accent:(introIsLight?'#FFFFFF':'#0F172A')
  };
  const safeJson=v=>JSON.stringify(v).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const payload={
    store:{
      id:s.id||'',slug:s.slug||'',name:brandName,
      whatsapp:s.whatsapp||'',phone:s.phone||'',logo_url:s.logo_url||'',
      city:s.city||'',working_hours:s.working_hours||'',description:s.description||'',
      instagram:s.instagram||'',facebook:s.facebook||'',tiktok:s.tiktok||''
    },
    products:Array.isArray(products)?products:[],
    spec:Object.assign({},spec||{},{brand_name:brandName}),
    theme:{id:th.id,label:th.label,defaultTitle:th.defaultTitle,defaultSub:th.defaultSub,defaultLayout:th.defaultLayout,defaultCats:th.defaultCats},
    rootVars,
    serverPaid:Boolean(serverPaid)
  };
  const indexHtml=`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(brandName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@400;700&family=Cairo:wght@400;600;700;800&family=Tajawal:wght@400;500;700;800&family=Almarai:wght@400;700;800&family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Amiri:wght@400;700&display=swap">
<link rel="stylesheet" href="style.css">
</head>
<body>
<div id="app"></div>
<script src="store-data.js" defer></script>
<script src="app.js" defer></script>
</body>
</html>`;
  const styleCss=`*{box-sizing:border-box}
html,body{margin:0;padding:0;min-height:100%;font-family:var(--sf-font,'Cairo',sans-serif);background:var(--sf-bg,#fff);color:var(--sf-fg,#111)}
[hidden]{display:none!important}
.tw-sf-root{min-height:100vh;background:var(--sf-bg);color:var(--sf-fg);font-family:var(--sf-font)}
.tw-sf-intro{position:fixed;inset:0;z-index:160;background:var(--sf-intro-bg,#000);color:var(--sf-intro-fg,#fff);display:grid;place-items:center;overflow:hidden;opacity:1;transition:opacity .3s ease,visibility .3s ease}
.tw-sf-intro.is-done{opacity:0;visibility:hidden;pointer-events:none}
.tw-sf-intro-blur{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(28px) brightness(.55);transform:scale(1.14);pointer-events:none;z-index:1}
.tw-sf-intro-media{position:relative;z-index:2;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;display:block}
.tw-sf-intro-img-stage{position:relative;z-index:2;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px}
.tw-sf-intro-media.is-img-float{width:auto;height:auto;max-width:min(92vw,980px);max-height:80vh;border-radius:16px;filter:drop-shadow(0 24px 34px rgba(0,0,0,.55));animation:twSfImgFloat 4s ease-in-out infinite}
.tw-sf-intro-shadow{width:min(42vw,260px);height:16px;margin-top:10px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(0,0,0,.62),transparent 70%);animation:twSfShadowPulse 4s ease-in-out infinite}
@keyframes twSfImgFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
@keyframes twSfShadowPulse{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(.86);opacity:.45}}
.tw-sf-intro-gate{position:absolute;inset:0;z-index:3;display:grid;place-items:center;background:rgba(0,0,0,.42)}
.tw-sf-enter-btn{padding:16px 34px;border-radius:999px;border:3px solid var(--sf-enter-border,var(--sf-accent,#fff));background:var(--sf-enter-bg,#fff);color:var(--sf-enter-fg,#0F172A);font:inherit;font-size:19px;font-weight:800;cursor:pointer;box-shadow:0 16px 38px rgba(0,0,0,.52)}
.tw-sf-skip{position:absolute;top:16px;inset-inline-end:16px;z-index:5;background:rgba(0,0,0,.58);color:#fff;border:1px solid rgba(255,255,255,.45);border-radius:999px;padding:8px 16px;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.tw-sf-intro-inner{display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px;text-align:center;max-width:90%}
.tw-sf-handwriting{font-family:'Aref Ruqaa','Amiri',serif;font-size:clamp(34px,6vw,64px);font-weight:700;color:var(--sf-intro-fg,#fff);white-space:nowrap;overflow:hidden;clip-path:inset(0 0 0 100%);animation:twSfInk 1.9s cubic-bezier(.2,.7,.2,1) forwards}
.tw-sf-intro-line{width:0;height:2px;background:rgba(255,255,255,.72);animation:twSfLine 1.8s ease .3s forwards}
@keyframes twSfInk{to{clip-path:inset(0 0 0 0)}}
@keyframes twSfLine{to{width:min(240px,68vw)}}
.tw-sf-header{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;background:color-mix(in srgb,var(--sf-surface) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--sf-border)}
.tw-sf-brand-wrap{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 auto}
.tw-sf-header-logo{width:40px;height:40px;border-radius:10px;object-fit:cover;border:1px solid var(--sf-border);background:var(--sf-bg);flex:none}
.tw-sf-brand{font-size:clamp(18px,2.2vw,24px);font-weight:800;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tw-sf-cart-btn{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:var(--sf-btn-r,999px);border:1px solid var(--sf-accent);background:var(--sf-accent-bg,var(--sf-accent));color:var(--sf-accent-fg);font:inherit;font-weight:700;cursor:pointer;transition:transform .3s ease}
.tw-sf-cart-count{min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:rgba(0,0,0,.22);display:inline-grid;place-items:center;font-size:12px}
@keyframes twCartShake{0%,100%{transform:translateX(0) scale(1)}20%{transform:translateX(-4px) rotate(-4deg) scale(1.06)}45%{transform:translateX(4px) rotate(4deg) scale(1.06)}70%{transform:translateX(-3px) rotate(-2deg) scale(1.03)}85%{transform:translateX(2px) rotate(1deg)}}
.tw-sf-cart-btn.is-shaking{animation:twCartShake .42s ease}
.tw-sf-main{padding:20px;display:flex;flex-direction:column;gap:22px;max-width:1280px;margin:0 auto}
.tw-sf-hero{display:grid;grid-template-columns:1.35fr .65fr;gap:24px;align-items:center;padding:34px 28px;border-radius:var(--sf-card-r,16px);background:var(--sf-hero-bg);color:var(--sf-hero-fg);border:1px solid var(--sf-border)}
.tw-sf-hero[data-layout="hero-centered"]{grid-template-columns:1fr;text-align:center;justify-items:center;padding:44px 28px}
.tw-sf-hero[data-layout="hero-centered"] .tw-sf-hero-visual{display:none}
.tw-sf-hero[data-layout="hero-editorial"]{grid-template-columns:1fr 1fr;border-radius:2px;border-inline-start:6px solid var(--sf-accent)}
.tw-sf-hero[data-layout="hero-framed"]{border:2px dashed var(--sf-accent);padding:32px}
.tw-sf-hero-copy{display:flex;flex-direction:column;gap:12px;min-width:0}
.tw-sf-activity-pill{display:inline-block;width:fit-content;padding:4px 12px;border-radius:999px;background:color-mix(in srgb,var(--sf-accent) 22%,transparent);border:1px solid color-mix(in srgb,var(--sf-accent) 55%,transparent);font-size:12px;font-weight:700}
.tw-sf-hero[data-layout="hero-centered"] .tw-sf-activity-pill{margin:0 auto}
.tw-sf-hero h1{margin:0;font-size:clamp(26px,4vw,44px);line-height:1.25}
.tw-sf-hero p{margin:0;font-size:clamp(15px,1.5vw,18px);line-height:1.65;opacity:.92;max-width:56ch}
.tw-sf-hero-visual{display:grid;place-items:center;color:var(--sf-accent);opacity:.9}
.tw-sf-art{width:min(140px,100%);height:auto;display:block}
.tw-sf-cta,.tw-sf-secondary{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 24px;border-radius:var(--sf-btn-r,10px);border:1px solid var(--sf-accent);background:var(--sf-accent-bg,var(--sf-accent));color:var(--sf-accent-fg);font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
.tw-sf-cta:disabled{opacity:.48;cursor:not-allowed}
.tw-sf-secondary{background:transparent;color:var(--sf-fg)}
.tw-sf-cats{display:flex;flex-wrap:wrap;gap:8px}
.tw-sf-cat{padding:8px 16px;border-radius:var(--sf-btn-r,999px);border:1px solid var(--sf-border);background:var(--sf-surface);color:var(--sf-fg);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tw-sf-cat.is-active,.tw-sf-cat:hover{background:var(--sf-accent-bg,var(--sf-accent));color:var(--sf-accent-fg);border-color:var(--sf-accent)}
.tw-sf-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.tw-sf-card{display:flex;flex-direction:column;background:var(--sf-surface);border:1px solid var(--sf-border);border-radius:var(--sf-card-r,14px);overflow:hidden;min-width:0}
.tw-sf-media{position:relative;width:100%;aspect-ratio:4 / 5;background:color-mix(in srgb,var(--sf-accent) 8%,var(--sf-surface));overflow:hidden;display:grid;place-items:center}
.tw-sf-card-img{width:100%;height:100%;object-fit:contain;padding:6px;background:var(--sf-surface);display:block}
.tw-sf-card-art{width:100%;height:100%;display:grid;place-items:center;color:var(--sf-accent);padding:20px}
.tw-sf-example-badge{position:absolute;top:10px;inset-inline-start:10px;padding:3px 10px;border-radius:999px;background:#111;color:#fff;font-size:12px;font-weight:700}
.tw-sf-card-body{padding:12px;display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-width:0}
.tw-sf-card-cat{font-size:12px;color:var(--sf-muted)}
.tw-sf-card-body h3{margin:0;font-size:15px;line-height:1.35;overflow-wrap:anywhere}
.tw-sf-card-desc{margin:0;font-size:13px;color:var(--sf-muted);line-height:1.45}
.tw-sf-card-foot{margin-top:auto;padding-top:8px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.tw-sf-price{font-size:16px;font-weight:800;color:var(--sf-accent)}
.tw-sf-add-btn{padding:7px 12px;border-radius:var(--sf-btn-r,8px);border:1px solid var(--sf-accent);background:var(--sf-accent-bg,var(--sf-accent));color:var(--sf-accent-fg);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.tw-sf-add-btn:disabled{opacity:.48;cursor:not-allowed}
.tw-sf-add-btn.is-added,.tw-sf-add-btn.is-added:disabled{background:#334155!important;color:#fff!important;border-color:#1e293b!important;opacity:1;cursor:default}
.tw-sf-backdrop{position:fixed;inset:0;z-index:130;background:rgba(0,0,0,.45)}
.tw-sf-drawer{position:fixed;top:0;bottom:0;inset-inline-end:0;z-index:140;width:min(400px,100vw);background:var(--sf-surface);color:var(--sf-fg);border-inline-start:1px solid var(--sf-border);display:flex;flex-direction:column;transform:translateX(-100%);transition:transform .3s ease;pointer-events:none}
.tw-sf-drawer.is-open{transform:translateX(0);pointer-events:auto;box-shadow:0 0 36px rgba(0,0,0,.22)}
.tw-sf-drawer-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--sf-border)}
.tw-sf-drawer-body{flex:1 1 auto;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:16px}
.tw-sf-cart-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.tw-sf-cart-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;border:1px solid var(--sf-border);border-radius:10px}
.tw-sf-cart-info{display:flex;flex-direction:column;gap:2px;min-width:0}
.tw-sf-qty{display:flex;align-items:center;gap:6px;flex:none}
.tw-sf-qty button,.tw-sf-drawer-head button{padding:5px 10px;border-radius:8px;border:1px solid var(--sf-border);background:transparent;color:var(--sf-fg);font:inherit;font-weight:700;cursor:pointer}
.tw-sf-cart-total{display:flex;justify-content:space-between;align-items:center;font-size:18px;padding:10px 0;border-top:1px solid var(--sf-border)}
.tw-sf-checkout{display:flex;flex-direction:column;gap:10px}
.tw-sf-checkout label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
.tw-sf-checkout input{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--sf-border);background:var(--sf-bg);color:var(--sf-fg);font:inherit}
.tw-sf-err{color:#b91c1c;font-size:13px;font-weight:700;margin:0}
.tw-sf-banner{padding:10px 12px;border-radius:10px;border:1px solid var(--sf-accent);background:color-mix(in srgb,var(--sf-accent) 12%,transparent);font-size:13px;font-weight:700;margin:0}
.tw-sf-order-ok{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:12px 0}
.tw-sf-custom-block{padding:16px 20px;border-radius:var(--sf-card-r,12px);border:1px solid var(--sf-border);background:var(--sf-surface);text-align:center}
.tw-sf-custom-block.tw-sf-cb-accent{background:color-mix(in srgb,var(--sf-accent) 12%,var(--sf-surface));border-color:var(--sf-accent)}
.tw-sf-custom-block.tw-sf-cb-start{text-align:start}
.tw-sf-custom-block p{margin:0;font-size:16px;line-height:1.65}
.tw-sf-sec-title{margin:0;font-size:clamp(20px,2.4vw,26px)}
.tw-sf-footer{margin-top:24px;padding:22px 20px;border-top:1px solid var(--sf-border);display:flex;flex-direction:column;gap:14px;font-size:14px;color:var(--sf-muted)}
.tw-sf-footer strong{color:var(--sf-fg);font-size:16px}
.tw-sf-footer-top{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:16px}
.tw-sf-footer-facts,.tw-sf-footer-socials{display:flex;flex-wrap:wrap;gap:10px}
.tw-sf-footer-social{color:var(--sf-fg);text-decoration:none;font-weight:600}
@media(max-width:900px){.tw-sf-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.tw-sf-hero,.tw-sf-hero[data-layout="hero-editorial"]{grid-template-columns:1fr;text-align:center}.tw-sf-hero-visual{display:none}.tw-sf-activity-pill{margin:0 auto}}
@media(max-width:520px){.tw-sf-add-btn{width:100%}}`;
  const storeDataJs=`window.__TW_STORE_DATA=${safeJson(payload)};`;
  const appJs=`(()=>{
  const D=window.__TW_STORE_DATA||{};
  const S=D.store||{}, SP=D.spec||{}, TH=D.theme||{}, VARS=D.rootVars||{};
  const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const fmt=n=>new Intl.NumberFormat('ar-EG-u-nu-latn',{style:'currency',currency:'EGP',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(n)||0);
  const normNum=v=>String(v==null?'':v).replace(/[\\u0660-\\u0669]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[\\u06F0-\\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0)).trim();
  const normWa=v=>{const d=normNum(v).replace(/\\D/g,'').replace(/^00+/,'');if(!d)return'';return /^01\\d{9}$/.test(d)?'20'+d.slice(1):d};
  const me=SP.manual_edits||{};
  const delSet=new Set(Array.isArray(me.deleted_texts)?me.deleted_texts:[]);
  const txt=(k,fb)=>delSet.has(k)?'':(me.text_overrides&&Object.prototype.hasOwnProperty.call(me.text_overrides,k)?String(me.text_overrides[k]||''):fb);
  const blocksHtml=slot=>(Array.isArray(me.custom_blocks)?me.custom_blocks:[]).filter(b=>b&&b.slot===slot&&b.text).map(b=>\`<div class="tw-sf-custom-block tw-sf-cb-\${esc(b.tone||'neutral')} tw-sf-cb-\${esc(b.align||'center')}"><p>\${esc(b.text)}</p></div>\`).join('');
  const dbProds=Array.isArray(D.products)?D.products:[];
  const items=dbProds.length?dbProds.map(p=>({id:String(p.id),name:p.name||'',category:p.category||'عام',description:p.description||'',price:Number(p.sell_price)||0,image:p.image_url||'',stock:Number(p.stock)||0,is_example:false})):(Array.isArray(SP.sample_products)?SP.sample_products:[]).map((p,i)=>({id:'ex-'+i,name:p.name||'',category:p.category||'عام',description:p.description||'',price:Number(p.price)||0,image:'',stock:0,is_example:true}));
  const baseCats=Array.isArray(SP.categories)&&SP.categories.length?SP.categories:(TH.defaultCats||[]);
  const seen=new Set(), allCats=['الكل'];
  [...baseCats,...items.map(i=>i.category)].forEach(c=>{const t=String(c||'').trim();if(t&&!seen.has(t)){seen.add(t);allCats.push(t)}});
  let activeCat='الكل', cartOpen=false, introDone=!SP.intro_enabled, orderDone=null;
  let cart=[];try{cart=JSON.parse(localStorage.getItem('tw_zip_cart_'+(S.slug||'store'))||'[]')||[]}catch(_){}
  const saveCart=()=>{try{localStorage.setItem('tw_zip_cart_'+(S.slug||'store'),JSON.stringify(cart))}catch(_){}};
  function render(){
    const shown=activeCat==='الكل'?items:items.filter(i=>i.category===activeCat);
    const count=cart.reduce((a,b)=>a+Number(b.qty||0),0);
    const sum=cart.reduce((a,b)=>a+Number(b.price)*Number(b.qty),0);
    const brand=txt('brand_name',S.name||'متجري'), pill=txt('activity_pill',SP.activity||TH.label||''), hTitle=txt('hero_title',(SP.texts&&SP.texts.hero_title)||TH.defaultTitle||''), hSub=txt('hero_subtitle',(SP.texts&&SP.texts.hero_subtitle)||TH.defaultSub||''), hCta=txt('hero_cta',(SP.texts&&SP.texts.hero_cta)||'تسوق الآن'), prodH=txt('products_heading',''), fDesc=txt('footer_desc',S.description||'');
    const med=SP.intro_media;
    const isVid=med&&med.type==='video'&&med.url;
    const introIn=med&&med.url?(isVid?\`<video class="tw-sf-intro-blur" src="\${esc(med.url)}" muted loop playsinline></video><video class="tw-sf-intro-media" src="\${esc(med.url)}" playsinline preload="auto"></video><div class="tw-sf-intro-gate"><button type="button" class="tw-sf-enter-btn" id="enterVidBtn">ادخل المتجر</button></div>\`:\`<img class="tw-sf-intro-blur" src="\${esc(med.url)}" alt=""><div class="tw-sf-intro-img-stage"><img class="tw-sf-intro-media is-img-float" src="\${esc(med.url)}" alt="\${esc(brand)}"><div class="tw-sf-intro-shadow"></div></div>\`):\`<div class="tw-sf-intro-inner"><div class="tw-sf-handwriting">\${esc(S.name||'')}</div><div class="tw-sf-intro-line"></div></div>\`;
    const introH=SP.intro_enabled&&!introDone?\`<div id="twSfIntro" class="tw-sf-intro">\${introIn}<button type="button" class="tw-sf-skip" id="skipIntroBtn">\${isVid?'تخطي المقدمة':'تخطي'}</button></div>\`:'';
    const logoH=S.logo_url?\`<img class="tw-sf-header-logo" src="\${esc(S.logo_url)}" alt="\${esc(brand)}">\` :'';
    const cardsH=shown.length?shown.map(it=>{const can=!it.is_example&&it.stock>0;const inC=can&&cart.some(c=>c.id===it.id);const bTxt=it.is_example?'منتج مثال':(can?(inC?'تمت الإضافة للسلة ✓':'أضف للسلة'):'غير متاح');return\`<article class="tw-sf-card"><div class="tw-sf-media">\${it.image?\`<img class="tw-sf-card-img" src="\${esc(it.image)}" alt="\${esc(it.name)}" loading="lazy">\`:'<div class="tw-sf-card-art">◆</div>'}\${it.is_example?'<span class="tw-sf-example-badge">مثال</span>':''}</div><div class="tw-sf-card-body"><span class="tw-sf-card-cat">\${esc(it.category)}</span><h3>\${esc(it.name)}</h3>\${it.description?\`<p class="tw-sf-card-desc">\${esc(it.description)}</p>\`:''}<div class="tw-sf-card-foot"><strong class="tw-sf-price">\${fmt(it.price)}</strong><button type="button" class="tw-sf-add-btn\${inC?' is-added':''}" data-add="\${esc(it.id)}" \${can&&!inC?'':'disabled'}>\${esc(bTxt)}</button></div></div></article>\`}).join(''):'<p>لا توجد منتجات في هذا القسم حالياً.</p>';
    let drwBody='';
    if(orderDone){
      const lines=[\`طلب جديد من متجر: \${S.name}\`,\`الاسم: \${orderDone.name}\`,\`رقم الهاتف: \${orderDone.phone}\`,\`العنوان: \${orderDone.addr}\`,'','المنتجات:',...orderDone.items.map(i=>\`- \${i.name} × \${i.qty} — \${fmt(i.price*i.qty)}\`),'',\`الإجمالي: \${fmt(orderDone.total)}\`].join('\\n');
      const d=normWa(S.whatsapp||S.phone);const wa=d.length>=8?'https://wa.me/'+d+'?text='+encodeURIComponent(lines):'';
      drwBody=\`<div class="tw-sf-order-ok"><h3>✓ تم تجهيز طلبك</h3><p class="tw-sf-banner">مهم: لازم تأكد طلبك على واتساب علشان صاحب المتجر يستلم تفاصيله. دوس على الزرار تحت واضغط إرسال.</p><p class="tw-sf-price">\${fmt(orderDone.total)}</p>\${wa?\`<a class="tw-sf-cta" href="\${esc(wa)}" target="_blank" rel="noopener noreferrer">تأكيد الطلب على واتساب</a>\`:''}<button type="button" class="tw-sf-secondary" id="newOrdBtn">طلب جديد</button></div>\`;
    }else{
      const listH=cart.length?\`<ul class="tw-sf-cart-list">\${cart.map(c=>\`<li class="tw-sf-cart-item"><div class="tw-sf-cart-info"><strong>\${esc(c.name)}</strong><span>\${fmt(c.price*c.qty)}</span></div><div class="tw-sf-qty"><button type="button" data-dec="\${esc(c.id)}">-</button><strong>\${c.qty}</strong><button type="button" data-inc="\${esc(c.id)}">+</button><button type="button" data-del="\${esc(c.id)}">×</button></div></li>\`).join('')}</ul><div class="tw-sf-cart-total"><span>الإجمالي</span><strong>\${fmt(sum)}</strong></div>\`:'<p>السلة فارغة — أضف منتجات لبدء الطلب.</p>';
      drwBody=\`\${listH}<form id="coForm" class="tw-sf-checkout" novalidate><h3>إتمام الطلب</h3><label>الاسم *<input name="customer_name" required></label><label>رقم الهاتف *<input name="customer_phone" type="tel" dir="ltr" required></label><label>العنوان بالتفصيل *<input name="address" required></label><p class="tw-sf-err" id="coErr" hidden></p><button type="submit" class="tw-sf-cta" \${cart.length?'':'disabled'}>تأكيد الطلب</button></form>\`;
    }
    const app=document.getElementById('app');
    app.innerHTML=\`<div class="tw-sf-root" id="sfRoot">\${introH}<header class="tw-sf-header"><div class="tw-sf-brand-wrap">\${logoH}\${brand?\`<div class="tw-sf-brand">\${esc(brand)}</div>\`:''}</div><button type="button" class="tw-sf-cart-btn" id="cartBtn"><span>السلة</span><span class="tw-sf-cart-count">\${count}</span></button></header><main class="tw-sf-main">\${blocksHtml('before_hero')}<section class="tw-sf-hero" data-layout="\${esc(SP.layout_id||TH.defaultLayout||'hero-split')}"><div class="tw-sf-hero-copy">\${pill?\`<span class="tw-sf-activity-pill">\${esc(pill)}</span>\`:''}\${hTitle?\`<h1>\${esc(hTitle)}</h1>\`:''}\${hSub?\`<p>\${esc(hSub)}</p>\`:''}\${hCta?\`<div><button type="button" class="tw-sf-cta" id="shopNowBtn">\${esc(hCta)}</button></div>\`:''}</div></section>\${blocksHtml('after_hero')}<nav class="tw-sf-cats">\${allCats.map(c=>\`<button type="button" class="tw-sf-cat\${activeCat===c?' is-active':''}" data-cat="\${esc(c)}">\${esc(c)}</button>\`).join('')}</nav>\${blocksHtml('before_products')}\${prodH?\`<h2 class="tw-sf-sec-title">\${esc(prodH)}</h2>\`:''}<section id="twSfProducts" class="tw-sf-grid">\${cardsH}</section>\${blocksHtml('after_products')}</main>\${blocksHtml('before_footer')}<footer class="tw-sf-footer"><div class="tw-sf-footer-top"><div><strong>\${esc(S.name||'')}</strong>\${fDesc?\`<p>\${esc(fDesc)}</p>\`:''}\${S.city||S.working_hours?\`<div class="tw-sf-footer-facts">\${S.city?\`<span>\${esc(S.city)}</span>\`:''}\${S.working_hours?\`<span>\${esc(S.working_hours)}</span>\`:''}</div>\`:''}</div></div>\${D.serverPaid?'':'<div><span>مدعوم بواسطة تاجر ويب</span></div>'}</footer><div class="tw-sf-backdrop" id="sfBackdrop" \${cartOpen?'':'hidden'}></div><aside class="tw-sf-drawer\${cartOpen?' is-open':''}"> <div class="tw-sf-drawer-head"><strong>السلة والطلب</strong><button type="button" id="closeCartBtn">×</button></div><div class="tw-sf-drawer-body">\${drwBody}</div></aside></div>\`;
    const r=document.getElementById('sfRoot');if(r)Object.keys(VARS).forEach(k=>r.style.setProperty(k,VARS[k]));
  }
  render();
  if(SP.intro_enabled&&!introDone){
    const med=SP.intro_media;
    if(!med||med.type!=='video'){setTimeout(()=>{if(!introDone){introDone=true;render()}},med&&med.type==='image'?3000:2500)}
  }
  document.addEventListener('click',e=>{
    const t=e.target;
    if(t.id==='skipIntroBtn'){introDone=true;render();return}
    if(t.id==='enterVidBtn'){const v=document.querySelector('.tw-sf-intro-media');const g=document.querySelector('.tw-sf-intro-gate');if(g)g.hidden=true;if(v&&v.play){v.onended=()=>{introDone=true;render()};v.play().catch(()=>{introDone=true;render()})}return}
    if(t.id==='shopNowBtn'){const el=document.getElementById('twSfProducts');if(el)el.scrollIntoView({behavior:'smooth'});return}
    if(t.closest('#cartBtn')){cartOpen=!cartOpen;render();return}
    if(t.id==='closeCartBtn'||t.id==='sfBackdrop'){cartOpen=false;render();return}
    if(t.id==='newOrdBtn'){orderDone=null;cartOpen=false;render();return}
    const catB=t.closest('[data-cat]');if(catB){activeCat=catB.dataset.cat;render();return}
    const addB=t.closest('[data-add]');if(addB){const it=items.find(x=>x.id===addB.dataset.add);if(it&&!it.is_example&&it.stock>0&&!cart.some(c=>c.id===it.id)){cart.push({id:it.id,name:it.name,price:it.price,stock:it.stock,qty:1});saveCart();render();const cb=document.getElementById('cartBtn');if(cb){cb.classList.remove('is-shaking');void cb.offsetWidth;cb.classList.add('is-shaking')}}return}
    const incB=t.closest('[data-inc]');if(incB){const c=cart.find(x=>x.id===incB.dataset.inc);if(c&&c.qty<c.stock){c.qty++;saveCart();render()}return}
    const decB=t.closest('[data-dec]');if(decB){const i=cart.findIndex(x=>x.id===decB.dataset.dec);if(i>=0){if(cart[i].qty>1)cart[i].qty--;else cart.splice(i,1);saveCart();render()}return}
    const delB=t.closest('[data-del]');if(delB){cart=cart.filter(x=>x.id!==delB.dataset.del);saveCart();render();return}
  });
  document.addEventListener('submit',e=>{
    if(e.target&&e.target.id==='coForm'){
      e.preventDefault();
      const fd=new FormData(e.target);
      const name=String(fd.get('customer_name')||'').trim();
      const phone=normNum(fd.get('customer_phone')||'').replace(/[\\s-]/g,'');
      const addr=String(fd.get('address')||'').trim();
      const err=document.getElementById('coErr');
      if(name.length<2||normWa(phone).length<8||addr.length<5){if(err){err.textContent='تأكد من الاسم ورقم الهاتف والعنوان.';err.hidden=false}return}
      orderDone={name,phone,addr,items:cart.slice(),total:cart.reduce((a,b)=>a+b.price*b.qty,0)};
      cart=[];saveCart();render();
    }
  });
})();`;
  const vercelJson=JSON.stringify({cleanUrls:true,trailingSlash:false,headers:[{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'}]}]},null,2);
  return [
    {name:'index.html',content:indexHtml},
    {name:'style.css',content:styleCss},
    {name:'store-data.js',content:storeDataJs},
    {name:'app.js',content:appJs},
    {name:'vercel.json',content:vercelJson}
  ];
}
