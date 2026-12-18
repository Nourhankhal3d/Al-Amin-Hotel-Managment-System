# Docker للباك إند – شرح كل سطر وليه

الملفات:

| الملف | دوره |
|---|---|
| `backend/Dockerfile` | الوصفة اللي بيتبني منها الـ image |
| `backend/.dockerignore` | الملفات اللي **ما تدخلش** في الـ image |
| `cloud/ecs/task-definition.json` | إزاي ECS يشغّل الـ image (الذاكرة، البورت، المتغيرات، الـ logs) |

---

## 1. الكلمات الأساسية (لازم تبقى واضحة قبل أي حاجة)

| الكلمة | معناها |
|---|---|
| **Dockerfile** | ملف نصي فيه خطوات بناء الـ image، خطوة في كل سطر. |
| **Image** | "صندوق" مقفول فيه نظام تشغيل صغير + Node.js + الكود + المكتبات. بيتبني مرة واحدة ومش بيتغير. |
| **Container** | نسخة **شغالة** من الـ image. ممكن تشغّل كذا container من نفس الـ image. |
| **Layer** | كل أمر في الـ Dockerfile (`FROM`, `COPY`, `RUN`) بيعمل طبقة. Docker بيحفظ الطبقات ويعيد استخدامها لو ما اتغيرتش (cache). |
| **Registry** | مكان بنخزن فيه الـ images. Docker Hub عام، و**Amazon ECR** هو الـ registry الخاص بتاعنا على AWS. |
| **Tag** | اسم نسخة الـ image، زي `al-amin-backend:1.0.0`. |
| **ECS** | خدمة AWS اللي بتسحب الـ image من ECR وتشغّله containers على سيرفرات EC2. |

**الفكرة في جملة:** بنبني الـ image مرة → نرفعه على ECR → ECS يسحبه ويشغّله ورا الـ ALB.
ميزة Docker إن الباك إند هيشتغل بنفس الشكل بالظبط على لابتوبك وعلى AWS، لأن كل اللي محتاجه جوه الـ image.

---

## 2. الـ Dockerfile سطر سطر

```dockerfile
ARG NODE_IMAGE=node:22-bookworm-slim
```
* **`ARG`** متغير بيتستخدم وقت البناء بس.
* **`node:22-bookworm-slim`** هي الـ image الرسمية لـ Node.js:
  * **22** = نسخة Node الـ LTS الحالية (Long-Term Support: مدعومة بتحديثات أمنية لفترة طويلة). ده نفس الإصدار اللي الكود اتجرب عليه.
  * **bookworm** = Debian 12، نظام التشغيل اللي جوه الـ image.
  * **slim** = نسخة خفيفة من Debian من غير أدوات مش محتاجينها، فالـ image أصغر وأسرع في الرفع وفيه ثغرات أقل.
* **ليه مش `alpine`** (الأصغر)؟ الباك إند بيستخدم `argon2` و`bcrypt` لتشفير الباسوردات، ودول فيهم كود C متجمّع (native modules). Alpine بيستخدم مكتبة C اسمها musl بدل glibc، وده ممكن يعمل مشاكل مع الـ native modules. Debian slim آمن ومجرّب معاهم.
* **ليه `ARG` مش `FROM` على طول؟** عشان نقدر نجرب البناء ببديل لـ Node 22 لو Docker Hub مش متاح (ده اللي عملناه في الاختبار). في الاستخدام العادي ما تغيرهاش.

```dockerfile
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
```
**المرحلة الأولى (`deps`): تنزيل المكتبات بس.** ده اسمه **multi-stage build**.
* **`FROM ... AS deps`** = ابدأ من Node 22 وسمّي المرحلة دي `deps`.
* **`WORKDIR /app`** = اعمل فولدر `/app` واشتغل جواه.
* **`COPY package.json package-lock.json ./`** = انسخ ملفات المكتبات **بس**، مش الكود.
  * **ليه؟** عشان الـ cache: لو عدلتي في الكود بس، الطبقة دي ما بتتغيرش، فـ Docker مش بينزل المكتبات تاني، والبناء ياخد ثواني بدل دقايق.
* **`npm ci`** (مش `npm install`):
  * بينزل **نفس النسخ بالظبط** اللي في `package-lock.json`، فكل بناء بيطلع زي اللي قبله.
  * لو `package.json` و`package-lock.json` مش متطابقين بيقف بخطأ بدل ما يغير النسخ في السر.
