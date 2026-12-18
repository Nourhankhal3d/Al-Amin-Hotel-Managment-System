# Runbook – نشر Al-Amin (المانجر والسب مانجر) على AWS

الخطوات بالترتيب. كل خطوة فيها **إيه اللي بنعمله**، و**القيم بالظبط**، و**ليه**. الرسم: `cloud/architecture/al-amin-aws-architecture.png`.

> **Region:** كل حاجة في **us-east-1 (N. Virginia)**. ‏WAF بتاع CloudFront لازم يتعمل في us-east-1 أصلاً، وده أبسط لو كل حاجة في مكان واحد.
>
> **الأسماء:** كل resource اسمه بيبدأ بـ `al-amin-` عشان نلاقيه ونمسحه بسهولة.
>
> **AWS Academy (Learner Lab):** غالباً مش هتقدروا تعملوا IAM roles بنفسكم. في كل مكان بيطلب role استخدموا **`LabRole`**، ولـ EC2 استخدموا **`LabInstanceProfile`**. وأي خدمة تطلع مقفولة في اللاب قولوا للدكتور، أو جربوا على أكونت شخصي.

## الترتيب وليه

| # | الخطوة | ليه في الترتيب ده |
|---|---|---|
| 1 | VPC والشبكة | كل حاجة تانية بتتحط جواها |
| 2 | Security Groups | الـ ALB والـ ECS محتاجينهم وهما بيتعملوا |
| 3 | الأسرار + السماح للـ NAT في Atlas | السيرفر بيقف لو ما لقاش الداتابيز |
| 4 | ECR ورفع الـ image | ECS بيسحب منه |
| 5 | ECS Cluster على EC2 | السيرفرات اللي هتشغّل الـ containers |
| 6 | Task Definition | وصف تشغيل الـ container |
| 7 | Target Group + ALB | مدخل الـ API |
| 8 | ECS Service | بيشغّل الـ tasks ويسجّلها في الـ ALB |
| 9 | S3 + CloudFront | الموقع، و`/api/*` للـ ALB |
| 10 | WAF (3 Web ACLs) | حماية كل مدخل عام |
| 11 | جزء الـ AI | SageMaker ← Lambda ← API Gateway (في `cloud/README.md`) |
| 12 | الاختبار والديمو | |
| 13 | المسح بعد المناقشة | عشان الفلوس |

---

## 1. الـ VPC

**VPC console → Create VPC → "VPC and more"**

| الإعداد | القيمة | ليه |
|---|---|---|
| Name tag auto-generation | `al-amin` | كل الـ resources تاخد الاسم ده |
| IPv4 CIDR | `10.0.0.0/16` | 65,536 عنوان، أكتر من كفاية |
| Number of AZs | **2** | لو AZ وقع، التاني شغال. والـ ALB **لازم** يبقى على 2 AZ على الأقل |
| Public subnets | **2** (`10.0.1.0/24`, `10.0.2.0/24`) | للـ ALB والـ NAT، دول بس اللي ليهم طريق مباشر للإنترنت |
| Private subnets | **2** (`10.0.11.0/24`, `10.0.12.0/24`) | للـ EC2 والـ containers: مالهمش IP عام وما حدش يقدر يوصلهم من بره |
| NAT gateways | **In 1 AZ** | الـ containers محتاجة تطلع بره (Atlas وGemini وECR) من غير ما حد يدخل عليها. واحد بس عشان التكلفة (NAT بيتحاسب بالساعة) |
| VPC endpoints | **S3 Gateway** | مجاني، وأي traffic لـ S3 بيمشي جوه AWS من غير NAT |
| DNS hostnames / resolution | Enabled | ضروري للـ endpoints والـ ECS |

**الويزارد بيعمل لوحده:** Internet Gateway، وroute tables (العامة بتروح لـ IGW، والخاصة بتروح لـ NAT)، وElastic IP للـ NAT.
**اكتبي عندك:** الـ **Elastic IP بتاع الـ NAT** (VPC → NAT gateways). هتحتاجيه في خطوة 3.

---

## 2. الـ Security Groups

**VPC console → Security groups → Create**، في VPC ‏`al-amin-vpc`:

