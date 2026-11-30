# خدمة المساعد الصحي الذكي

خادم صغير يستقبل وصف الأعراض من التطبيق، يرسله إلى Claude، ويعيد إجابة منظّمة. وجوده ضروري لأن مفتاح الذكاء الاصطناعي سرّي ولا يجوز وضعه في تطبيق يعمل على أجهزة الناس.

## ما تحتاجه

1. **مفتاح Anthropic API** من <https://platform.claude.com> (يحتاج رصيداً مدفوعاً).
2. **حساب Cloudflare** مجاني من <https://dash.cloudflare.com/sign-up>.
3. حاسوب عليه Node.js.

## التشغيل

```bash
cd server/ai-worker
npm install
npx wrangler login                          # يفتح المتصفح لتسجيل الدخول في Cloudflare
npx wrangler secret put ANTHROPIC_API_KEY   # الصق المفتاح حين يُطلب
npm run deploy
```

يطبع الأمر الأخير عنوان الخدمة، مثل `https://saydaliyati-ai.<اسمك>.workers.dev`.

## ربط التطبيق بالخدمة

1. في مستودع GitHub: **Settings ← Secrets and variables ← Actions ← Variables ← New repository variable**، بالاسم `AI_ENDPOINT` والقيمة عنوان الخدمة.
2. في ملف `.github/workflows/deploy.yml` غيّر السطر `- run: npm run build` إلى:

```yaml
      - run: npm run build
        env:
          VITE_AI_ENDPOINT: ${{ vars.AI_ENDPOINT }}
```

بعد النشر التالي يعمل زر «حلّل الأعراض».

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
