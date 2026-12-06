# zakaty-web
زكاتي — نسخة الويب من تطبيق حساب الزكاة (حسابات مستخدمين + تزامن)

## الاختبارات

مجموعة اختبارات انحدار (jsdom) في مجلد `tests/` بتشغّل `index.html`
الحقيقية وتسوق الـ DOM الفعلي:

```bash
cd tests
npm ci
npm test
```

التفاصيل في `tests/README.md`. ملف `.github/workflows/test.yml` بيشغّلها على
كل push / PR لـ `main` — وهو **البوابة**: النشر على GitHub Pages بيتم بأداة
دفع snapshot مش بـ Actions، فلازم الـ workflow يكون أخضر (أو `npm test`
محليًا) قبل أي push، ولازم `tests/` و `.github/workflows/` يكونوا ضمن
الـ manifest بتاع الـ push.