| الاسم | Inbound | Outbound | ليه |
|---|---|---|---|
| `al-amin-sg-alb` | HTTP **80** من **Prefix list** `com.amazonaws.global.cloudfront.origin-facing` | All | الـ ALB يقبل **من CloudFront بس**. لو حد فتح لينك الـ ALB على طول مش هيوصل، فالطلبات كلها بتعدّي على WAF بتاع CloudFront الأول |
| `al-amin-sg-ecs-tasks` | TCP **5000** من **`al-amin-sg-alb`** | All | الـ container يقبل من الـ ALB بس (least privilege) |
| `al-amin-sg-ec2` | **مفيش** | All | سيرفرات EC2 مش محتاجة أي حد يكلمها. الـ tasks ليها SG لوحدها (awsvpc) |

> Outbound "All" لازم للـ tasks عشان توصل لـ Atlas (27017) وGemini (443) وECR (443)، والطلب بيطلع عن طريق NAT.

---

## 3. الأسرار + Atlas

**Systems Manager → Parameter Store → Create parameter**، كلهم **Type: SecureString** (متشفرين بـ KMS):

| Name | القيمة |
|---|---|
| `/al-amin/MONGODB_URI` | connection string بتاع Atlas (`mongodb+srv://...`) |
| `/al-amin/JWT_SECRET` | نص عشوائي طويل: `openssl rand -hex 64` |
| `/al-amin/ID_ENC_KEY` | `openssl rand -base64 32` (لازم يكون **نفس** المفتاح اللي الداتا اتشفرت بيه، خدوه من الـ `.env` بتاع الباك إند) |
| `/al-amin/ID_HMAC_KEY` | نفس الكلام: من الـ `.env` |
| `/al-amin/GEMINI_API_KEY` | مفتاح Gemini |

**ليه هنا ومش في الـ image أو الـ task definition كنص؟** أي حد معاه صلاحية قراءة على ECR أو ECS كان هيشوفها. هنا متشفرة، وECS بيقراها وقت التشغيل بس.

**MongoDB Atlas → Network Access → Add IP Address → الـ Elastic IP بتاع الـ NAT** (من خطوة 1).
**ليه؟** كل طلبات الـ containers بتطلع للإنترنت من الـ NAT، فـ Atlas بيشوفها جاية من الـ IP ده. وكده ما نحتاجش نفتح Atlas للعالم (`0.0.0.0/0`).

---

## 4. ECR ورفع الـ image

الأوامر والشرح في `cloud/docker/DOCKER_EXPLAINED.md` (القسم 7). باختصار:
1. **ECR → Create repository** ‏`al-amin-backend`، private، و**Scan on push** شغال.
2. على جهاز فيه Docker: `aws ecr get-login-password` ← `docker build --platform linux/amd64` ← `docker tag` ← `docker push` بـ tag **`1.0.0`**.

---

## 5. الـ ECS Cluster (EC2)

**ECS → Clusters → Create cluster**

| الإعداد | القيمة | ليه |
|---|---|---|
| Name | `al-amin` | |
| Infrastructure | **Amazon EC2 instances** (مش Fargate) | المطلوب إن الـ cluster يشتغل على EC2 |
| Auto Scaling group | Create new | بيعمل الـ EC2 ويرجّعها لو واحدة وقعت |
| OS / AMI | **Amazon Linux 2023 (ECS-optimized)** | جاهزة بـ Docker والـ ECS agent |
| Instance type | **t3.small** (2 vCPU، 2 GB) | الـ task عايز 256 CPU و512 MB. كمان t3.small بيسمح بـ 3 network interfaces، يعني واحدة للسيرفر و2 tasks (awsvpc) |
| Desired / Min / Max | **2 / 2 / 2** | سيرفر في كل AZ |
| EC2 instance role | `ecsInstanceRole` (في اللاب: `LabInstanceProfile`) | الـ agent يسجّل الـ instance في الـ cluster ويسحب من ECR |
| VPC / Subnets | `al-amin-vpc` / **الـ 2 private** | السيرفرات مالهاش IP عام |
| Security group | `al-amin-sg-ec2` | |
| Auto-assign public IP | **Turn off** | |

---

## 6. الـ Task Definition

