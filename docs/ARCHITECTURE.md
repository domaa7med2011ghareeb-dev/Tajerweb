# معمارية مشروع تاجر ويب (Tajer Web)

## 1) نظرة عامة على الطبقات (Architecture Layers)
يعتمد المشروع على معمارية **Static SPA + Managed BaaS (Supabase)** بدون أدوات بناء (No Build Step) وبدون أُطر عمل خارجية، مع فصل صارم بين العرض والمنطق وطبقة البيانات:

1. **طبقة العرض والتوجيه (`index.html` + `style.css` + `js/views.js`):**
   - تطبيق صفحة واحدة (SPA) يوجّه الشاشات عبر `location.hash` (`#home`, `#dashboard`, `#store-<slug>`, `#admin`, `#about`, `#settings`, `#login`, `#register`, `#reset-password`, `#account`).
   - الهوية البصرية للمتاجر العشرة تُطبّق عبر السمة `data-tpl` ومتغيرات CSS في `style.css` بدون أي `inline style` في هويات القوالب، مع متغير `--fz` للتحكم الفوري في حجم الخط دون إعادة رسم الصفحة.
   - سياسة أمان المحتوى الصارمة (`vercel.json` → CSP): تمنع `script-src 'self'` أي سكربت مضمّن (`inline script`) أو تحميل من CDN خارجي.
2. **طبقة إدارة الحالة ومنطق الواجهة (`js/state.js` + `js/auth.js` + `js/store.js` + `js/dash*.js` + `js/admin.js` + `js/orders.js` + `js/main.js`):**
   - كل البيانات الحساسة أو القابلة للتعديل تُمرّر عبر دوال تعقيم موحّدة: `esc()` للنصوص داخل HTML و`safeUrl()` / `safeCssUrl()` للروابط.
3. **طبقة البيانات والأمن (`Supabase: PostgreSQL + Auth + Storage`):**
   - القاعدة هي مصدر الحقيقة الوحيد للأسعار والتكاليف والمخزون وحدود الباقات (`enforce_store_limit`, `enforce_free_plan_limit`, `place_order`, `store_stats`, `store_analytics`).
   - كل جدول محمي بـ **Row Level Security (RLS)** وصلاحيات الأعمدة (`GRANT UPDATE (full_name, phone)` على `profiles`)، بينما قراءة الزائر محصورة في Views آمنة (`public_stores`, `public_products`).

---

