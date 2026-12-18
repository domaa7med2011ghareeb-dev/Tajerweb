// يطلّع بيانات التجربة الحقيقية (من create_demo_workspace) كـ JSON لاستخدامها في اختبار المتصفح
const {Client}=require('pg');const fs=require('fs');
(async()=>{
 const c=new Client({user:'root',database:'tw_test',host:'/var/run/postgresql'});await c.connect();
 const uid=require('crypto').randomUUID();
 await c.query('insert into auth.users(id,is_anonymous) values($1,true)',[uid]);
 await c.query('begin');await c.query('set local role authenticated');
 await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:uid,role:'authenticated',is_anonymous:true})]);
 const sid=(await c.query('select public.create_demo_workspace() id')).rows[0].id;
 const out={uid,store:(await c.query('select id,name,slug,template_id,store_type,phone,whatsapp,is_active,created_at,is_demo from public.stores where id=$1',[sid])).rows[0]};
 for(const t of ['products','orders','expenses','manual_sales']){out[t]=(await c.query(`select *, ${['expenses','manual_sales'].includes(t)?'date::text as d2':'1 as d2'} from public.${t} where store_id=$1`,[sid])).rows;out[t].forEach(r=>{if(r.d2!==1)r.date=r.d2;delete r.d2})}
 out.order_items=(await c.query('select oi.* from public.order_items oi join public.orders o on o.id=oi.order_id where o.store_id=$1',[sid])).rows;
 out.stats={};
 for(const [k,f,t] of [['today',0,0],['week',6,0],['month',29,0]]) out.stats[k]=(await c.query("select public.store_stats($1,current_date-$2::int,current_date-$3::int,120) s",[sid,f,t])).rows[0].s;
 await c.query('commit');
 fs.writeFileSync('demo-data.json',JSON.stringify(out));
 console.log('exported',Object.keys(out).map(k=>k+':'+(Array.isArray(out[k])?out[k].length:'obj')).join(' '));
 await c.end();
})();
