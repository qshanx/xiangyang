# 向阳学力 · 设计体系（Meadow 青苗绿野）

## 错题本手机补齐（2026-09-26，本地实施）

本会话已批准手机浅绿外观保持不变。新增详情在手机全屏、桌面侧抽屉，使用 `--color-mobile-notebook-ink`（#253630）、`--color-mobile-notebook-action`（#326f5c）、`--color-mobile-notebook-soft`（#e1f2e9）；仅该手机详情使用，不覆盖全站品牌。入口、状态、本目录保留，管理按需展开，不增加标题口号。

> 版本：v1.2 · 2026-09-04 更新：保留 Meadow 品牌方向，完成可读性校准

## 0. 品牌资产（`frontend/src/assets/brand/`）

| 文件 | 内容 | 用途 |
|---|---|---|
| `logo.png` | 完整 Logo（标志 + 「向阳学力」字标 + 口号） | 登录页等品牌主场 |
| `logo-mark.png` | 纯图形标志（太阳+书本，圆角 288px） | 侧边栏、头像位、favicon、注册页 |
| `hero-meadow.png` | 官网主视觉背景（蓝天/阳光/绿野） | 营销/宣传场景参考 |
| `homepage-ref.png` | 官网主页面设计稿 | 风格对齐基准 |

官网主页面要点（应用内已对齐）：
- 大标题用**绿墨**（`--color-brand-ink #3F6212`），关键词用橙/绿渐变强调
- 主 CTA 为橙渐变胶囊按钮（「开始使用」「注册」）
- 整体氛围 = 天空蓝（上）→ 青苗绿（下）的清晨田野

## 1. 品牌基因

Logo 三色即设计系统的三根支柱：

| 色 | 色值 | 寓意 | UI 职责 |
|---|---|---|---|
| 朝阳橙 | `#FF9500` | 少年向阳、行动与能量 | 主行动按钮、CTA、活跃度、强调 |
| 新叶绿 | `#7CB518` | 成长、发芽、掌握 | 掌握信号、正确/完成态、导航激活 |
| 书本蓝 | `#1E9BE0` | 知识、理性、信息 | 信息型图标、报告、辅助数据 |

品牌口号：**让成绩向上，让少年向阳。**

## 2. 设计原则

1. **绿是答案，橙是行动**——绿色只用于"已掌握/成长/正确"的信号；橙色只用于"去做"的入口。两色不混用。
2. **页面如清晨田野**——背景用淡青苗色（`#F3FAE9`），内容浮在白色卡片上，HERO 区用日出渐变。
3. **圆润友好**——目标用户为中小学生与家长，圆角偏大（卡片 16px、按钮 12px），不用尖锐直角。
4. **蓝色只作配角**——书本蓝只出现在信息型场景（报告、数据、提示），绝不与橙绿抢行动权重。

## 3. 设计令牌（与 `frontend/src/assets/styles/variables.scss` 一一对应）

### 3.1 主色

| 令牌 | 色值 | 用途 |
|---|---|---|
| `--color-primary` | `#FF9500` | 主品牌色 / 主按钮 |
| `--color-primary-light` | `#FFB400` | 渐变亮色端 |
| `--color-primary-dark` | `#FF7A00` | 渐变暗色端 / 深强调文字 |
| `--color-primary-bg` | `#FFF6E0` | 橙色浅底（图标底、任务卡底） |
| `--color-secondary` | `#7CB518` | 辅助品牌色 / 成长信号 |
| `--color-secondary-light` | `#8CC63F` | 绿色渐变亮端（原型渐变起点） |
| `--color-secondary-dark` | `#5E9A0E` | 绿色深文字 / 激活态文字 |
| `--color-secondary-bg` | `#F0F7E4` | 绿色浅底 |
| `--color-brand-blue` | `#1E9BE0` | 书本蓝 / 信息 |
| `--color-brand-blue-dark` | `#1778C7` | 蓝色深端 / 图标徽章 |
| `--color-brand-blue-bg` | `#E8F5FD` | 蓝色浅底 |
| `--color-brand-ink` | `#3F6212` | 绿墨标题色（全站标题唯一色，原型 `--green-ink`） |