* **`--omit=dev`** = ما تنزلش مكتبات التطوير والتست (`jest` و`supertest` و`mongodb-memory-server`). مش محتاجينها على السيرفر، وبتكبّر الـ image.
* **`--no-audit --no-fund`** = ما تعرضش تقرير الثغرات ورسايل التبرع أثناء البناء. ده بيسرّع البناء بس، مش بيقفل أي حماية.
* **`npm cache clean --force`** = امسح الكاش بتاع npm.

```dockerfile
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app
```
**المرحلة التانية: الـ image اللي هيشتغل فعلاً.** بتبدأ نضيفة من Node 22، وناخد من المرحلة الأولى الـ `node_modules` بس.
* **فايدة المرحلتين:** أي حاجة اتعملت وقت التنزيل (الكاش والملفات المؤقتة) مش بتوصل للـ image النهائي.
* **`NODE_ENV=production`** = المكتبات زي Express بتشتغل في وضع الإنتاج: أسرع، ورسايل الخطأ ما بتطلعش تفاصيل داخلية للمستخدم.
* **`PORT=5000`**:
  * **ليه 5000؟** هو البورت اللي في `backend/.env.example` بتاع التيم.
  * **ليه نكتبه؟** لأن الكود بيستخدم 3000 لو المتغير مش موجود (`src/config/env.js`). كتابته هنا بتضمن إن الـ container والـ task definition والـ ALB متفقين على نفس الرقم.

```dockerfile
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node openapi ./openapi
```
* **`--from=deps`** = هات `node_modules` من المرحلة الأولى.
* **`src`** = كود السيرفر كله. فحصنا كل `require` جوه `src`، ومافيش أي حاجة بيحتاجها بره `src` غير `openapi`.
* **`openapi`** = ملفات الـ API الـ YAML. السيرفر بيقراها وهو بيشتغل (`src/app.js` السطر 69-70) عشان صفحة `/docs` وعشان يتأكد إن الطلبات مطابقة للـ API.
* **`--chown=node:node`** = الملفات تبقى ملك اليوزر `node`، مش `root`.
* **مش بننسخ:**
  * **`tests`**: بنستخدمها في التطوير بس، مش وقت التشغيل.
  * **`.env`**: فيه أسرار، ومكانها مش جوه الـ image.
  * **الفولدرات القديمة اللي بره `src`**: `config` و`models` و`routes` و`server.js` القديم، والسيرفر الحالي مش بيستخدم أي واحدة منهم.

```dockerfile
USER node
```
* شغّل السيرفر بيوزر عادي اسمه `node` (رقمه 1000، موجود جاهز في الـ image الرسمية)، **مش root**.
* **ليه؟** لو حد لقى ثغرة في السيرفر، هيبقى معاه صلاحيات محدودة جوه الـ container، مش صلاحيات أدمن.

```dockerfile
EXPOSE 5000
```
* **توثيق بس:** بيقول إن الـ container بيسمع على 5000.
* **مش بيفتح البورت للعالم.** اللي بيوصّل البورت فعلاً هو `-p` في `docker run`، أو `portMappings` في الـ task definition على ECS.

```dockerfile
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/health')..."]
```
* Docker بيسأل السيرفر كل 30 ثانية: "إنت عايش؟" عن طريق `/health`، وده endpoint موجود أصلاً في `src/app.js` السطر 67 وبيرجّع `{"ok":true}`.
* **`--timeout=5s`** = لو ما ردّش في 5 ثواني تتحسب فشل.
* **`--start-period=30s`** = أول 30 ثانية ما تتحسبش، عشان السيرفر بيتصل بـ MongoDB Atlas الأول.
* **`--retries=3`** = 3 فشلات ورا بعض، يبقى الـ container "unhealthy".
* **ليه `node` مش `curl`؟** نسخة `slim` مافيهاش curl. وNode 22 فيه `fetch` جاهز، فمش محتاجين نزوّد برامج.
* **ملحوظة:** ECS **مش بيقرا** الـ HEALTHCHECK اللي في الـ Dockerfile، فبنكتبه تاني في الـ task definition. ده بيفيد في التجربة المحلية بـ `docker run`. والـ ALB عنده health check تالت خاص بيه على `/health`.

```dockerfile
CMD ["node", "src/server.js"]
```
* الأمر اللي بيشغّل السيرفر، ونفسه `npm start` في `package.json`.
* **ليه بالشكل `["...", "..."]`** (اسمه exec form)؟ عشان `node` يبقى هو البروسس الرئيسي، فيستقبل إشارة الإيقاف (SIGTERM) من Docker أو ECS على طول. لو كتبناها `CMD node src/server.js` كانت هتشتغل جوه shell، والـ shell ممكن ما يوصّلش الإشارة.
* **ليه مش `npm start`؟** npm بيعمل بروسس زيادة في النص، ومعروف إنه مش بيوصّل إشارات الإيقاف كويس.