**ECS → Task definitions → Create new with JSON**، الصقي `cloud/ecs/task-definition.json` بعد ما تبدّلي القيم دي:
* **`<ACCOUNT_ID>`**: رقم الأكونت (12 رقم، فوق على اليمين في الكونسول).
* **`<REGION>`**: `us-east-1`.
* **`executionRoleArn`**: ARN بتاع `LabRole` (أو `ecsTaskExecutionRole`).
* **`ALLOWED_ORIGINS`**: سيبيها دلوقتي. هترجعي تحطي دومين CloudFront في خطوة 9.

شرح كل حقل في `DOCKER_EXPLAINED.md` (القسم 5).

---

## 7. الـ Target Group والـ ALB

**EC2 → Target groups → Create**

| الإعداد | القيمة | ليه |
|---|---|---|
| Target type | **IP addresses** | مع `awsvpc` كل task ليه IP، والـ ALB بيبعت له على طول |
| Name | `al-amin-tg-backend` | |
| Protocol / Port | HTTP / **5000** | بورت الـ container |
| VPC | `al-amin-vpc` | |
| Health check path | **`/health`** | موجود في الباك إند وبيرجّع `{"ok":true}` |
| Healthy / Unhealthy threshold, Interval | 2 / 3, 30s | |
| Register targets | **ما تسجليش حاجة** | ECS Service بيسجّل الـ tasks لوحده |

**EC2 → Load balancers → Create → Application Load Balancer**

| الإعداد | القيمة | ليه |
|---|---|---|
| Name | `al-amin-alb` | |
| Scheme | **Internet-facing** | CloudFront بيكلمه من الإنترنت |
| Subnets | **الـ 2 public** | |
| Security group | **`al-amin-sg-alb` بس** (شيلي الـ default) | |
| Listener | **HTTP : 80** ← forward to `al-amin-tg-backend` | من غير دومين مش هنقدر نطلع شهادة SSL للـ ALB. الـ HTTPS للمستخدم بيبقى على CloudFront |

---

## 8. الـ ECS Service

**ECS → Clusters → al-amin → Services → Create**

| الإعداد | القيمة | ليه |
|---|---|---|
| Compute | **Launch type: EC2** | |
| Task definition | `al-amin-backend` (آخر revision) | |
| Service name | `al-amin-backend-svc` | |
| Desired tasks | **2** | واحد في كل AZ |
| Deployment failure detection | **Circuit breaker + Rollback** | لو نسخة جديدة فضلت تقع، يرجع للقديمة لوحده |
| Networking | VPC `al-amin-vpc`، **الـ 2 private subnets**، SG **`al-amin-sg-ecs-tasks`**، Public IP **off** | |
| Load balancing | ALB الموجود `al-amin-alb` ← listener 80 ← target group `al-amin-tg-backend` ← container `backend:5000` | |

**اتأكدي:**
* Target group ← Targets: الاتنين **healthy**.
* CloudWatch → Log groups → `/ecs/al-amin-backend`: هتلاقي `Connected to MongoDB` ومعاه `Server running`.
* لو مش healthy، شوفي الـ logs. الأسباب المعتادة: الـ IP مش متضاف في Atlas، أو متغير ناقص، أو الـ SG.

---

## 9. الموقع: S3 + CloudFront

### 9.1 بناء الفرونت إند
```bash
cd frontend
npm ci
VITE_ENABLE_CANCELLATION_RISK=true VITE_PREDICT_API_URL=<لينك API Gateway من خطوة 11> npm run build
```
* **`VITE_API_BASE_URL` مش محتاجينه:** القيمة الافتراضية `/api/v1` على نفس الدومين، وده اللي عايزينه مع CloudFront.
* **الـ mocks مقفولة تلقائي في الـ build**، لأن `VITE_USE_MOCKS` مش `true`.

### 9.2 الـ bucket
**S3 → Create bucket** ‏`al-amin-site-<رقم عشوائي>`، و**Block all public access: ON**. ارفعي **محتوى** فولدر `dist/` (مش الفولدر نفسه).

### 9.3 الـ CloudFront distribution
**CloudFront → Create distribution**

| الإعداد | القيمة | ليه |
|---|---|---|
| Origin 1 | الـ S3 bucket، Origin access: **Origin access control (OAC)** ← Create ← بعدها **Copy policy** والصقيها في Bucket policy | الـ bucket يفضل private، وCloudFront بس اللي يقرا منه. ده "الطريقة الوحيدة لفتح الموقع" اللي الدكتور طالبها |
| Default root object | `index.html` | |
| Viewer protocol policy | **Redirect HTTP to HTTPS** | |
| WAF | **Enable security protections** (بيعمل Web ACL 1 في us-east-1) | |

