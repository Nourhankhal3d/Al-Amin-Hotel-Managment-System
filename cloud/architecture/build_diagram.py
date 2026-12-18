"""Generates al-amin-aws-architecture.drawio (open it at https://app.diagrams.net or in draw.io desktop).
Icons are the official AWS Architecture Icons that ship with draw.io (shape library mxgraph.aws4)."""
from xml.sax.saxutils import escape

cells, n = [], [1]
COL = {"net": "#8C4FFF", "store": "#7AA116", "sec": "#DD344C", "comp": "#ED7100", "mgmt": "#E7157B", "ml": "#01A88D"}

def nid():
    n[0] += 1
    return f"c{n[0]}"

def add(style, x, y, w, h, value="", parent="1", vertex=True):
    i = nid()
    cells.append(f'<mxCell id="{i}" value="{escape(value, {chr(34): "&quot;"})}" style="{style}" '
                 f'{"vertex" if vertex else "edge"}="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    return i

ICON = ("sketch=0;outlineConnect=0;fontColor=#232F3E;fillColor={c};strokeColor=#ffffff;dashed=0;verticalLabelPosition=bottom;"
        "verticalAlign=top;align=center;html=1;fontSize=11;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.{r};")
RES = ("sketch=0;outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor={c};strokeColor=none;dashed=0;verticalLabelPosition=bottom;"
       "verticalAlign=top;align=center;html=1;fontSize=11;fontStyle=0;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.{r};")
GROUP = ("points=[[0,0],[0.25,0],[0.5,0],[0.75,0],[1,0],[1,0.25],[1,0.5],[1,0.75],[1,1],[0.75,1],[0.5,1],[0.25,1],[0,1],[0,0.75],[0,0.5],[0,0.25]];"
         "outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=12;fontStyle=1;shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.{g};"
         "strokeColor={s};fillColor={f};verticalAlign=top;align=left;spacingLeft=30;fontColor={fc};dashed={d};container=0;")

def icon(r, cat, x, y, label, size=56):
    label = label.replace("\n", "<br>")
    return add(ICON.format(c=COL[cat], r=r), x, y, size, size, label)

def res(r, cat, x, y, label, size=48):
    label = label.replace("\n", "<br>")
    return add(RES.format(c=COL[cat], r=r), x, y, size, size, label)

def box(x, y, w, h, label, stroke="#232F3E", fill="#ffffff", dashed=0, fc="#232F3E", bold=0, align="center"):
    return add(f"rounded=1;whiteSpace=wrap;html=1;arcSize=6;strokeColor={stroke};fillColor={fill};dashed={dashed};fontColor={fc};"
               f"fontSize=11;fontStyle={bold};align={align};verticalAlign=middle;spacing=6;", x, y, w, h, label)

def edge(a, b, label="", color="#232F3E", dashed=0, width=1.5, pts=None, exit=None, entry=None):
    i = nid()
    st = (f"edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor={color};strokeWidth={width};"
          f"dashed={dashed};endArrow=block;endFill=1;fontSize=10;fontColor={color};labelBackgroundColor=#ffffff;")
    if exit: st += f"exitX={exit[0]};exitY={exit[1]};exitDx=0;exitDy=0;"
    if entry: st += f"entryX={entry[0]};entryY={entry[1]};entryDx=0;entryDy=0;"
    geo = '<mxGeometry relative="1" as="geometry">'
    if pts:
        geo += '<Array as="points">' + "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts) + "</Array>"
    geo += "</mxGeometry>"
    cells.append(f'<mxCell id="{i}" value="{escape(label)}" style="{st}" edge="1" parent="1" source="{a}" target="{b}">{geo}</mxCell>')
    return i

def side_label(cell_id, side="right"):
    """Move an icon's label beside it instead of below it."""
    i = [k for k, c in enumerate(cells) if f'id="{cell_id}"' in c][0]
    pos = ("labelPosition=left;verticalLabelPosition=middle;align=right;verticalAlign=middle;" if side == "left"
           else "labelPosition=right;verticalLabelPosition=middle;align=left;verticalAlign=middle;")
    cells[i] = cells[i].replace('verticalLabelPosition=bottom;verticalAlign=top;align=center;', pos)

# ---------------- groups ----------------
add(GROUP.format(g="group_aws_cloud_alt", s="#232F3E", f="none", fc="#232F3E", d=0), 130, 20, 1420, 1030, "AWS Cloud")
add(GROUP.format(g="group_region", s="#00A4A6", f="none", fc="#147EBA", d=1), 150, 60, 1380, 975, "Region: us-east-1 (N. Virginia)")
add(GROUP.format(g="group_vpc2", s="#8C4FFF", f="none", fc="#8C4FFF", d=0), 560, 105, 950, 590, "VPC  10.0.0.0/16")
add("fillColor=none;strokeColor=#147EBA;dashed=1;verticalAlign=top;fontStyle=1;fontColor=#147EBA;whiteSpace=wrap;html=1;fontSize=11;",
    585, 140, 430, 535, "Availability Zone A")
add("fillColor=none;strokeColor=#147EBA;dashed=1;verticalAlign=top;fontStyle=1;fontColor=#147EBA;whiteSpace=wrap;html=1;fontSize=11;",
    1060, 140, 430, 535, "Availability Zone B")
pub = GROUP.replace("strokeColor={s};fillColor={f}", "grStroke=0;strokeColor={s};fillColor={f}")
add(pub.format(g="group_security_group", s="#7AA116", f="#F2F6E8", fc="#248814", d=0), 600, 170, 400, 165, "Public subnet  10.0.1.0/24")
add(pub.format(g="group_security_group", s="#7AA116", f="#F2F6E8", fc="#248814", d=0), 1075, 170, 400, 165, "Public subnet  10.0.2.0/24")
add(pub.format(g="group_security_group", s="#00A4A6", f="#E6F6F7", fc="#147EBA", d=0), 600, 360, 400, 300, "Private subnet  10.0.11.0/24")
add(pub.format(g="group_security_group", s="#00A4A6", f="#E6F6F7", fc="#147EBA", d=0), 1075, 360, 400, 300, "Private subnet  10.0.12.0/24")
# ECS cluster (spans both private subnets)
cluster = add("rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#ED7100;dashed=1;dashPattern=8 4;strokeWidth=1.5;verticalAlign=top;align=left;"
    "spacingLeft=8;fontColor=#ED7100;fontSize=11;fontStyle=1;", 615, 400, 845, 240, "Amazon ECS cluster  al-amin  (EC2 capacity, 1 task per AZ)")

# ---------------- users / edge ----------------
users = res("users", "comp", 30, 450, "Manager &\nSub-manager\n(browser)", 64)
cells[-1] = cells[-1].replace('fillColor=#ED7100', 'fillColor=#232F3D')
waf1 = icon("waf", "sec", 330, 180, "AWS WAF\nWeb ACL 1 (global)", 44)
cf = icon("cloudfront", "net", 230, 120, "Amazon CloudFront\nHTTPS · site + /api/*")
s3site = icon("s3", "store", 230, 300, "Amazon S3 (private)\nReact build · OAC only")
apigw = icon("api_gateway", "mgmt", 230, 590, "Amazon API Gateway\nREST · POST /predict")
waf3 = icon("waf", "sec", 430, 595, "AWS WAF\nWeb ACL 3 (regional)", 48)
lam = icon("lambda", "comp", 230, 775, "AWS Lambda\npredict_cancellation")
sm_ep = icon("sagemaker", "ml", 440, 775, "SageMaker endpoint\nserverless · XGBoost")
s3ml = icon("s3", "store", 440, 925, "Amazon S3\ntraining data + model")
sm_train = icon("sagemaker", "ml", 230, 925, "SageMaker training job\nbuilt-in XGBoost 1.7")

# ---------------- VPC content ----------------
igw = res("internet_gateway", "net", 880, 81, "Internet gateway", 48)
side_label(igw)
alb = res("application_load_balancer", "net", 1012, 215, "Application Load Balancer\ninternet-facing · 2 AZs", 56)
waf2 = icon("waf", "sec", 1230, 222, "AWS WAF\nWeb ACL 2 (regional)", 44)
nat = res("nat_gateway", "net", 880, 225, "NAT gateway", 48)
side_label(nat, "left")
ec2a = icon("ec2", "comp", 660, 470, "EC2 t3.small\nECS container instance", 52)
taska = res("ecs_task", "comp", 850, 474, "backend task\nNode.js · port 5000", 44)
ec2b = icon("ec2", "comp", 1135, 470, "EC2 t3.small\nECS container instance", 52)
taskb = res("ecs_task", "comp", 1325, 474, "backend task\nNode.js · port 5000", 44)

# ---------------- managed services (regional, outside the VPC) ----------------
ecr = icon("ecr", "comp", 640, 760, "Amazon ECR\nal-amin-backend:1.0.0", 52)
ssm = icon("systems_manager", "mgmt", 860, 760, "SSM Parameter Store\nsecrets (SecureString)", 52)
cw = icon("cloudwatch_2", "mgmt", 1080, 760, "CloudWatch Logs\n/ecs/al-amin-backend", 52)

# ---------------- outside AWS ----------------
atlas = box(1590, 300, 150, 60, "<b>MongoDB Atlas</b><br>hotel database<br>(outside AWS)", stroke="#13AA52", fill="#EDF7F0")
gem = box(1590, 400, 150, 60, "<b>Google Gemini API</b><br>AI assistant<br>(outside AWS)", stroke="#4285F4", fill="#EEF3FD")

# ---------------- flows ----------------
B, P, G, R = "#232F3E", "#8C4FFF", "#01A88D", "#DD344C"
edge(users, cf, "① HTTPS", B, exit=(1, 0.3), entry=(0, 0.5), pts=[(150, 469), (150, 148)])
edge(cf, s3site, "② site files", B)
edge(cf, alb, "③ /api/*  →  HTTP :80", B, exit=(1, 0.25), entry=(0.5, 0), pts=[(500, 134), (500, 205), (1040, 205)])
edge(alb, taska, "④ :5000", B, exit=(0.5, 1), entry=(0.5, 0), pts=[(1040, 420), (872, 420)])
edge(alb, taskb, "④ :5000", B, exit=(0.5, 1), entry=(0.5, 0), pts=[(1040, 420), (1347, 420)])
edge(taska, nat, "", P, dashed=1, exit=(0, 0.5), entry=(0.5, 1), pts=[(820, 496), (820, 300), (904, 300)])
edge(nat, igw, "", P, dashed=1, exit=(0.5, 0), entry=(0.5, 1))
edge(igw, atlas, "", P, dashed=1, exit=(0.5, 0), entry=(0, 0.5), pts=[(904, 70), (1545, 70), (1545, 330)])
edge(igw, gem, "⑤ outbound only (NAT → IGW): Atlas · Gemini · ECR", P, dashed=1, exit=(0.5, 0), entry=(0, 0.5), pts=[(904, 70), (1545, 70), (1545, 430)])
edge(users, apigw, "⑥ HTTPS POST /predict", B, exit=(1, 0.7), entry=(0, 0.5), pts=[(150, 495), (150, 618)])
edge(apigw, lam, "⑦", B)
edge(lam, sm_ep, "⑧ InvokeEndpoint", B)
edge(sm_train, s3ml, "⑨ reads data, writes model", G, dashed=1)
edge(s3ml, sm_ep, "model artifact", G, dashed=1, exit=(1, 0.5), entry=(1, 0.5), pts=[(540, 953), (540, 803)])
for target, cx, lbl in [(ecr, 666, "pull image"), (ssm, 886, "secrets"), (cw, 1106, "logs")]:
    edge(cluster, target, lbl, "#879196", dashed=1, exit=(round((cx - 615) / 845, 4), 1), entry=(0.5, 0), width=1)

# WAF attachments (dotted red)
for w, t in [(waf1, cf), (waf2, alb), (waf3, apigw)]:
    i = nid()
    extra = "entryX=1;entryY=0.75;entryDx=0;entryDy=0;" if t == cf else ""
    cells.append(f'<mxCell id="{i}" style="endArrow=none;dashed=1;dashPattern=2 3;strokeColor={R};strokeWidth=1.5;html=1;{extra}" edge="1" parent="1" source="{w}" target="{t}"><mxGeometry relative="1" as="geometry"/></mxCell>')

# ---------------- legend ----------------
box(560, 900, 950, 125,
    "<b>Security groups</b> &nbsp;·&nbsp; <b>sg-alb</b>: inbound 80 only from the CloudFront origin-facing prefix list"
    " &nbsp;·&nbsp; <b>sg-ecs-tasks</b>: inbound 5000 only from sg-alb &nbsp;·&nbsp; <b>sg-ec2</b>: no inbound from the internet (private subnets)<br>"
    "<b>AWS WAF</b> on every public entry point: Web ACL 1 → CloudFront, Web ACL 2 → ALB, Web ACL 3 → API Gateway "
    "(AWS managed rules: Core, SQL injection, Known bad inputs + rate limit)<br>"
    "<b>Private by default</b>: S3 buckets block public access (site bucket readable only by CloudFront through OAC); "
    "ECS tasks and EC2 have no public IP and reach the internet only through the NAT gateway<br>"
    "<b>Not deployed here</b>: the receptionist system (delivered separately to the hotel as a desktop installation)",
    stroke="#879196", fill="#FAFAFA", align="left")

xml = ('<mxfile host="app.diagrams.net"><diagram id="al-amin-aws" name="Al-Amin on AWS">'
       '<mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" '
       'pageScale="1" pageWidth="1780" pageHeight="1080" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
       + "".join(cells) + "</root></mxGraphModel></diagram></mxfile>")
open("al-amin-aws-architecture.drawio", "w", encoding="utf-8").write(xml)
print("cells:", len(cells))
