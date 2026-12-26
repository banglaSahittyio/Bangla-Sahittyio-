# সেটআপ
1. github.com ও dash.cloudflare.com-এ ফ্রি অ্যাকাউন্ট খুলুন (দুটিতেই 2FA চালু করুন)।
2. GitHub repository-তে এই ফোল্ডারের ভেতরের সব ফাইল ও functions ফোল্ডার আপলোড করে Commit করুন।
3. Cloudflare: Workers & Pages > Pages > GitHub repository যুক্ত করুন। Framework: None, Build command: খালি, Output directory: /
4. Cloudflare: Storage & Databases > D1 > Create (নাম bangla-sahittyo)। Console-এ schema.sql-এর লেখা পেস্ট করে Execute করুন।
5. Pages প্রজেক্ট > Settings > Bindings > Add > D1 database। Variable name: DB
6. Settings > Variables and Secrets-এ দুটি Secret দিন: ADMIN_PASSWORD (১২+ অক্ষর), SESSION_SECRET (৩২+ এলোমেলো অক্ষর)।
7. Deployments থেকে Retry/Redeploy করুন। তারপর আপনার-ঠিকানা.pages.dev/admin খুলুন।

পাসওয়ার্ড কখনো GitHub-এ লিখবেন না। লোগো: assets/logo.png
