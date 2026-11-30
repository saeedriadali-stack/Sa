# خدمة المساعد الصحي الذكي

خادم صغير يستقبل وصف الأعراض من التطبيق، يرسله إلى Claude، ويعيد إجابة منظّمة. وجوده ضروري لأن مفتاح الذكاء الاصطناعي سرّي ولا يجوز وضعه في تطبيق يعمل على أجهزة الناس.

## التفعيل من المتصفح (بدون حاسوب)

النشر يتم تلقائياً من GitHub عبر `.github/workflows/ai-worker.yml`. المطلوب منك أربع قيم تضعها في إعدادات المستودع.

### ١. مفتاح Anthropic

من <https://platform.claude.com> أنشئ مفتاح API (يحتاج رصيداً مدفوعاً)، وضع حداً أقصى للإنفاق الشهري.

### ٢. حساب Cloudflare

1. أنشئ حساباً مجانياً من <https://dash.cloudflare.com/sign-up>.
2. افتح **Workers & Pages** مرة واحدة واختر اسم النطاق الفرعي `workers.dev` حين يُطلب.
3. انسخ **Account ID** من الصفحة نفسها.
4. من **My Profile ← API Tokens ← Create Token** اختر القالب **Edit Cloudflare Workers** وانسخ الرمز.

### ٣. أسرار المستودع

في GitHub: **Settings ← Secrets and variables ← Actions ← Secrets ← New repository secret**، ثلاث مرات:

| الاسم | القيمة |
|---|---|
| `ANTHROPIC_API_KEY` | مفتاح Anthropic |
| `CLOUDFLARE_API_TOKEN` | رمز Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | معرّف الحساب |

### ٤. شغّل النشر

تبويب **Actions ← Deploy AI assistant ← Run workflow**. حين ينتهي يظهر عنوان الخدمة في سجلّه، مثل `https://saydaliyati-ai.<اسمك>.workers.dev`.

### ٥. اربط التطبيق

**Settings ← Secrets and variables ← Actions ← Variables ← New repository variable**: الاسم `AI_ENDPOINT` والقيمة عنوان الخدمة. ثم **Actions ← Publish ← Run workflow**.

بعدها يعمل زر «حلّل الأعراض» لكل من عنده اتصال بالإنترنت.

## التشغيل من حاسوب (بديل)

```bash
cd server/ai-worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npm run deploy
```

## التكلفة والحماية

- كل تحليل يكلّف مبلغاً صغيراً يُخصم من رصيدك في Anthropic. النموذج المستخدم `claude-opus-5-5`.
- **ضع حداً أقصى للإنفاق الشهري** من لوحة Anthropic قبل نشر الخدمة.
- الخدمة ترفض الطلبات التي لا تأتي من موقع التطبيق (`ALLOWED_ORIGIN` في `wrangler.toml`)، لكن هذا لا يوقف من يتعمّد إساءة الاستخدام. فعّل **Rate limiting** للخدمة من لوحة Cloudflare.
- إن غيّرت عنوان التطبيق (نطاق خاص مثلاً) فحدّث `ALLOWED_ORIGIN` وأعد النشر.

## ما تفعله الخدمة للسلامة

- ترفع الحالات الخطرة إلى «طارئة» وتوجّه للإسعاف 101.
- لا تقترح إلا مواد تُصرف بدون وصفة وموجودة في دليل التطبيق، وبحد أقصى ثلاثة، ولا شيء في الحالات الطارئة.
- لا تذكر جرعات.
- لا تحفظ ما يكتبه الناس.
