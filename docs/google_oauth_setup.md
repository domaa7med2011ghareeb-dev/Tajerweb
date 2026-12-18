# خطوات إعداد تسجيل الدخول بجوجل (Google OAuth) في تاجر ويب

## 1) إنشاء OAuth Client في Google Cloud Console
1. افتح [Google Cloud Console](https://console.cloud.google.com/) وأنشئ مشروعًا جديدًا أو اختر مشروعك الحالي.
2. انتقل إلى **APIs & Services ← OAuth consent screen**:
   - اختر **External**.
   - اكتب اسم التطبيق: **تاجر ويب / Tajer Web**، والبريد الإلكتروني للدعم.
   - في **Authorized domains** أضف `supabase.co` ودومين موقعك على Vercel.
   - احفظ وفعّل الشاشة (وعند الجاهزية اضغط **Publish App** ليتمكن أي مستخدم من الدخول وليس المختبرين فقط).
3. انتقل إلى **APIs & Services ← Credentials ← Create Credentials ← OAuth client ID**:
   - نوع التطبيق (**Application type**): **Web application**.
   - الاسم: `Tajer Web Supabase`.
   - في **Authorized JavaScript origins**: أضف رابط موقعك على Vercel (مثل `https://your-project.vercel.app`) و`http://localhost` للتجربة المحلية إن احتجت.
   - في **Authorized redirect URIs** أضف عنوان الـ Callback الرسمي لمشروع Supabase بدقة:
     ```
     https://qoerwgbyjkhicsdugjec.supabase.co/auth/v1/callback
     ```
4. انسخ **Client ID** و**Client Secret** (تُوضع في لوحة Supabase فقط، **ممنوع** وضع أي سر داخل كود الموقع).

## 2) تفعيل Google Provider في Supabase
1. افتح مشروع Supabase (`qoerwgbyjkhicsdugjec`) ← **Authentication ← Providers ← Google**.
2. فعّل **Enable Sign in with Google**.
3. الصق **Client ID** و**Client Secret** من الخطوة السابقة واضغط **Save**.

## 3) ضبط روابط التحويل (URL Configuration) في Supabase
1. انتقل إلى **Authentication ← URL Configuration**:
   - **Site URL**: ضع رابط موقعك الرسمي على Vercel (مثل `https://your-project.vercel.app`).
   - **Redirect URLs**: أضف:
     - `https://your-project.vercel.app/**`
     - وأي رابط Preview تستخدمه للاختبار.
2. **ملاحظة:** لا تُعدّل `vercel.json` بأي مفاتيح سرية؛ التوجيه يتم عبر Supabase ثم العودة إلى `location.origin + location.pathname`، والدالة `handle_new_user()` (في `010_demo_cleanup.sql`) تنشئ صف `profiles` وتلتقط اسم المستخدم من جوجل تلقائيًا.