---

## 3. الـ `.dockerignore`

بيقول لـ Docker ما يبعتش الملفات دي وقت البناء:

| السطر | ليه |
|---|---|
| `node_modules` | بننزلها جوه الـ image بـ `npm ci`. اللي على جهازك ممكن تكون متجمّعة لويندوز وما تشتغلش على Linux. |
| `.env`, `.env.*` (ماعدا `.env.example`) | **أسرار** (باسورد الداتابيز وJWT). لو دخلت الـ image، أي حد معاه الـ image يقدر يقراها. |
| `tests`, `coverage`, `postman`, `docs`, `scripts`, `*.md` | مش محتاجينها وقت التشغيل. |
| `config`, `controllers`, `models`, `routes`, `server.js` | فولدرات قديمة بره `src`، والسيرفر مش بيستخدمها. |
| `.git`, `Dockerfile`, `.dockerignore` | مالهاش لازمة جوه الـ image. |

---

## 4. ليه الأسرار مش جوه الـ image؟

المتغيرات دي **إجبارية**، والسيرفر بيقف لو واحد منها ناقص (`src/config/env.js`):
`MONGODB_URI`, `JWT_SECRET`, `ID_ENC_KEY`, `ID_HMAC_KEY`, `ALLOWED_ORIGINS`
ومعاهم `GEMINI_API_KEY` عشان المساعد الذكي.

* **بنحطها وقت التشغيل، مش وقت البناء.** الـ image بيتخزن في ECR، وأي حد عنده صلاحية سحب يقدر يقرا أي حاجة جواه.
* **على ECS:** الأسرار متخزنة في **AWS Systems Manager Parameter Store** كـ `SecureString` (يعني متشفرة). الـ task definition بيشاور عليها في جزء `secrets`، وECS بيحطها كمتغيرات للـ container وهو بيشغّله.
* **المتغيرات العادية** (`PORT` و`NODE_ENV` و`ALLOWED_ORIGINS`) في جزء `environment`.

---

## 5. الـ task definition (`cloud/ecs/task-definition.json`)

| الحقل | القيمة | ليه |
|---|---|---|
| `requiresCompatibilities` | `EC2` | المطلوب إن الـ containers تشتغل على سيرفرات EC2 جوه الـ VPC بتاعتنا. |
| `networkMode` | `awsvpc` | كل task بياخد network interface وIP خاص بيه، **فنقدر نحط له Security Group لوحده** يقبل بس من الـ ALB. وده بيخلي الـ target group في الـ ALB من نوع `ip`. |
| `cpu` / `memory` | `256` / `512` | ربع vCPU و512 MB. كفاية لسيرفر Express لفندق 36 أوضة، ويدخل على EC2 صغير زي `t3.small`. |
| `portMappings` | `5000` | نفس `PORT`. |
| `linuxParameters.initProcessEnabled` | `true` | بيشغّل برنامج init صغير (tini) كـ PID 1، وهو اللي بيوصّل إشارة الإيقاف لـ node. **جربناها:** من غيره `docker stop` بياخد **10 ثواني** (Docker بيستنى وبعدين يقتل البروسس)، ومعاه **0.1 ثانية**. محلياً نفس الحاجة اسمها `docker run --init`. |
| `secrets` | من Parameter Store | الأسرار، شوفي القسم 4. |
| `healthCheck` | `/health` كل 30 ثانية | نفس فكرة الـ HEALTHCHECK. ECS بيبدّل الـ container لو بقى unhealthy. |
| `logConfiguration` | `awslogs` | الـ logs بتاعة السيرفر بتروح **CloudWatch Logs**، فتقدري تشوفي الأخطاء من الكونسول. |
| `executionRoleArn` | LabRole أو ecsTaskExecutionRole | الصلاحية اللي ECS بيستخدمها عشان يسحب الـ image من ECR، ويقرا الأسرار، ويكتب الـ logs. |

---

## 6. اللي اتجرب فعلاً

* **البناء:** `docker build` نجح.
  * Docker Hub مش متاح من البيئة اللي اشتغلت فيها، فبنيت بديل لـ `node:22-bookworm-slim` بنفس Node 22.23 عشان أجرب كل الخطوات.
  * أول بناء على جهازكم أو على AWS هيستخدم الـ image الرسمية.