### 3.1b 品牌渐变（原型精确值，白名单之外不得自创）

| 令牌 | 值 | 用途 |
|---|---|---|
| `--gradient-green` | `linear-gradient(135deg, #8CC63F, #5E9A0E)` | 绿色按钮 / 图标 / 头像 / 进度条 |
| `--gradient-sun` | `linear-gradient(135deg, #FFB400, #FF7A00)` | 橙色 CTA |
| `--gradient-hero` | `linear-gradient(160deg, #FFF6E0 0%, #F0F9DF 45%, #DDF0C2 100%)` | 端内 HERO 日出底 |
| `--gradient-panel-hero` | `linear-gradient(160deg, #F4FAE4, #FFFFFF 60%)` | 面板式 HERO |
| `--gradient-sun-deco` | `radial-gradient(circle at 40% 35%, #FFD76E, #FFB400 55%, #FF8A00)` | HERO 太阳装饰 |

### 3.2 背景 / 文字 / 边框

| 令牌 | 色值 | 用途 |
|---|---|---|
| `--color-bg` | `#F3FAE9` | 页面主背景（青苗色） |
| `--color-bg-secondary` | `#EAF4DA` | 次级背景 / 徽章底 |
| `--color-bg-card` | `#FFFFFF` | 卡片 |
| `--color-text-primary` | `#2C4420` | 主文字（深绿墨） |
| `--color-text-regular` | `#40573A` | 正文辅助，浅绿/白底均达到 AA |
| `--color-text-secondary` | `#55694F` | 次级说明，替代原型过浅的 `--ink3` |
| `--color-text-placeholder` | `#65775F` | 占位，浅绿/白底均达到 AA |
| `--color-text-on-bright` | `#1F3018` | 橙色行动与明亮学科色上的文字 |
| `--color-border` | `#DFEECB` | 常规边框 |
| `--color-border-light` | `#EAF4DA` | 浅边框 / 进度条轨道 |
| `--color-control-border` | `#819472` | 输入框、选择器等控件边界，达到 3:1 |
| `--color-focus-ring` | `#9C4A00` | 键盘焦点与橙色浅底上的强调文字 |

### 3.3 圆角 / 阴影

| 令牌 | 值 | 用途 |
|---|---|---|
| `--radius-md` | 10px | 图标块、小按钮 |
| `--radius-lg` | 16px | 卡片 |
| `--radius-button` | 12px | 按钮 |
| HERO 容器 | 22px | 页面顶部 HERO |
| `--shadow-sm` | 轻柔绿调阴影 | 卡片默认 |
| `--shadow-md` | 中等绿调阴影 | 悬浮卡 |
| `--shadow-primary` | `0 6px 18px rgba(255,149,0,.28)` | 橙色按钮投影 |
| `--shadow-card-hover` | 加强绿调阴影 | 卡片悬停 |

### 3.4 字体与字阶

字栈：`--font-family` = `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', ...`（macOS 苹方 / Windows 雅黑 / 兜底 Noto Sans SC；全局抗锯齿渲染）。

| 令牌 | 字号 | 用途 |
|---|---|---|
| `--font-size-xs` | 12px | 辅助说明、标签、kicker |
| `--font-size-sm` | 13px | 次要正文、徽章 |
| `--font-size-md` | 14px | **正文基准**（body / Element `--el-font-size-base`） |
| `--font-size-lg` | 16px | 卡片标题、强调正文 |
| `--font-size-xl` | 19px | 小节标题（🌱 sec-title） |
| `--font-size-2xl` | 24px | 页面副标题 |
| `--font-size-3xl` | 30px | 页面主标题、落地页 section 题 |
| `--font-size-4xl` | 38px | 端内 HERO 大标题 |
| `--font-size-hero` | 52px | 官网落地页主标题（移动端降为 3xl） |

