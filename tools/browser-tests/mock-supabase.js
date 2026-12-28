// Mock خفيف لـ supabase-js يتحقن في المتصفح وقت الاختبار (Playwright). مش بيتنشر مع الموقع.
// البيانات (window.__DEMO_DATA) طالعة من create_demo_workspace الحقيقية على Postgres.
(function(){
  const CFG=window.__MOCK_CFG||{};
  const D=window.__DEMO_DATA;
  const calls=window.__CALLS=[];
  const listeners=[];
  const note=(t,a)=>calls.push({t,a:a===undefined?null:a});
  let session=null;
  let hasWs=!!CFG.hasWorkspace;
  let ordersExtra=[];
  const storeOverrides={};
  const deletedStoreIds=new Set();
  const uid=D.uid;
  const extraStores=Array.isArray(CFG.extraStores)?CFG.extraStores.map(x=>Object.assign({owner_id:uid,template_id:D.store.template_id,store_type:'store',city:'القاهرة',is_active:true,is_demo:false},x)):[];
  const isAdminSession=()=>CFG.initialSession==='admin'||(session&&session.user&&session.user.email==='admin@test.com');
  const mkUser=(anon,email)=>({id:uid,email:email||null,is_anonymous:!!anon,app_metadata:anon?{provider:'anonymous'}:{provider:'email'}});
  const mkSession=(anon,email)=>({access_token:'tok',refresh_token:'ref',expires_at:Math.floor(Date.now()/1000)+3600,user:mkUser(anon,email)});
  if(CFG.initialSession==='anon') session=mkSession(true);
  if(CFG.initialSession==='real') session=mkSession(false,'real@test.com');
  if(CFG.initialSession==='admin') session=mkSession(false,'admin@test.com');

  const adminStores=[
    Object.assign({id:D.store.id,name:D.store.name,slug:D.store.slug,template_id:D.store.template_id,store_type:D.store.store_type||'store',city:D.store.city||'القاهرة',is_active:true,is_demo:false,owner_id:uid,owner_name:'تاجر حقيقي',owner_plan:'merchant',products_count:D.products.length,orders_count:D.orders.length}),
    {id:'22222222-2222-2222-2222-222222222222',name:'مخبوزات البيت السعيد',slug:'happy-bakery-demo',template_id:'restaurant',store_type:'store',city:'الإسكندرية',is_active:true,is_demo:true,owner_id:'33333333-3333-3333-3333-333333333333',owner_name:'زائر تجريبي',owner_plan:'merchant',products_count:4,orders_count:2}
  ];
  const adminUsers=[
    {id:uid,full_name:'أدهم تاجر',email:'merchant@test.com',role:'merchant',plan:CFG.userPlan||'merchant',stores_count:1},
    {id:'44444444-4444-4444-4444-444444444444',full_name:'سارة للأعمال اليدوية',email:'sara@test.com',role:'merchant',plan:'plus',stores_count:2}
  ];
  const plansRows=[
    {id:'merchant',name_ar:'التاجر العادي',subscription_price:0,list_price:0,launch_price:0,effective_subscription_price:0,max_stores:3,export_price:199,export_list_price:199,export_launch_price:199,effective_export_price:199,launch_ends_at:'2027-03-31T23:59:59Z',is_launch_active:true,free_exports_per_month:0,sort_order:1},
    {id:'plus',name_ar:'تاجر بلس',subscription_price:599,list_price:999,launch_price:599,effective_subscription_price:599,max_stores:15,export_price:299,export_list_price:299,export_launch_price:299,effective_export_price:299,launch_ends_at:'2027-03-31T23:59:59Z',is_launch_active:true,free_exports_per_month:0,sort_order:2},
    {id:'pro',name_ar:'تاجر برو',subscription_price:1499,list_price:2499,launch_price:1499,effective_subscription_price:1499,max_stores:null,export_price:350,export_list_price:350,export_launch_price:350,effective_export_price:350,launch_ends_at:'2027-03-31T23:59:59Z',is_launch_active:true,free_exports_per_month:3,sort_order:3}
  ];
  const adminExports=[
    {id:'55555555-5555-5555-5555-555555555555',user_id:uid,store_id:D.store.id,plan:'merchant',price:199,is_free:false,status:'pending',created_at:new Date().toISOString(),download_count:0}
  ];
  let userExports=CFG.userExports?CFG.userExports.slice():[];
  const emit=(ev,s)=>setTimeout(()=>listeners.forEach(cb=>{try{cb(ev,s)}catch(e){console.error(e)}}),0);
  const delay=ms=>new Promise(r=>setTimeout(r,ms));

  const auth={
    async getSession(){return {data:{session},error:null}},
    onAuthStateChange(cb){listeners.push(cb);setTimeout(()=>cb('INITIAL_SESSION',session),0);return {data:{subscription:{unsubscribe(){}}}}},
    async signInAnonymously(){
      note('signInAnonymously');
      if(CFG.anonMode==='hang') return new Promise(()=>{});
      await delay(CFG.latency||30);
      if(CFG.anonMode==='disabled') return {data:{user:null,session:null},error:{code:'anonymous_provider_disabled',message:'Anonymous sign-ins are disabled',status:422}};
      if(CFG.anonMode==='rate') return {data:{user:null,session:null},error:{code:'over_request_rate_limit',message:'Request rate limit reached',status:429}};
      session=mkSession(true);emit('SIGNED_IN',session);return {data:{user:session.user,session},error:null};
    },
    async signInWithOAuth({provider,options}){
      note('signInWithOAuth',{provider,options});await delay(CFG.latency||20);
      if(CFG.oauthMode==='fail') return {data:null,error:{message:'oauth failed',status:500}};
      if(CFG.oauthMode==='denied') return {data:null,error:{message:'access_denied',status:400}};
      return {data:{provider,url:'https://accounts.google.com/o/oauth2/auth'},error:null};
    },
    async signInWithPassword({email}){
      note('signInWithPassword',{email});
      if(CFG.loginMode==='unconfirmed') return {data:{user:null,session:null},error:{code:'email_not_confirmed',message:'Email not confirmed',status:400}};
      session=mkSession(false,email);emit('SIGNED_IN',session);return {data:{user:session.user,session},error:null};
    },
    async signOut(){note('signOut');session=null;hasWs=false;emit('SIGNED_OUT',null);return {error:null}},
    async signUp(args){
      note('signUp',args);
      return {data:{user:{id:uid,email:args&&args.email},session:null},error:null};
    },
    async verifyOtp({email,token,type}){
      note('verifyOtp',{email,token,type});await delay(CFG.latency||20);
      if(token!=='123456') return {data:{user:null,session:null},error:{code:'otp_expired',message:'Token has expired or is invalid',status:403}};
      session=mkSession(false,email);emit('SIGNED_IN',session);return {data:{user:session.user,session},error:null};
    },
    async resend(args){note('resend',args);return {error:null}},
    async resetPasswordForEmail(email,opts){note('resetPasswordForEmail',{email,opts});return {error:null}},
    async updateUser(){return {data:{},error:null}}
  };

  let rpcCount=0;
  async function rpc(name,args){
    note('rpc:'+name,args);await delay(CFG.latency||30);
    if(name==='touch_last_seen') return {data:null,error:null};
    if(name==='get_plans_pricing') return {data:plansRows,error:null};
    if(name==='create_demo_workspace'){
      rpcCount++;
      if(CFG.rpcMode==='fail') return {data:null,error:{message:'boom',status:500}};
      if(CFG.rpcMode==='busy') return {data:null,error:{message:'الخدمة مزدحمة الآن، حاول بعد قليل',status:400}};
      if(CFG.rpcMode==='stale_once'&&rpcCount===1) return {data:null,error:{message:'insert or update on table "profiles" violates foreign key constraint',status:409}};
      hasWs=true;return {data:D.store.id,error:null};
    }
    if(name==='delete_my_demo_workspace'){
      if(!session||!session.user||!session.user.is_anonymous) return {data:null,error:{message:'هذه العملية متاحة لحسابات التجربة فقط',status:403}};
      const had=hasWs;hasWs=false;return {data:had,error:null};
    }
    if(name==='delete_my_store'){
      if(!session||!session.user||session.user.is_anonymous) return {data:null,error:{message:'auth_required',status:401}};
      const sid=args&&args.p_store_id;
      const exists=tableRows('stores').some(r=>String(r.id)===String(sid)&&String(r.owner_id)===String(uid));
      if(!exists) return {data:null,error:{message:'store_not_found',status:404}};
      deletedStoreIds.add(String(sid));
      if(String(sid)===String(D.store.id)) hasWs=false;
      return {data:true,error:null};
    }
    if(name==='bulk_import_products'){
      const sid=args&&args.p_store_id;
      const items=Array.isArray(args&&args.p_items)?args.p_items:[];
      const st=tableRows('stores').find(r=>String(r.id)===String(sid)&&String(r.owner_id)===String(uid));
      if(!st) return {data:null,error:{message:'store_forbidden',status:403}};
      const plan=(adminUsers[0]&&adminUsers[0].plan)||CFG.userPlan||'merchant';
      const hasPaidZip=userExports.some(e=>e&&e.store_id===sid&&e.status==='paid'&&!e.is_free);
      if(st.is_demo||(plan==='merchant'&&!hasPaidZip)){
        const existing=prodRows.filter(p=>String(p.store_id)===String(sid)).length;
        const avail=Math.max(0,200-existing);
        if(items.length>avail) return {data:null,error:{message:`limit_exceeded:${avail}`,status:400}};
      }
      for(const it of items){
        const nm=String((it&&it.name)||'').trim();
        if(!nm||/^[=+\-@\t\r]/.test(nm)||/<script|javascript:|onerror=|onload=/i.test(nm)) return {data:null,error:{message:'unsafe_text',status:400}};
      }
      items.forEach(it=>{
        prodRows.unshift(Object.assign({id:'new-'+Math.random().toString(36).slice(2),store_id:sid,is_active:true,created_at:new Date().toISOString()},it));
      });
      return {data:{inserted:items.length},error:null};
    }
    if(name==='store_stats'){
      const f=new Date(args.p_from),t=new Date(args.p_to);const days=Math.round((t-f)/86400000);
      const key=days===0?'today':(days<=6?'week':'month');return {data:computeLiveStats(key),error:null};
    }
    if(name==='store_analytics'){
      const pDays=Math.max(1,Math.min(90,Number(args.p_days)||30));
      const key=pDays===1?'today':(pDays<=7?'week':'month');
      const st=computeLiveStats(key);
      const rev=Number(st.revenue)||0,cost=Number(st.cost)||0,exp=Number(st.expenses)||0,prof=Number(st.profit)||0;
      const daily=[];
      const now=new Date();
      for(let i=pDays-1;i>=0;i--){
        const dt=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);
        const ymd=dt.toISOString().slice(0,10);
        const factor=i===0?1:0;
        daily.push({day:ymd,revenue:factor?rev:0,cost:factor?cost:0,expenses:factor?exp:0,profit:factor?prof:0,orders:factor?(Number(st.orders)||0):0});
      }
      const pmap=prodById();
      const agg={};
      itemRows.forEach(oi=>{
        const ord=orderRows.find(o=>o.id===oi.order_id);
        if(!ord||ord.status==='cancelled'||!oi.product_id) return;
        const a=agg[oi.product_id]||(agg[oi.product_id]={qty:0,rev:0,cost:0});
        a.qty+=Number(oi.quantity)||0;
        a.rev+=(Number(oi.quantity)||0)*(Number(oi.unit_price)||0);
        a.cost+=(Number(oi.quantity)||0)*(Number(oi.unit_cost)||0);
      });
      saleRows.forEach(m=>{
        if(!m.product_id) return;
        const a=agg[m.product_id]||(agg[m.product_id]={qty:0,rev:0,cost:0});
        a.qty+=Number(m.quantity)||0;
        a.rev+=(Number(m.quantity)||0)*(Number(m.unit_price)||0);
        a.cost+=(Number(m.quantity)||0)*(Number(m.unit_cost)||0);
      });
      const top_products=Object.keys(agg).map(pid=>{
        const pr=pmap[pid]||{};
        const a=agg[pid];
        return {id:pid,name:pr.name||'منتج',qty:a.qty,revenue:a.rev,cost:a.cost,profit:a.rev-a.cost,margin_pct:a.rev>0?Math.round(((a.rev-a.cost)/a.rev)*1000)/10:0,stock:pr.stock||0};
      }).sort((x,y)=>y.revenue-x.revenue).slice(0,5);
      const outCnt=prodRows.filter(p=>p.is_active&&Number(p.stock)===0).length;
      const lowCnt=prodRows.filter(p=>p.is_active&&Number(p.stock)>=1&&Number(p.stock)<=3).length;
      const activeOrders=orderRows.filter(o=>o.status!=='cancelled');
      const onlineRev=activeOrders.reduce((s,o)=>s+(Number(o.total)||0),0);
      return {data:{
        summary:{
          from:daily[0]?daily[0].day:'',to:daily[daily.length-1]?daily[daily.length-1].day:'',days:pDays,
          revenue:rev,cost:cost,expenses:exp,profit:prof,
          margin_pct:rev>0?Math.round((prof/rev)*1000)/10:0,
          orders:Number(st.orders)||0,new_orders:Number(st.new_orders)||0,
          cancelled_orders:orderRows.filter(o=>o.status==='cancelled').length,
          avg_order_value:activeOrders.length?Math.round((onlineRev/activeOrders.length)*100)/100:0,
          low_stock_count:lowCnt,out_of_stock_count:outCnt
        },
        daily,
        top_products
      },error:null};
    }
    if(name==='admin_overview'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      return {data:{
        total_users:3,real_users:adminUsers.length,demo_users:1,
        total_stores:adminStores.length,
        active_stores:adminStores.filter(s=>s.is_active&&!s.is_demo).length,
        demo_stores:adminStores.filter(s=>s.is_demo).length,
        total_orders:D.orders.length,
        total_revenue:D.orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+(Number(o.total)||0),0),
        pending_exports:adminExports.filter(e=>e.status==='pending').length
      },error:null};
    }
    if(name==='admin_list_stores'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const q=String((args&&args.p_query)||'').trim().toLowerCase();
      const rows=adminStores.filter(s=>!q||s.name.toLowerCase().includes(q)||s.slug.toLowerCase().includes(q)||s.owner_name.toLowerCase().includes(q));
      return {data:{total:rows.length,rows},error:null};
    }
    if(name==='admin_toggle_store_active'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const st=adminStores.find(s=>s.id===args.p_store_id);
      if(st) st.is_active=!!args.p_active;
      return {data:null,error:null};
    }
    if(name==='admin_list_users'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const q=String((args&&args.p_query)||'').trim().toLowerCase();
      const rows=adminUsers.filter(u=>!q||u.full_name.toLowerCase().includes(q)||u.email.toLowerCase().includes(q));
      return {data:{total:rows.length,rows},error:null};
    }
    if(name==='admin_set_user_plan'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const u=adminUsers.find(x=>x.id===args.p_user);
      if(u){u.plan=args.p_plan;adminStores.forEach(s=>{if(s.owner_id===u.id)s.owner_plan=args.p_plan})}
      return {data:null,error:null};
    }
    if(name==='approve_export'||name==='reject_export'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const nextSt=name==='approve_export'?'paid':'rejected';
      const ex=adminExports.find(e=>e.id===args.p_order_id&&e.status==='pending');
      if(ex) ex.status=nextSt;
      const ux=userExports.find(e=>e.id===args.p_order_id&&e.status==='pending');
      if(ux){ux.status=nextSt;if(nextSt==='paid')ux.paid_at=new Date().toISOString();}
      return {data:null,error:null};
    }
    if(name==='request_export'){
      if(!session||!session.user) return {data:null,error:{message:'غير مصرح',status:401}};
      if(session.user.is_anonymous) return {data:null,error:{message:'متجر التجربة لا يدعم التصدير',status:400}};
      const curPlan=(adminUsers[0]&&adminUsers[0].plan)||CFG.userPlan||'merchant';
      const pl=plansRows.find(p=>p.id===curPlan)||plansRows[0];
      const existPend=userExports.find(e=>e.store_id===args.p_store_id&&e.status==='pending');
      if(existPend) return {data:{order_id:existPend.id,status:existPend.status,price:existPend.price,is_free:existPend.is_free,plan:existPend.plan,existing:true},error:null};
      if(pl.id!=='pro'){
        const existPaid=userExports.find(e=>e.store_id===args.p_store_id&&e.status==='paid'&&e.plan!=='pro');
        if(existPaid) return {data:{order_id:existPaid.id,status:existPaid.status,price:existPaid.price,is_free:existPaid.is_free,plan:existPaid.plan,existing:true},error:null};
      }
      const freeUsed=userExports.filter(e=>e.is_free&&e.status==='paid').length;
      const isFree=pl.free_exports_per_month>0&&freeUsed<pl.free_exports_per_month;
      const price=isFree?0:pl.export_price;
      const status=isFree?'paid':'pending';
      const oid='exp-'+Date.now()+'-'+Math.random().toString(36).slice(2,6);
      const row={id:oid,user_id:uid,store_id:args.p_store_id,plan:pl.id,price,is_free:isFree,status,created_at:new Date().toISOString(),paid_at:isFree?new Date().toISOString():null,download_count:0};
      userExports.unshift(row);
      adminExports.unshift(row);
      return {data:{order_id:oid,status,price,is_free:isFree,plan:pl.id,existing:false},error:null};
    }
    if(name==='get_export_data'){
      if(!session||!session.user) return {data:null,error:{message:'غير مصرح',status:401}};
      if(session.user.is_anonymous) return {data:null,error:{message:'التصدير متاح للحسابات المسجلة فقط',status:400}};
      const ex=userExports.find(e=>e.id===args.p_order_id);
      if(!ex) return {data:null,error:{message:'الطلب غير موجود',status:404}};
      if(ex.status!=='paid') return {data:null,error:{message:'الطلب لم يُدفع بعد',status:403}};
      if(ex.plan==='pro'&&ex.download_count>=1) return {data:null,error:{message:'تم استخدام هذا الطلب بالفعل، اطلب تصديرًا جديدًا',status:400}};
      ex.download_count=(ex.download_count||0)+1;
      const st=Object.assign({},D.store,storeOverrides[D.store.id]||{});
      const safeStore={id:st.id,name:st.name,slug:st.slug,template_id:st.template_id,field:st.field,phone:st.phone,whatsapp:st.whatsapp,logo_url:st.logo_url,store_type:st.store_type};
      const safeProds=prodRows.filter(p=>p.is_active).map(p=>({id:p.id,name:p.name,description:p.description,image_url:p.image_url,sell_price:p.sell_price,stock:p.stock}));
      return {data:{order_id:ex.id,store:safeStore,products:safeProds},error:null};
    }
    if(name==='admin_list_client_errors'){
      if(!isAdminSession()) return {data:null,error:{message:'غير مصرح',status:403}};
      const grp=new Map();
      errRows.forEach(e=>{
        const k=e.message+'|'+e.source+'|'+e.route;
        const cur=grp.get(k)||{message:e.message,source:e.source,route:e.route,occurrences:0,last_seen:e.created_at};
        cur.occurrences++;cur.last_seen=e.created_at;grp.set(k,cur);
      });
      const rows=[...grp.values()].reverse().slice(0,Number((args&&args.p_limit)||50));
      return {data:rows,error:null};
    }
    if(name==='submit_template_lead'){leadRows.push(args);return {data:'lead-'+leadRows.length,error:null}}
    if(name==='track_event'){eventRows.push(args);return {data:null,error:null}}
    if(name==='log_client_error'){
      errRows.push({message:String((args&&args.p_message)||''),source:String((args&&args.p_source)||''),route:String((args&&args.p_route)||'home'),lang:String((args&&args.p_lang)||'ar'),created_at:new Date().toISOString()});
      return {data:null,error:null};
    }
    if(name==='slug_available') return {data:true,error:null};
    if(name==='ai_quota_status'){
      if(!session||!session.user) return {data:{allowed:false,reason:'auth',plan:'merchant',unlimited:false,daily_limit:0,used:0,remaining:0,pct:0},error:null};
      if(session.user.is_anonymous) return {data:{allowed:false,reason:'demo',plan:'merchant',unlimited:false,daily_limit:0,used:0,remaining:0,pct:0},error:null};
      const curPlan=(adminUsers[0]&&adminUsers[0].plan)||CFG.userPlan||'merchant';
      if(curPlan==='pro') return {data:{allowed:true,reason:'ok',plan:'pro',tier_mode:'architect',unlimited:true,daily_limit:null,used:0,remaining:null,pct:100},error:null};
      if(curPlan==='plus') return {data:{allowed:true,reason:'ok',plan:'plus',tier_mode:'standard',unlimited:false,daily_limit:15,used:3,remaining:12,pct:80},error:null};
      return {data:{allowed:false,reason:'plan_locked',plan:'merchant',tier_mode:'locked',unlimited:false,daily_limit:0,used:0,remaining:0,pct:0},error:null};
    }
    if(name==='get_ai_workspace'){
      return {data:{project:null,files:[],messages:[]},error:null};
    }
    if(name==='get_ai_preview'){
      if(!session||!session.user) return {data:null,error:{message:'غير مصرح',status:401}};
      return {data:{project:{id:args.p_project_id,title:D.store.name},files:[{path:'index.html',content:'<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="storeApp"><h1>'+D.store.name+'</h1></div></body></html>'},{path:'style.css',content:'body{font-family:sans-serif}'}]},error:null};
    }
    if(name==='reset_ai_workspace'){
      return {data:true,error:null};
    }
    if(name==='place_order'){
      ordersExtra.push(args);
      const oid='00000000-0000-0000-0000-'+String(100+ordersExtra.length).padStart(12,'0');
      const pmap=prodById();
      let tot=0,cost=0;
      (args.p_items||[]).forEach(it=>{
        const pr=pmap[it.product_id];
        if(!pr) return;
        const q=Math.max(1,Number(it.quantity)||1);
        pr.stock=Math.max(0,(Number(pr.stock)||0)-q);
        tot+=q*(Number(pr.sell_price)||0);
        cost+=q*(Number(pr.cost_price)||0);
        itemRows.push({id:'oi-'+Math.random().toString(36).slice(2),order_id:oid,product_id:pr.id,quantity:q,unit_price:Number(pr.sell_price)||0,unit_cost:Number(pr.cost_price)||0});
      });
      orderRows.unshift({id:oid,store_id:args.p_store_id,customer_name:args.p_name,customer_phone:args.p_phone,address:args.p_address,status:'new',total:tot,created_at:new Date().toISOString()});
      extraStats.rev+=tot;extraStats.cost+=cost;extraStats.orders+=1;extraStats.newOrders+=1;
      return {data:oid,error:null};
    }
    return {data:null,error:{message:'unknown rpc '+name}};
  }

  const prodRows=D.products.map(p=>Object.assign({},p));
  const orderRows=D.orders.map(o=>Object.assign({},o));
  const itemRows=D.order_items.map(i=>Object.assign({},i));
  const expRows=D.expenses.map(e=>Object.assign({},e));
  const saleRows=D.manual_sales.map(m=>Object.assign({},m));
  const errRows=[];
  const leadRows=[];
  const eventRows=[];
  const initialOrderStatus=Object.fromEntries(D.orders.map(o=>[o.id,o.status]));
  const extraStats={rev:0,cost:0,exp:0,orders:0,newOrders:0};
  const prodById=()=>Object.fromEntries(prodRows.map(p=>[p.id,p]));
  function computeLiveStats(key){
    const base=(D.stats&&D.stats[key])||{revenue:0,cost:0,expenses:0,profit:0,orders:0,new_orders:0};
    let revDelta=extraStats.rev,costDelta=extraStats.cost,newDelta=extraStats.newOrders;
    D.orders.forEach(orig=>{
      const cur=orderRows.find(o=>o.id===orig.id);
      if(!cur) return;
      if(orig.status==='new'&&cur.status!=='new') newDelta--;
      if(orig.status!=='cancelled'&&cur.status==='cancelled'){
        const its=itemRows.filter(i=>i.order_id===orig.id);
        revDelta-=its.reduce((s,i)=>s+(Number(i.quantity)||0)*(Number(i.unit_price)||0),0);
        costDelta-=its.reduce((s,i)=>s+(Number(i.quantity)||0)*(Number(i.unit_cost)||0),0);
      }
    });
    const rev=Math.round(((Number(base.revenue)||0)+revDelta)*100)/100;
    const cost=Math.round(((Number(base.cost)||0)+costDelta)*100)/100;
    const exp=Math.round(((Number(base.expenses)||0)+extraStats.exp)*100)/100;
    return {
      revenue:rev,cost:cost,expenses:exp,profit:Math.round((rev-cost-exp)*100)/100,
      orders:(Number(base.orders)||0)+extraStats.orders,
      new_orders:Math.max(0,(Number(base.new_orders)||0)+newDelta)
    };
  }
  function tableRows(t){
    if(t==='profiles') return [{id:uid,full_name:CFG.profileName||(isAdminSession()?'أدمن المنصة':(hasWs?'زائر تجريبي':'')),role:isAdminSession()?'admin':'merchant',plan:(adminUsers[0]&&adminUsers[0].plan)||CFG.userPlan||'merchant'}];
    if(t==='plans') return plansRows.map(p=>Object.assign({},p));
    if(t==='templates') return [];
    if(t==='export_orders') return isAdminSession()?adminExports.map(e=>Object.assign({},e)):userExports.map(e=>Object.assign({},e));
    const baseStore=Object.assign({owner_id:uid},D.store,storeOverrides[D.store.id]||{});
    const rawList=hasWs?[baseStore,...extraStores]:[...extraStores];
    const s=rawList.filter(r=>!deletedStoreIds.has(String(r.id)));
    if(t==='stores') return s;
    if(t==='public_stores') return s.map(({owner_id,is_demo,...r})=>r);
    if(!hasWs) return [];
    const pm=prodById();
    if(t==='products') return prodRows;
    if(t==='public_products') return prodRows.filter(p=>p.is_active).map(({cost_price,...r})=>r);
    if(t==='orders') return orderRows;
    if(t==='order_items') return itemRows.map(i=>Object.assign({},i,{products:{name:(pm[i.product_id]||{}).name}}));
    if(t==='expenses') return expRows;
    if(t==='manual_sales') return saleRows.map(m=>Object.assign({},m,{products:{name:(pm[m.product_id]||{}).name}}));
    return [];
  }
  const cmp=(a,b)=>{const na=Number(a),nb=Number(b);if(a!==''&&b!==''&&!isNaN(na)&&!isNaN(nb)&&!/^\d{4}-\d\d-\d\d/.test(String(a))) return na-nb;return String(a)<String(b)?-1:String(a)>String(b)?1:0};
  function from(table){
    const st={filters:[],order:null,range:null,single:null,count:false,op:'select'};
    const b={
      select(c,o){st.count=!!(o&&o.count);return b},
      insert(p){st.op='insert';st.payload=p;return b},
      update(p){st.op='update';st.payload=p;return b},
      delete(){st.op='delete';return b},
      eq(c,v){st.filters.push(r=>String(r[c])===String(v));return b},
      neq(c,v){st.filters.push(r=>String(r[c])!==String(v));return b},
      lte(c,v){st.filters.push(r=>cmp(r[c],v)<=0);return b},
      gte(c,v){st.filters.push(r=>cmp(r[c],v)>=0);return b},
      in(c,arr){st.filters.push(r=>arr.includes(r[c]));return b},
      or(expr){const parts=expr.split(',').map(x=>x.split('.ilike.'));st.filters.push(r=>parts.some(([c,v])=>String(r[c]||'').toLowerCase().includes(v.replace(/%/g,'').toLowerCase())));return b},
      order(c,o){st.order={c,asc:!o||o.ascending!==false};return b},
      range(a,z){st.range=[a,z];return b},
      limit(){return b},
      single(){st.single='single';return b},
      maybeSingle(){st.single='maybe';return b},
      then(res,rej){return run().then(res,rej)}
    };
    async function run(){
      note('from:'+table+':'+st.op);await delay(CFG.latency||30);
      let rows=tableRows(table).filter(r=>st.filters.every(f=>f(r)));
      if(st.op==='update'||st.op==='insert'||st.op==='delete'){
        if(st.op==='update'){
          rows=rows.map(r=>{
            if(table==='stores'&&r.id) storeOverrides[r.id]=Object.assign(storeOverrides[r.id]||{},st.payload);
            if(table==='orders'&&st.payload&&st.payload.status){
              const was=r.status,next=st.payload.status;
              if(!Object.prototype.hasOwnProperty.call(initialOrderStatus,r.id)){
                if(was==='new'&&next!=='new') extraStats.newOrders=Math.max(0,extraStats.newOrders-1);
                if(was!=='cancelled'&&next==='cancelled'){
                  const its=itemRows.filter(i=>i.order_id===r.id);
                  extraStats.rev-=its.reduce((s,i)=>s+(Number(i.quantity)||0)*(Number(i.unit_price)||0),0);
                  extraStats.cost-=its.reduce((s,i)=>s+(Number(i.quantity)||0)*(Number(i.unit_cost)||0),0);
                }
              }
              if(was!=='cancelled'&&next==='cancelled'){
                const pm=prodById();
                itemRows.filter(i=>i.order_id===r.id).forEach(i=>{if(pm[i.product_id])pm[i.product_id].stock+=Number(i.quantity)||0});
              }
            }
            return Object.assign(r,st.payload);
          });
        }
        if(st.op==='insert'){
          const added=[].concat(st.payload).map(p=>Object.assign({id:'new-'+Math.random().toString(36).slice(2),created_at:new Date().toISOString()},p));
          if(table==='products') added.forEach(p=>{if(p.is_active===undefined)p.is_active=true;prodRows.unshift(p)});
          if(table==='expenses') added.forEach(e=>{expRows.unshift(e);extraStats.exp+=Number(e.amount)||0});
          if(table==='manual_sales') added.forEach(m=>{saleRows.unshift(m);extraStats.rev+=(Number(m.quantity)||0)*(Number(m.unit_price)||0);extraStats.cost+=(Number(m.quantity)||0)*(Number(m.unit_cost)||0)});
          rows=added;
        }
        if(st.op==='delete'){
          const ids=new Set(rows.map(r=>r.id));
          if(table==='products'){for(let i=prodRows.length-1;i>=0;i--)if(ids.has(prodRows[i].id))prodRows.splice(i,1)}
          if(table==='expenses'){for(let i=expRows.length-1;i>=0;i--)if(ids.has(expRows[i].id)){extraStats.exp-=Number(expRows[i].amount)||0;expRows.splice(i,1)}}
          if(table==='manual_sales'){for(let i=saleRows.length-1;i>=0;i--)if(ids.has(saleRows[i].id)){const m=saleRows[i];extraStats.rev-=(Number(m.quantity)||0)*(Number(m.unit_price)||0);extraStats.cost-=(Number(m.quantity)||0)*(Number(m.unit_cost)||0);saleRows.splice(i,1)}}
        }
      }
      if(st.order) rows.sort((x,y)=>{const c=cmp(x[st.order.c],y[st.order.c]);return st.order.asc?c:-c});
      const count=rows.length;
      if(st.range) rows=rows.slice(st.range[0],st.range[1]+1);
      if(st.single==='single'){return rows.length===1?{data:rows[0],error:null}:{data:null,error:{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned'}}}
      if(st.single==='maybe') return {data:rows[0]||null,error:null};
      return {data:rows,count:st.count?count:null,error:null};
    }
    return b;
  }
  const storage={from(bkt){return {upload:async(p)=>({data:{path:p},error:null}),getPublicUrl:(p)=>({data:{publicUrl:`https://qoerwgbyjkhicsdugjec.supabase.co/storage/v1/object/public/${bkt||'product-images'}/${p||'img.jpg'}`}})}}};
  window.supabase={createClient(){return {auth,rpc,from,storage}}};
})();