* **جوه الـ container:**
  * شغال بيوزر `node`، مش root.
  * فيه `node_modules` و`src` و`openapi` و`package.json` بس.
  * `argon2` و`bcrypt` بيشتغلوا.
  * مافيش أي مكتبة تطوير (مافيش `jest`).
* **من غير داتابيز:** السيرفر بيطبع `Database connection failed (fail-fast)` ويقف. وده الصح، لأن ECS هيلاحظ ويعيد تشغيله.
* **`/health`:** بيرجّع `{"ok":true}`، وDocker health = `healthy`.
* **الإيقاف:** 10 ثواني من غير init، و0.1 ثانية معاه.
* **اللي ما اتجربش:** تشغيل السيرفر كامل مع داتابيز حقيقية، لأنه محتاج MongoDB Atlas بتاعكم. أول تجربة على جهازكم هتغطيه (القسم 7).

---

## 7. الأوامر

### تجربة على جهازك (محتاج Docker Desktop)
```bash
cd backend
docker build -t al-amin-backend:1.0.0 .
docker run --init --rm -p 5000:5000 --env-file .env al-amin-backend:1.0.0
# في terminal تاني:
curl http://localhost:5000/health        # {"ok":true}
```
`--env-file .env` بياخد المتغيرات من ملف `.env` بتاعك. الملف مش بيدخل الـ image، بيتقرا وقت التشغيل بس.

### الرفع على ECR
```bash
aws ecr create-repository --repository-name al-amin-backend --image-scanning-configuration scanOnPush=true
aws ecr get-login-password --region <REGION> | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com
docker build --platform linux/amd64 -t al-amin-backend:1.0.0 backend
docker tag al-amin-backend:1.0.0 <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/al-amin-backend:1.0.0
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/al-amin-backend:1.0.0
```
* **`scanOnPush=true`** = ECR بيفحص الـ image ويطلّع الثغرات المعروفة كل مرة نرفع.
* **`--platform linux/amd64`** = يتبني لمعالجات Intel/AMD زي EC2 `t3`. **مهم لو حد بيبني على Mac M1/M2**، لأنه من غيرها الـ image هيتبني لـ ARM ومش هيشتغل على EC2 `t3`.
* **`1.0.0` مش `latest`**:
  * كل نسخة ليها رقم، فتعرفي بالظبط إيه اللي شغال.
  * تقدري ترجعي لنسخة قديمة لو حاجة باظت.

---

## 8. أسئلة متوقعة في المناقشة

* **إيه الفرق بين image وcontainer؟**
  الـ image هو الوصفة المقفولة، والـ container هو نسخة شغالة منها. زي الـ class والـ object.
* **ليه multi-stage؟**
  عشان الـ image النهائي ياخد المكتبات اللي محتاجها بس، من غير كاش npm ولا الملفات المؤقتة.
* **ليه `npm ci` مش `npm install`؟**
  `npm ci` بينزل نفس النسخ اللي في الـ lock file بالظبط، وبيقف لو فيه تعارض، فكل بناء بيطلع زي اللي قبله.
* **ليه بننسخ `package.json` قبل الكود؟**
  عشان layer caching: تعديل الكود ما يعيدش تنزيل المكتبات.
* **ليه `USER node`؟**
  مبدأ أقل صلاحية (least privilege): لو حد اخترق السيرفر ما يبقاش root.
* **`EXPOSE` بيفتح البورت؟**
  لأ، توثيق بس. اللي بيفتحه `-p` أو `portMappings`.
* **فين الباسوردات؟**
  مش في الـ image. في Parameter Store (SecureString)، وECS بيحطها وقت التشغيل.
* **ECS بيعرف إزاي إن السيرفر واقع؟**
  الـ healthCheck في الـ task definition على `/health`، والـ ALB عنده health check تاني على الـ target group. لو فشل، ECS بيشغّل task جديد.
* **ليه `initProcessEnabled`؟**
  عشان node كـ PID 1 ما بيتعاملش مع SIGTERM لوحده، فالإيقاف كان بياخد 10 ثواني لحد ما Docker يقتله. مع init بيقف في 0.1 ثانية، ومن غير ما يقطع الطلبات فجأة.
* **ليه slim مش alpine؟**
  `argon2` و`bcrypt` native modules. Alpine بيستخدم musl، وده ممكن يعمل مشاكل معاهم. Debian slim بيستخدم glibc، وصغير كفاية.
* **الـ logs بتروح فين؟**
  CloudWatch Logs، في الـ group `/ecs/al-amin-backend`.