## 2) دور ملفات JavaScript (مرتّبة حسب تحميل `index.html`)
| الملف | المسؤولية الرئيسية |
|---|---|
| `js/vendor/supabase.js` | نسخة محلية من `@supabase/supabase-js` (رخصة MIT) بدون تتبع خارجي. |
| `js/config.js` | الإعدادات العامة (`SUPABASE_URL`, `SUPABASE_KEY` القابل للنشر فقط، `SITE_URL`). |
| `js/supabase-client.js` | تهيئة العميل `window.sb` مع حفظ الجلسة والتقاط العودة من OAuth. |
| `js/data.js` | الثوابت المحلية: `WA`، `IG`، العملات وأسعار الصرف (`CURS`)، القوالب (`TPL`)، واللغات (`DIR`, `LANG_NAMES`). |
| `js/i18n.js` | قاموس النصوص الموحد بالأربع لغات (`ar` افتراضي، `en`، `de`، `fr`) + نصوص سياسة الخصوصية `POLICY`. |
| `js/state.js` | الحالة المركزية `state`، تفضيلات المتصفح (`tw_prefs`)، دوال `esc()` و`safeUrl()`، تنسيق العملات، التحقق من السوشيال والـ slug، وحالة الأدوار (`isDemoSession`, `isAdminUser`). |
| `js/auth.js` | تسجيل الدخول/الحساب، تأكيد الإيميل، Google OAuth، الدخول المجهول لوضع التجربة (بمهلة 15ث وإعادة محاولة)، تنظيف مساحة التجربة قبل الخروج، ومزامنة الجلسة مع حماية `authSeq`. |
| `js/store.js` | إنشاء المتجر وتحويل العربي إلى slug لاتيني فوريًا، تغيير الرابط (بحد 3/يوم)، تحميل المتجر العام `#store-<slug>`، سلة الشراء، واستدعاء `place_order`. |
| `js/dash.js` | هيكل لوحة التاجر، تبديل المتجر والتبويبات، الفترة الزمنية (`today` / `week` / `month` كآخر 30 يومًا)، وملخص KPIs + رسم الأداء المالي. |
| `js/dash-analytics.js` | مركز القرارات: رسم الترند اليومي SVG، جدول أكثر 5 منتجات مبيعًا، التوصيات الذكية، حاسبة التسعير للأسر المنتجة، وتصدير CSV محمي من Formula Injection. |
| `js/dash-products.js` | إدارة المنتجات (CRUD) ورفع صور المنتجات في Storage بحد 2MB مع التحقق من النوع والحجم. |
| `js/dash-orders.js` | قائمة الطلبات بالبحث والتصفية والصفحات، وتحديث الحالة مع تحذير إلغاء الطلب وإرجاع المخزون في القاعدة. |
| `js/dash-finance.js` | إدارة المصاريف ومبيعات المحل اليدوية (`manual_sales`) وحساب التكلفة تلقائيًا. |
| `js/dash-profile.js` | تعديل ملف المتجر العام (الشعار، الوصف، المواعيد، المدينة، يوزرنيمات السوشيال). |
| `js/zip.js` | مولّد PKZIP قياسي في المتصفح (بدون مكتبات خارجية أو CDN) + توليد حزمة الموقع المستقل للمتجر (`index.html`, `style.css`, `store-data.js`, `app.js`, `README.txt`). |
| `js/dash-export.js` | عرض الباقات الثلاث (`merchant` / `plus` / `pro`)، طلب التصدير عبر `request_export`، وتنزيل الـ ZIP بعد موافقة الأدمن عبر `get_export_data`. |
| `js/admin.js` | لوحة إدارة المنصة `#admin` (الأدمن فقط): مؤشرات المنصة، تفعيل/إيقاف المتاجر، باقات المستخدمين، طلبات التصدير، ومراقبة أخطاء الواجهة. |
| `js/views.js` | قوالب الشاشات (الرئيسية، القوالب، الديمو، الحسابات، المتجر العام، `#about`، نوافذ تأكيد الخروج، شريط Accessibility). |
| `js/orders.js` | إرسال طلبات القوالب التجريبية إلى `submit_template_lead`، التتبع العام عبر `track_event`، ومراقبة أخطاء المتصفح عبر `log_client_error` بدون بيانات شخصية. |
| `js/main.js` | موجّه `render()`، تحديث `syncA11yUi()` بدون إعادة رسم الصفحة، وإدارة أحداث النقر والنماذج ولوحة المفاتيح (`Escape`, `Tab`, أسهم التبويبات). |

---

## 3) تدفق البيانات والحالة و`render()`
1. عند بدء التشغيل في `js/main.js`: تُحمّل التفضيلات من `localStorage.tw_prefs` ← يُنفّذ `render()` الأول ← `trackRoute()` ← `initErrorMonitoring()` ← `initAuth()`.
2. في `auth.js`: يحمل `authSeq` رقمًا متسلسلًا في كل انتقال للجلسة لمنع استجابات الشبكة المتأخرة (`getSession` أو `loadProfile` قديمة) من الكتابة فوق جلسة أحدث (مثل دخول الزائر السريع). وعند تغيّر `uid` تُصفّر `resetUserWorkspaceState()` كل بيانات الذاكرة فورًا.
3. الدوال الجزئية السريعة (`syncA11yUi()`, `updatePricingCalcOutput()`, `positionAcctMenu()`) تحدّث DOM مباشرة بدون استدعاء `render()` الكاملة للحفاظ على موضع التركيز وحالة النماذج.

---

