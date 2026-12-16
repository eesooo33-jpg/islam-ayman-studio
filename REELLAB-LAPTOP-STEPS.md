# خطوات على اللاب: تجهيز Reel Lab عشان يشتغل كـ"واجهة تانية" جوه Islam Ayman Studio

الملف ده للجلسة اللي هتشتغل على اللاب، في فولدر `D:\claude cod\reelab`. كل التعديلات دي **في كود Reel Lab نفسه**، ولازم تفضل على اللاب: ما تترفعش على مستودع Studio لأنه عام.
Reel Lab لازم يفضل شغّال لوحده زي النهارده بالظبط لو اتفتح من غير Studio.

## اللي Studio عمله بالفعل (على الفرع `reellab-section`)
- فوق في الهيدر فيه اختيار بين **"إسلام أيمن ستوديو"** و**"ريل لاب"**، وكل واحد بيعرض واجهته.
- واجهة ريل لاب ليها **شريط أيقونات على الجنب** بنفس شكل Studio: أيقونات زجاجية زي الآيفون، والأسامي بتطلع لما تقف عليه بالماوس.
- الأيقونات بيرسمها Studio. Reel Lab بس بيقول أقسامه إيه، وكل قسم ياخد أنهي أيقونة.
- صفحة كل قسم هي صفحة Reel Lab نفسها بكل تفاصيلها، بتظهر جوه Studio على الشاشة كلها.

## المطلوب في Reel Lab
خد نسخة احتياطية من الفولدر الأول.

### 1) مكان البيانات والبورت (من الخطة اللي فاتت)
- `store.py`، وأي مكان بيقرا `data/config.json` أو قاعدة البيانات أو الميديا: لو متغيّر البيئة `REELLAB_DATA_DIR` موجود، يستخدمه بدل فولدر `data`. ولو مش موجود، يفضل زي ما هو.
- `main.py`:
  - يقرا `REELLAB_PORT` و`REELLAB_HOST`، والافتراضي `8765` و`127.0.0.1`.
  - ما يفتحش المتصفح لو `REELLAB_NO_BROWSER=1`.

### 2) قايمة الأقسام: `GET /studio-nav.json`
- ضيف route بيرجّع JSON بأقسام Reel Lab بالترتيب اللي يظهر في الشريط. مثال للشكل (الأقسام الحقيقية حسب Reel Lab):
  ```json
  [
    {"id": "reels",    "label": "الريلز",    "label_en": "Reels",    "path": "/reels",    "icon": "reels"},
    {"id": "publish",  "label": "النشر",     "label_en": "Publish",  "path": "/publish",  "icon": "publish"},
    {"id": "schedule", "label": "المواعيد",  "label_en": "Schedule", "path": "/schedule", "icon": "schedule"},
    {"id": "stories",  "label": "الستوريز",  "label_en": "Stories",  "path": "/stories",  "icon": "stories"},
    {"id": "settings", "label": "الإعدادات", "label_en": "Settings", "path": "/settings", "icon": "settings"}
  ]
  ```
- `icon` لازم يكون واحد من دول، ولكل واحد شكل جاهز في Studio:
  `home` `reels` `publish` `schedule` `stories` `analytics` `accounts` `library` `templates` `ideas` `captions` `music` `inbox` `settings`
- `path` لازم يكون عنوان على Reel Lab نفسه ويبدأ بـ `/`. Studio بيتجاهل أي لينك لموقع تاني.
- لو الواجهة بتتنقل بالـ hash، زي `#/reels`، اكتب `"/#/reels"`.

### 3) كل قسم يتفتح من لينك مباشر
- لما Studio يفتح `http://127.0.0.1:8765/schedule`، لازم يظهر قسم المواعيد على طول.
- لو الواجهة صفحة واحدة بتبدّل الأقسام بـ JavaScript، خلّيها تقرا الـ path أو الـ hash أول ما تفتح وتعرض القسم المطلوب.

### 4) وضع "جوه Studio": `?embed=studio`
Studio بيفتح كل صفحة ومعاها `?embed=studio`، ولو البرنامج بالإنجليزي كمان `&lang=en`. لما الـ parameter ده موجود:
- **خبّي القايمة/الشريط الجانبي بتاع Reel Lab والهيدر بتاعه**، لأن شريط Studio هو اللي بيتنقل بين الأقسام.
- كل تفاصيل الصفحة تفضل زي ما هي.
- (اختياري، عشان يبقى شكل واحد) خلّي خلفية الصفحة غامقة وشفافة شوية، والكروت بزوايا مدوّرة كبيرة (حوالي 20px)، واللون الأساسي بنفسجي `#9333ea`.
- خلّي اختيار الـ embed يتحفظ وانت بتتنقل جوه Reel Lab: يا إما الروابط الداخلية تحتفظ بـ `?embed=studio`، يا إما يتحفظ في `sessionStorage`.

### 5) جرّب
1. شغّل `python main.py` لوحده: لازم يشتغل زي النهارده بالظبط.
2. افتح `http://127.0.0.1:8765/studio-nav.json` في المتصفح: لازم يرجّع القايمة.
3. افتح `http://127.0.0.1:8765/<أي قسم>?embed=studio`: لازم يظهر القسم من غير قايمة Reel Lab.
4. من فولدر Studio على اللاب:
   ```
   git fetch origin reellab-section
   git checkout reellab-section
   npm install
   npx electron .
   ```
5. دوس **ريل لاب** فوق ← أيقونة **ربط Reel Lab بالبرنامج** ← **اختار فولدر Reel Lab** ← **انقل بيانات Reel Lab لـ Studio** ← **شغّل Reel Lab**.
6. أيقونات أقسام Reel Lab المفروض تظهر في الشريط اللي على الجنب. جرّب كل واحدة، وجرّب النشر بريل واحد تجربة.

## ممنوع
- ما ترفعش أي كود أو بيانات أو مفاتيح من Reel Lab على مستودع `islam-ayman-studio`، لأنه عام.
- ما تنشرش تحديث لـ Studio، غير لما إسلام يقول "انشره".