字重：regular 400 / medium 500 / semibold 600 / bold 700 / **extrabold 800（大数字）** / **black 900（HERO 标题）**。大数字一律配 `font-variant-numeric: tabular-nums`。

## 4. 组件规范

### 4.1 按钮

- **主按钮（行动）**：橙渐变 `linear-gradient(120deg, #FF9500, #FF7A00)` + 白字 + `--shadow-primary`。
- **成长按钮（完成/掌握）**：绿渐变（Element Plus `type="success"` 已映射）。
- **幽灵按钮**：`1.5px solid #7CB518` + 绿深字 + 半透明白底，用于次要入口。

### 4.2 侧边导航

- Logo：38px 真实标志图（`logo-mark.png`），白底圆角 12px + 橙色柔影。
- 菜单 hover：`--color-secondary-bg` 底 + `--color-secondary-dark` 字。
- 激活态：绿色淡渐变底 + 左侧 3px 绿色指示条（`inset 3px 0 0`）+ 600 字重。
- 用户头像：34px 绿渐变圆块（`#8CC63F → #5E9A0E`）。

教师 / 管理工作区侧栏配色覆盖（2026-09-04，`TeacherLayout.vue`）：

- 保留白色侧栏与原有绿墨文字，品牌区引用 `--gradient-panel-hero`；不引入灰色底板或深色实底导航。
- 采用已选 A 版分组面板：整组浅色背景包住标题与菜单，基础 / 系统 / 设置为浅绿，资源为浅橙，AI / 数据为浅蓝；面板圆角 16px、内边距 10px、组间距 16px。颜色只识别分组，不改变业务状态色。
- 中文组标题 15px / 800 字重，英文 9px 常规字重，标题下有细分隔线；菜单文字 13px，普通项透明、hover 白底。当前项统一引用 `--gradient-sun`，配 `--color-text-on-bright` 深色文字、加粗和箭头。
- 桌面展开宽度 260px，菜单区左右留白 12px；菜单行最小高度 44px，图标 24px。折叠后保持 64px，移除分组底色与内边距，只显示图标；窄屏保持原抽屉导航。

### 4.2.1 登录 / 注册页

- 登录页：使用完整 `logo.png`（约 210px 宽），不再自绘太阳 SVG。
- 注册页：使用 `logo-mark.png`（64px 圆角图标），标题用 `--color-brand-ink`。

### 4.2.2 官网首页（落地页）

- 导航栏：`logo-mark.png` 40px + 深蓝「向阳学力」+ 灰色小字口号；注册按钮为橙渐变胶囊。
- HERO：`hero-meadow.png` 全幅背景 + 左→右白色渐隐遮罩；左侧内容：蓝色胶囊徽章 → 52px/900 大标题（「让成绩向上，」深蓝 +「让少年向阳」绿→蓝渐变字）→ 描述/副标题 → 四张毛玻璃特性小卡（蓝/橙/绿/深蓝图标）→ 橙渐变胶囊 CTA + 蓝色幽灵按钮；底部白卡数据条（50万+ / 5000+ / 98% / 持续提升）。

### 4.3 页面 HERO（首页问候区）

- 容器：radius 22px，`linear-gradient(165deg, #E8F5FD 0%, #F0F9DF 45%, #DDF0C2 100%)`（天空蓝→青苗绿，对齐官网氛围），1px `--color-border`。
- 装饰：右上方橙色径向"太阳"光斑（opacity ~.3），底部绿色"田野"椭圆辉光。
- 文案层级：日期行（xs）→ 大标题（34px/900/`--color-brand-ink`，姓名用 `--color-secondary-dark` 强调）→ 年级目标行 → 双 CTA。
- 右侧数据卡：白色毛玻璃（`rgba(255,255,255,.92)` + blur 6px），圆环用 `#FF9500` 进度 / `#EAF4DA` 轨道。