## 4) نموذج الصلاحيات والأمن (RLS & RPC Security)
| الدور | الصلاحيات والحدود |
|---|---|
| **الزائر (`anon`)** | يقرأ فقط `public_stores` و`public_products` (للمتاجر النشطة وبدون `owner_id` أو `cost_price` أو `plan`) وجدول `plans` و`templates`. يتفاعل فقط عبر دوال مقيدة بحدود معدل: `place_order`، `submit_template_lead`، `track_event`، `log_client_error`. |
| **زائر التجربة (`authenticated` + `is_anonymous_user()`)** | يدخل عبر Anonymous Sign-In ويجهّز متجرًا واحدًا (`is_demo = true`) عبر `create_demo_workspace()`. ممنوع من رفع صور في Storage، وممنوع من تغيير `slug`، ومقيد بسقوف الصفوف (`100` مصروف/مبيعة، `200` طلب). عند الخروج تُحذف مساحته بدالة `delete_my_demo_workspace()`. |
| **التاجر المسجّل (`authenticated`, `role = 'merchant'`)** | معزول كليًا بـ `owns_store(store_id)`: يقرأ/يعدّل منتجاته وطلباته ومصاريفه ومبيعاته فقط. لا يملك تعديل `profiles.role` أو `profiles.plan` (`GRANT UPDATE (full_name, phone)` فقط) ولا يملك تعديل `stores.plan`/`is_active`/`owner_id` (محمية في `stores_guard`). الحد الافتراضي 3 متاجر و15 منتجًا للباقة العادية. |
| **الأدمن (`role = 'admin'`)** | تتحقق منه `public.is_admin()` داخل قاعدة البيانات في دوال `admin_overview`، `admin_list_stores`، `admin_toggle_store_active`، `admin_list_users`، `admin_set_user_plan`، `approve_export`، `reject_export`، و`admin_list_client_errors`. التعيين يتم عبر SQL Editor فقط. |

---

## 5) سياسة الاختبارات
- **فحص الصيغة والترجمة:** `node --check js/*.js` وفحص تطابق جميع المفاتيح في `i18n.js` بين `ar`/`en`/`de`/`fr`.
- **اختبارات SQL على PostgreSQL 16 حقيقي (`tools/sql-tests/`):** إعادة بناء قاعدة `tw_test` وتطبيق `schema.sql` و`001..011` مع إعادة تشغيل أحدث migration للتحقق من idempotency، واختبار العزل وRLS وحدود المعدل والتزامن وتوقيت القاهرة.
- **اختبارات المتصفح الحقيقي (`tools/browser-tests/` عبر Playwright + `mock-supabase.js`):** اختبار السلوك الفعلي لكل شاشة وأمر (`data-act`) ونموذج، والـ computed styles، والطلب الكامل من المتجر حتى تحديث إحصائيات لوحة التاجر، على الدسكتوب والموبايل `390px` بالأربع لغات والأربعة ثيمات.

---

## 6) حدود معروفة وتطوير مستقبلي (Known Limitations & Roadmap)
1. **تقسيم الواجهة والمكوّنات:** ما زال `js/views.js` يحتوي على قوالب متعددة داخل ملف واحد؛ عند التوسع يُنصح بفصله إلى وحدات مستقلة لكل شاشة (مثل `views-auth.js`, `views-store.js`) مع إدخال أداة تجميع خفيفة اختياريًا لاحقًا.
2. **حدود الاختبارات الحالية:** اختبارات Playwright تستخدم `mock-supabase.js` محليًا لاختبار سلوك الواجهة بسرعة وحتمية، بينما اتصال Supabase Cloud الفعلي وGoogle OAuth الفعلي يحتاجان اختبارات Smoke يدوية أو بيئة staging متصلة قبل كل إطلاق.
3. **مراقبة الأخطاء:** النظام الحالي خفيف ويحفظ آخر الأخطاء في `client_errors` بسقف `500/يوم` مع عرضها في `#admin`، ولا يرسل تنبيهات فورية (Webhook/Email) عند ارتفاع نسبة الأعطال.
4. **التحمّل لمستخدمين كُثر (Scale):** مع زيادة المستخدمين على الخطة المجانية لـ Supabase، ستحتاج دالة التنظيف الانتهازي في `create_demo_workspace` و`analytics_events` إلى جدولته عبر `pg_cron` بدل التنظيف داخل طلبات المستخدمين، مع إضافة فهارس إضافية ومراقبة حدود Anonymous Auth Rate Limits.