بعد ما يتعمل:

**Origins → Create origin:** الـ ALB (`al-amin-alb-....elb.amazonaws.com`)، Protocol **HTTP only**، port 80.

**Behaviors → Create behavior:**

| الإعداد | القيمة | ليه |
|---|---|---|
| Path pattern | **`/api/*`** | طلبات الـ API تروح الـ ALB، والباقي يروح S3 |
| Origin | الـ ALB | |
| Viewer protocol | Redirect HTTP to HTTPS | |
| Allowed methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** | الـ API فيه POST وPATCH وDELETE |
| Cache policy | **CachingDisabled** | ردود الـ API متغيرة ولكل مستخدم، ما ينفعش تتخزن |
| Origin request policy | **AllViewerExceptHostHeader** | يبعت الـ cookies والـ headers والـ query للباك إند. الـ refresh token في cookie |

**ليه الـ API من نفس دومين CloudFront ومش لينك الـ ALB على طول؟**
1. الصفحة `https`، والـ ALB `http` بس، والمتصفح **بيمنع** صفحة https إنها تكلم http (mixed content).
2. الباك إند بيعمل cookie الـ refresh token بـ **`sameSite: 'strict'`** (`backend/src/modules/auth/auth.controller.js`)، فلازم الـ API يكون على **نفس الموقع**.
3. WAF بتاع CloudFront بيحمي الـ API كمان.

**SPA routing (لما حد يعمل refresh على `/manager/rooms`):**
**CloudFront → Functions → Create** ‏`al-amin-spa-rewrite`:
```js
function handler(event) {
  var request = event.request;
  // paths without a file extension (e.g. /manager/rooms) are React routes -> serve index.html
  if (request.uri.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
```
**Publish**، وبعدها **اربطيه بالـ Default behavior بس** (Viewer request). **ما تربطيهوش بـ `/api/*`**.
**ليه مش "Custom error responses 403/404 ← index.html"؟** لأنها بتشتغل على الـ distribution كله، فأي 404 حقيقي من الـ API كان هيرجع صفحة HTML بدل رسالة الخطأ.

**آخر حاجة:** ارجعي للـ task definition، وحطي `ALLOWED_ORIGINS=https://<dxxxx>.cloudfront.net`، واعملي revision جديدة، وبعدها **Update service** (Force new deployment).

---

## 10. الـ WAF (3 Web ACLs)

| Web ACL | Scope | مربوط بـ |
|---|---|---|
| 1 | **Global (CloudFront)**، us-east-1 | الـ distribution (اتعمل في 9.3) |
| 2 | **Regional** us-east-1 | **`al-amin-alb`** |
| 3 | **Regional** us-east-1 | **API Gateway** stage `prod` (خطوة 11) |

**الـ rules في كل واحد** (WAF → Web ACLs → Create → Add managed rule groups):

| Rule | ليه |
|---|---|
| `AWSManagedRulesCommonRuleSet` | حماية عامة (OWASP Top 10: XSS، وطلبات غريبة) |
| `AWSManagedRulesSQLiRuleSet` | SQL injection |
| `AWSManagedRulesKnownBadInputsRuleSet` | payloads معروفة إنها خبيثة |
| Rate-based rule: **300 requests / 5 min per IP** ← Block | يقلل الـ brute force والـ flooding. (الباك إند عنده rate limit كمان، ده خط دفاع قبله) |

Default action: **Allow**. وفعّلي **CloudWatch metrics + sampled requests** عشان تشوفي اللي اتمنع في الديمو.

**ليه WAF على الـ ALB كمان، مع إنه ورا CloudFront؟** الدكتور طالب WAF على كل حاجة مكشوفة. والـ SG بيقفل الـ ALB على CloudFront، لكن الـ WAF بيفحص **محتوى** الطلب. وده حماية في طبقتين (defense in depth).

---

## 11. جزء الـ AI

الخطوات كاملة في **`cloud/README.md`** (SageMaker notebook ← Lambda ← API Gateway **REST** ← Web ACL 3 ← build الفرونت إند).
**مهم:** `ALLOWED_ORIGIN` في الـ Lambda يبقى `https://<dxxxx>.cloudfront.net`.