### 4.4 卡片与图标块

- 图标块配色规则：**橙系 = 时间/课程/行动，绿系 = 练习/掌握/完成，蓝系 = 数据/报告**，红仅用于错题等警示。
- 卡片默认白底 + `--shadow-sm`，hover 上浮 2~3px + 加强阴影。

### 4.5 热力/掌握度用色

- 高掌握 `#7CB518` · 中 `#C6E39A` · 低 `#FFE1A8` · 待加强 `#FF9500`。

## 5. 三端性格

| 端 | 基调 | 差异 |
|---|---|---|
| 学生端 | 最活泼 | 大 HERO、emoji 栏目图标、游戏化徽章 |
| 家长端 | 温和可信 | 同样的色系，更克制的装饰，突出数据与反馈 |
| 教师端 | 高效清爽 | 信息密度更高，蓝绿为主、橙色仅留给关键行动 |

## 6. Element Plus 映射

`frontend/src/assets/styles/global.scss` 已将 Element Plus 令牌整体映射到 meadow 体系：

- `--el-color-primary` = `#FF9500`（含 light-3/5/7/8/9 与 dark-2 梯度）
- `--el-color-success` = `#7CB518` 系列
- 文字 / 边框 / `--el-border-radius-base: 10px`
- `.el-button--primary` 橙渐变、`.el-button--success` 绿渐变

新增组件时**不要**再写硬编码色，一律引用令牌。

## 7. 原型索引（`prototypes/ui-redesign/`）

| 文件 | 风格 | 状态 |
|---|---|---|
| `style-meadow.html` | **青苗绿野（已选定）** | 本规范的源头 |
| 其余 v1~v8 各版 | 其他方向探索 | 保留备查 |

## 8. 变更记录

