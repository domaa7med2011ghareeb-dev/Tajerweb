const WA='201008261916';
const IG='tajerrweb';
const DIR={ar:'rtl',en:'ltr',de:'ltr',fr:'ltr'};
const LANG_NAMES={ar:'العربية',en:'English',de:'Deutsch',fr:'Français'};
// سعر صرف: كم جنيه مصري = وحدة واحدة من العملة. عدّلها يدوي دايماً.
const CURS=[{code:'EGP',rate:1},{code:'USD',rate:50.5},{code:'EUR',rate:58.5},{code:'KWD',rate:164},{code:'SAR',rate:13.5},{code:'AED',rate:13.75}];
const PAY=['Vodafone Cash','InstaPay'];
// ثوابت الباقات والحدود وسعر الإطلاق (مصدر واحد للحقيقة في الواجهة — مطابقة لـ 018_zip_prices_cleanup.sql)
const PLAN_LIMITS={
  FREE_PRODUCT_LIMIT:200,
  FREE_ZIP_DAYS:0,
  MERCHANT_SUB_PRICE:0,
  MERCHANT_LIST_SUB_PRICE:0,
  MERCHANT_MAX_STORES:3,
  MERCHANT_ZIP_PRICE:199,
  MERCHANT_LIST_ZIP_PRICE:199,
  PLUS_SUB_PRICE:599,
  PLUS_LIST_SUB_PRICE:999,
  PLUS_MAX_STORES:15,
  PLUS_ZIP_PRICE:299,
  PLUS_LIST_ZIP_PRICE:299,
  PRO_SUB_PRICE:1499,
  PRO_LIST_SUB_PRICE:2499,
  PRO_MAX_STORES:null,
  PRO_ZIP_PRICE:350,
  PRO_LIST_ZIP_PRICE:350,
  PRO_FREE_EXPORTS_MO:3,
  LAUNCH_ENDS_AT:'2027-03-31T23:59:59Z'
};
const TPL=[
 {id:'restaurant',egp:2500,c1:'#D9B98A',c2:'#6B4A2B'},
 {id:'clinic',egp:2500,c1:'#BFD8D2',c2:'#2F6F66'},
 {id:'store',egp:4500,c1:'#E9D5C8',c2:'#8A4B3A'},
 {id:'portfolio',egp:1800,c1:'#D7D2E8',c2:'#4B4080'},
 {id:'realestate',egp:3500,c1:'#CFD9E3',c2:'#2E4A66'},
 {id:'gym',egp:2500,c1:'#E3D2D2',c2:'#7A2E2E'},
 {id:'salon',egp:2000,c1:'#EBD9E4',c2:'#8A3F6E'},
 {id:'agency',egp:3500,c1:'#D8DDC6',c2:'#4E5E2A'},
 {id:'education',egp:3000,c1:'#DCE6D2',c2:'#3D6B3A'},
 {id:'carrental',egp:3000,c1:'#E7E0C7',c2:'#7A6420'}
];