---

## 12. الاختبار وديمو المناقشة

| الاختبار | المتوقع |
|---|---|
| افتحي `https://<dxxxx>.cloudfront.net`، سجلي دخول مانجر، وافتحي كذا صفحة | شغال |
| Refresh على `/manager/rooms` | الصفحة تفتح (CloudFront Function) |
| افتحي لينك الـ S3 object على طول | **AccessDenied** (الـ bucket private) |
| افتحي لينك الـ ALB على طول | **ما يفتحش / timeout** (الـ SG بيقبل CloudFront بس) |
| `curl -i "https://<dxxxx>.cloudfront.net/api/v1/auth/login?id=1%20OR%201=1"` | **403** من WAF |
| صفحة توقع الإلغاء ← احسب | نسبة من SageMaker |
| SQL injection على API Gateway (الأمر في `cloud/README.md`) | **403** من WAF |
| WAF → Web ACL → Sampled requests | الطلبات اللي اتمنعت باينة |
| ECS → وقّفي task بإيدك (Stop) | ECS يشغّل واحد جديد لوحده، والموقع ما يقفش (فيه task تاني) |

---

## 13. المسح بعد المناقشة (بالترتيب ده)

1. **SageMaker:** endpoint، وendpoint configuration، وmodel. والـ notebook instance لو اتعمل واحد.
2. **API Gateway** API، والـ **Lambda**.
3. **ECS:** Service (خلّي desired = 0، وبعدين Delete)، وبعدها الـ Cluster (بيمسح الـ Auto Scaling group والـ EC2).
4. **ALB** والـ **Target group**.
5. **CloudFront:** Disable، وبعدين Delete. وبعدها الـ **Web ACLs** الـ 3.
6. **S3:** فضّي الـ buckets وامسحيهم، و**ECR** repository.
7. **NAT gateway** وبعده **Elastic IP** (Release). ده أغلى حاجة لو اتنسى.
8. الـ VPC (Delete VPC بيمسح الـ subnets والـ route tables والـ IGW)، والـ **Parameter Store** parameters، والـ **CloudWatch log groups**.

---

## 14. أسئلة متوقعة

* **ليه public وprivate subnets؟**
  اللي محتاج يتكلم مع الإنترنت مباشرة (الـ ALB والـ NAT) في public. والسيرفرات والـ containers في private، مالهمش IP عام، فما حدش يقدر يوصلهم غير من الـ ALB.
* **إيه فايدة الـ NAT؟**
  يخلي الحاجات اللي في الـ private تطلع للإنترنت (Atlas وGemini وECR) من غير ما حد من بره يقدر يبدأ اتصال معاها.
* **ليه 2 AZ؟**
  الـ ALB بيطلبها. ولو data center وقع، التاني شغال (high availability).
* **مين يقدر يكلم مين؟ (Security groups)**
  الإنترنت ← CloudFront بس. CloudFront ← ALB:80. ALB ← tasks:5000. ومفيش أي حاجة تانية مفتوحة.
* **الـ ALB بيعرف إن الـ task سليم إزاي؟**
  الـ health check على `/health` في الـ target group. لو فشل يشيله من الـ traffic، وECS يستبدله.
* **الأسرار فين؟**
  Parameter Store SecureString، وECS بيحطها كمتغيرات وقت التشغيل. مش في الكود ولا الـ image.
* **ليه CloudFront قدام الـ API كمان؟**
  HTTPS من غير دومين، ونفس الموقع عشان cookie الـ `sameSite: strict`، وكمان WAF وحماية الـ ALB.
* **ليه REST API في API Gateway مش HTTP API؟**
  WAF بيتربط بـ REST APIs بس.
* **الـ model بيتدرب فين وبيشتغل فين؟**
  التدريب job على SageMaker بياخد الداتا من S3 ويكتب الـ model في S3. والـ endpoint (serverless) بيشغّل الـ model. والـ Lambda بتكلمه بـ `InvokeEndpoint`.
* **إيه اللي بيحصل لو task وقع؟**
  ECS Service بيلاحظ (desired 2 والشغال 1)، ويشغّل واحد جديد، ويسجّله في الـ ALB لوحده.
