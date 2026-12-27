# إعداد رسائل البريد الإلكتروني وروابط التحويل في Supabase (تاجر ويب)

> **سبب المشكلة اللي ظهرت في الإيميل:**
> 1. لو رابط التأكيد فتح `localhost` في المتصفح، فالسبب إن **Site URL** في لوحة Supabase لسه مضبوط على `http://localhost:3000`.
> 2. لو الرسالة بتوصل بشكل واسم **Supabase Auth**، فالسبب إن قوالب الرسائل الافتراضية في Supabase مكتوبة باسم Supabase وبتستخدم نص إنجليزي عام من غير علامة **تاجر ويب**.

---

## 1) إصلاح مشكلة `localhost` نهائيًا (URL Configuration)
1. افتح لوحة مشروعك في Supabase (`qoerwgbyjkhicsdugjec`).
2. من القائمة الجانبية ادخل على: **Authentication ← URL Configuration**.
3. عدّل **Site URL** إلى رابط موقعك الرسمي بدقة (بدون `/` في الآخر أو معها):
   ```text
   https://tajerweb.vercel.app
   ```
4. في **Redirect URLs** أضف الروابط دي:
   ```text
   https://tajerweb.vercel.app/**
   https://*.vercel.app/**
   ```
5. احذف أي رابط `localhost` لو مش بتحتاجه للتطوير، واضغط **Save changes**.

---

## 2) تحويل شكل رسالة التأكيد إلى **تاجر ويب** (Email Templates)
من القائمة الجانبية ادخل على: **Authentication ← Emails ← Templates ← Confirm signup**:

### عنوان الرسالة (Subject heading)
```text
رمز تأكيد حسابك في تاجر ويب: {{ .Token }}
```

### محتوى الرسالة (Message body — HTML جاهز للنسخ)
> لاحظ أن هذا القالب يعرض **رمز التحقق المكوّن من 6 أرقام (`{{ .Token }}`)** بوضوح ليكتبه المستخدم في شاشة `#verify-email` مباشرة بدون الخروج من التطبيق، ويعرض أيضًا زر رابط التأكيد (`{{ .ConfirmationURL }}`) كبديل يعمل مباشرة على `tajerweb.vercel.app`.

```html
<!doctype html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:24px;background:#F5F1EA;font-family:Tahoma,Arial,sans-serif;color:#2B2B2B;direction:rtl;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFDF8;border:1px solid #E2D9C6;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#2B2B2B;color:#F5F1EA;padding:20px 24px;text-align:center;">
        <img src="https://tajerweb.vercel.app/images/brand-logo.png" alt="شعار تاجر ويب" width="64" height="64" style="display:block;margin:0 auto 10px;border-radius:14px;border:2px solid #B8A27A;">
        <div style="font-size:22px;font-weight:700;">تاجر ويب — Tajer Web</div>
        <div style="font-size:13px;color:#E2D9C6;margin-top:4px;">منصة المتاجر المجانية للتجار الصغيرين والأسر المنتجة</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;text-align:right;line-height:1.7;">
        <h2 style="margin:0 0 12px;font-size:20px;color:#2B2B2B;">أهلًا بك في تاجر ويب!</h2>
        <p style="margin:0 0 16px;font-size:15px;">لتأكيد حسابك وفتح لوحة التاجر، اكتب رمز التحقق التالي في صفحة التأكيد بالموقع:</p>
        <div style="margin:18px 0;padding:16px;background:#F5F1EA;border:2px dashed #B8A27A;border-radius:12px;text-align:center;direction:ltr;">
          <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#2B2B2B;font-family:monospace;">{{ .Token }}</span>
        </div>
        <p style="margin:0 0 16px;font-size:14px;color:#6B6258;">أو اضغط مباشرة على الزر التالي لتأكيد البريد تلقائيًا:</p>
        <div style="text-align:center;margin:20px 0;">
          <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 26px;background:#B8A27A;color:#2B2B2B;text-decoration:none;border-radius:999px;font-weight:700;font-size:15px;">تأكيد حسابي في تاجر ويب</a>
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#6B6258;">إذا لم تطلب إنشاء حساب في تاجر ويب، يمكنك تجاهل هذه الرسالة بأمان.</p>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 3) قالب استعادة كلمة المرور (Reset password)
من **Authentication ← Emails ← Templates ← Reset password**:

### عنوان الرسالة (Subject heading)
```text
استعادة كلمة المرور — تاجر ويب
```

### محتوى الرسالة (Message body — HTML جاهز للنسخ)
```html
<!doctype html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:24px;background:#F5F1EA;font-family:Tahoma,Arial,sans-serif;color:#2B2B2B;direction:rtl;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFDF8;border:1px solid #E2D9C6;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#2B2B2B;color:#F5F1EA;padding:20px 24px;text-align:center;">
        <img src="https://tajerweb.vercel.app/images/brand-logo.png" alt="شعار تاجر ويب" width="64" height="64" style="display:block;margin:0 auto 10px;border-radius:14px;border:2px solid #B8A27A;">
        <div style="font-size:22px;font-weight:700;">تاجر ويب — Tajer Web</div>
        <div style="font-size:13px;color:#E2D9C6;margin-top:4px;">منصة المتاجر المجانية للتجار الصغيرين والأسر المنتجة</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;text-align:right;line-height:1.7;">
        <h2 style="margin:0 0 12px;font-size:20px;color:#2B2B2B;">إعادة تعيين كلمة المرور</h2>
        <p style="margin:0 0 16px;font-size:15px;">وصلنا طلب لإعادة تعيين كلمة المرور الخاصة بحسابك في <strong>تاجر ويب</strong>.</p>
        <p style="margin:0 0 16px;font-size:14px;color:#6B6258;">اضغط على الزر التالي لاختيار كلمة مرور جديدة:</p>
        <div style="text-align:center;margin:22px 0;">
          <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 28px;background:#B8A27A;color:#2B2B2B;text-decoration:none;border-radius:999px;font-weight:700;font-size:15px;">تعيين كلمة مرور جديدة</a>
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#6B6258;">إذا لم تطلب تغيير كلمة المرور، تجاهل هذه الرسالة بأمان ولن يتغير أي شيء في حسابك.</p>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 4) ملاحظة مهمّة عن اسم وعنوان المُرسِل (Sender)
- في الخطة المجانية الافتراضية لـ Supabase، عنوان البريد المُرسِل بيكون `noreply@mail.app.supabase.io` (ومعدل الإرسال محدود بـ ~2 رسالة في الساعة تقريبًا).
- لو عايز اسم البريد نفسه يظهر مثلًا `تاجر ويب <noreply@yourdomain>` وبدون حد ساعتَي ضيّق أثناء التحكيم:
  1. ادخل في Supabase على **Authentication ← Notifications / Email ← SMTP Settings** وفعل **Custom SMTP** (مثلاً حساب مجاني على **Resend** أو **Brevo**).
  2. اكتب **Sender name** = `تاجر ويب` (Tajer Web).
  3. بدون Custom SMTP: القالب اللي فوق هيغيّر **عنوان الرسالة وشكلها ومحتواها بالكامل لتاجر ويب** فور الحفظ!