- **2026-08-26 阶段 0｜令牌重写**：`variables.scss` 全量替换为 meadow 令牌。
- **2026-08-26 阶段 1｜骨架**：`AppMainLayout.vue` Logo/装饰/头像 meadow 化。
- **2026-08-26 阶段 2｜导航**：学生/家长/教师三端 Layout 导航激活态统一为绿色指示条方案。
- **2026-08-26 阶段 2.5｜Element Plus 映射**：`global.scss` 追加令牌映射与按钮渐变。
- **2026-08-26 阶段 3｜试点页**：学生端 `Dashboard.vue` 重排为「日出 HERO + 内容区」结构，全页硬编码色替换为令牌。
- **2026-08-26 阶段 4｜品牌落地**：接入官方 Logo（侧边栏 / 登录页 / 注册页），新增 `--color-brand-navy`（阶段 10 已废弃，并入 `--color-brand-ink`），HERO 渐变与标题对齐官网主页面（天空蓝→青苗绿 + 深蓝大标题）。
- **2026-08-26 阶段 5｜官网首页重构**：落地页 HERO 按主页面设计稿重做（田野背景图 + 左对齐排版 + 特性小卡 + 数据条），导航栏接入真实 Logo，全页旧色值替换完毕。
- **2026-08-26 阶段 6｜家长/教师端 Dashboard**：家长端改为「家书式 HERO 卡」（kicker + 大标题 + 分隔线数据带，内容区收窄 980px）；教师端改为 meadow demo 的简洁问候（30px/900 绿墨标题 + 橙色待办高亮）+ advice 式建议列表，统计图标统一蓝/橙/绿/深蓝四色。
- 后续：三端二级页面按本规范逐步 meadow 化。
- **2026-08-26 阶段 7｜原型保真对齐**：学生 Dashboard 按 `style-meadow.html` 逐像素对齐——HERO 渐变改回暖黄→青绿（#FFF6E0→#F0F9DF→#DDF0C2）+ 太阳/田野装饰，大标题改绿墨 `#3F6212`，日期行改橙色 0.22em 字距 kicker；指数卡改原型锥形渐变绿环；统计卡改「标签 + 32px 大数字 + 渐变进度条」三段式；小节标题统一 🌱 前缀 + 绿墨；全部卡片改 1px `#DFEECB` 描边语言。`AppMainLayout` 顶栏新增页标题 + HOME/XXX 面包屑、品牌块加分组副标题、头像按角色分色（学生橙/家长绿/教师蓝），侧栏分组标签改「中文 · ENGLISH」大写格式。落地页 HERO 遮罩减淡露出田野、徽标改绿、数据带加描边与分隔线、大标题改绿墨、移动端标题按语义断行。
- **2026-08-26 阶段 8｜字体字阶固化**：`variables.scss` 字栈升级为系统栈（苹方/雅黑/Noto Sans SC），字阶按原型重排（基准正文 16→14，新增 13/19/24/30/38 梯度，hero 48→52），新增 extrabold 800 / black 900 字重令牌；`global.scss` body 全局字体+抗锯齿、标题统一绿墨、Element Plus 字号映射（`--el-font-family` / `--el-font-size-base`）；落地页与学习中心字号全部接入令牌，design.md 新增 3.4 字体与字阶表。
- **2026-08-26 阶段 9｜字体精修**：共享页头 `PageHeader.vue` 标题改 24px/800 绿墨 + 字距 .01em，描述改 13px 青灰正文色；全站 22 个页面残留的 Element 默认灰文字（`#303133`/`#606266`/`#909399`）批量替换为 meadow 文字令牌（`LessonPractice.vue` 因本地 WIP 除外，待后续单独处理）。
- **2026-08-26 阶段 10｜色系校准与冻结（以 `style-meadow.html` 为视觉方向）**：令牌全面校正为原型精确值，品牌三色、背景、渐变、标题色和圆角自此冻结；业务页面只能引用本规范令牌，不得自行引入颜色。
- **2026-09-04 阶段 11｜可读性校准**：复核发现参考原型的 `ink2`、`ink3`、占位文字、控件边界以及橙色按钮白字不满足实际浅绿/白色表面的对比度要求。保持 Meadow 的色相、三色职责、渐变和形状不变，只新增或加深全局可读性令牌；原型继续作为视觉方向，不再作为低对比度色值的无条件标准。

## 学生界面精修（2026-09-05）

- 学生首页沿用 Meadow 色系，缩短问候区；今日学习先于学习概况，学习活跃度圆环移到概况区，统计卡压缩字号与留白。今日计划、指数与任务状态仍消费原接口。
- 教材说明与会话时间至少 13px，教材按钮 14px / 1.6 行高并支持长名称换行；关键按钮最小高度 44px。保留既有对话正文排版。
- 首页教练入口统一为「AI 学习教练」，计划和阐述操作改用直接行动文案。
- 本地浏览器检查覆盖 320/390/768/1024/1440 宽度，首页主任务首屏可见、无横向溢出，导航抽屉、失败重试及教练交互回归通过。测试采用确定性接口夹具，不代表线上真实学习业务验收。


## AI 学习教练书本蓝（2026-09-12，阿磊确认）

- `/student/ai-teacher` 采用已确认 Demo 的书本蓝方向；这是对话工作区的局部主题，不改首页、其他角色或全站品牌色。
- 阅读背景 `#F8FAFB`，侧栏 `#F3F6F8`，强调色 `#2786B7`，实心按钮 `#237BA9` 配白字（对比度约 4.69:1）；用户气泡使用浅中性色。
- 桌面主导航默认 76px，可展开到 208px；历史栏 244px，可独立收起；手机保留全站导航与会话抽屉。
- 正文桌面 17px、手机 16px；阅读与输入区最大宽度 840px。图标统一采用 Element Plus 图标，不替换学习数据和 AI 回复。
- 页面重复的外观规则收口为一套 scoped 样式。业务入口、权限、教材选择、附件、反馈与流式发送逻辑保持原接口；浏览器回归检查布局和交互，不能据此声称生产学习业务已验收。
