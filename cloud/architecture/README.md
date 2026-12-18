# الـ Architecture Diagram: شرح للمذاكرة

* **الملفات:**
  * `al-amin-aws-architecture.png`: الصورة للبريزنتيشن والتقرير.
  * `al-amin-aws-architecture.drawio`: تفتحيه في [app.diagrams.net](https://app.diagrams.net) (File → Open) وتعدّلي فيه.
  * `build_diagram.py`: السكريبت اللي بيعمل الـ drawio. لو عدّلتي في الـ drawio بإيدك، السكريبت مش محتاجاه.
* **الأيقونات:** الرسمية بتاعة AWS (مكتبة AWS 2024 جوه draw.io).

## الرحلة بالأرقام (اشرحيها بالترتيب ده في المناقشة)

| # | من ← إلى | إيه اللي بيحصل |
|---|---|---|
| ① | المانجر ← **CloudFront** | المتصفح بيفتح `https://dxxxx.cloudfront.net`. ‏**WAF 1** بيفحص الطلب الأول |
| ② | CloudFront ← **S3** | ملفات React (HTML/JS/CSS). الـ bucket private، وCloudFront بس اللي يقرا منه (OAC) |
| ③ | CloudFront ← **ALB** | أي طلب `/api/*` بيروح للـ ALB على HTTP:80. ‏**WAF 2** على الـ ALB |
| ④ | ALB ← **backend tasks** | الـ ALB بيوزّع على task في كل AZ على بورت 5000، وبيبعت بس للـ tasks اللي الـ `/health` بتاعها سليم |
| ⑤ | tasks ← **NAT** ← **IGW** ← بره | الـ containers بتطلع لـ MongoDB Atlas وGemini وECR. **طلوع بس**، ما حدش يقدر يدخل عليها |
| ⑥ | المانجر ← **API Gateway** | صفحة توقع الإلغاء بتبعت `POST /predict`. ‏**WAF 3** على الـ API |
| ⑦ | API Gateway ← **Lambda** | الـ Lambda بتتأكد من البيانات وبتحوّلها لـ 17 feature |
| ⑧ | Lambda ← **SageMaker endpoint** | `InvokeEndpoint` بيرجّع احتمالية الإلغاء، والـ Lambda بتحوّلها لنسبة ومستوى خطر |
| ⑨ | **Training job** ↔ **S3** | التدريب (مرة واحدة) بياخد الداتا من S3 ويكتب الـ model فيه، والـ endpoint بيحمّل الـ model منه |

**الخطوط الرمادي تحت الـ cluster (مش أرقام لأنها مش طلب من المستخدم):**
* **pull image:** ECS بيسحب الـ image من ECR.
* **secrets:** الأسرار من SSM Parameter Store.
* **logs:** اللوجز لـ CloudWatch.

**الألوان:**
* **أسود:** طلبات المستخدم للموقع والـ API.
* **بنفسجي متقطع:** الطلوع للإنترنت.
* **أخضر:** جزء الـ ML.
* **أحمر منقط:** WAF مربوط بإيه.

## المكونات المطلوبة في المشروع ← فين في الرسم

| المطلوب | فين |
|---|---|
| Docker + ECR | الـ image في ECR (تحت) ← الـ backend tasks |
| ECS on EC2 | الـ cluster البرتقالي جوه الـ private subnets: EC2 t3.small في كل AZ |
| ALB | في الـ public subnets، على الـ 2 AZ |
| VPC: public/private + SG | البنفسجي الكبير، والـ 4 subnets، ومربع الـ Security groups في الـ legend |
| S3 static + CloudFront | فوق على الشمال |
| Lambda | تحت على الشمال |
| SageMaker | الـ endpoint والـ training job |
| WAF على كل مدخل عام | 3 Web ACLs: CloudFront وALB وAPI Gateway |

## أسئلة متوقعة على الرسم

* **ليه الـ ALB في public والسيرفرات في private؟**
  الـ ALB لازم يستقبل من الإنترنت. السيرفرات لأ، بتستقبل من الـ ALB بس.
* **ليه الـ IGW والـ NAT مش نفس الحاجة؟**
  الـ IGW باب الـ VPC على الإنترنت (في الاتجاهين، للـ public subnets). الـ NAT بيخلي الـ private subnets تطلع بس.
* **ليه Atlas وGemini بره مربع AWS؟**
  دول خدمات خارجية مش على الأكونت بتاعنا. علشان كده بنوصل لهم عن طريق الـ NAT، والـ IP بتاع الـ NAT متضاف في Atlas.
* **ليه الريسبشنست مش في الرسم؟**
  اتسلّم للأوتيل كـ desktop installation. المطلوب على الكلاود جزء المانجر والسب مانجر.
* **ليه في مسارين (CloudFront/ALB وAPI Gateway/Lambda)؟**
  الأول هو السيستم نفسه. والتاني خدمة الـ AI لوحدها (serverless)، فلو وقعت السيستم ما يتأثرش، والعكس كمان.
