# 首页与登录参考图重构验收

日期：2026-09-11。范围：本地首页、登录及共用认证视觉。未提交、推送或部署。

## 设计与用户路径

设计依据为阿磊提供的 `向阳LOGO+系统登录界面.docx` 中首页、蓝天背景、Logo、注册参考，以及同轮首页截图。首页保留参考的蓝白底色、左侧品牌口号和功能卡、右侧少年与书本阶梯、橙色行动按钮及底部彩色曲线。产品介绍等区块延续蓝天背景，学段展示为小学 3–5 年级、初中 1–4 年级、高中 1–3 年级。已有统计数字与见证文案沿用参考，不代表本次重新核实其业务来源。

入口：首页导航登录 → 选择学生、家长或教师身份 → 填手机号与密码 → 提交 → 服务端确认角色 → 进入对应角色首页或合法的原访问路径。登录失败保留输入并恢复操作。身份卡可键盘操作，提交中禁用身份和输入，密码可显隐，支持回车提交、记住登录状态和忘记密码说明。限制回跳地址为已存在的站内非公开页面。

权威状态继续由现有 `authStore` 和 `/auth/login`、`/auth/me` 决定；未创建另一份用户会话或改动后端权限。注册共用新品牌及插画，仍只有学生和教师注册，家长使用学生账号，管理员不开放注册；不恢复已删除的短信流程。文档内教学、模型和错题本要求不属于本次视觉与登录范围。

## 图片

通过内置 image_gen 工具，按 GPT Image 2 生图请求处理原参考。原 Logo 标识直接复用项目中的 `logo-mark.png`，无重绘。原 `hero-meadow.png` 用于介绍区和认证背景。

最终使用两张新素材：

- `frontend/src/assets/brand/hero-sunrise-v2.png`：基于文档首页原图，去除原图导航、标题、功能卡、按钮、统计面板和浮动文案，保留少年、书本阶梯、太阳、学校与彩色曲线。所有操作区以真实网页元素重建。
- `frontend/src/assets/brand/auth-roles-v2.png`：基于文档注册参考，生成学生、家长、教师三个等宽透明插画区域，由 CSS 定位显示。

主背景最终提示词：

> Edit this exact website reference into a clean production website BACKGROUND asset. Preserve faithfully the original brilliant blue sky, clouds, right-side school building, sunbeams and giant golden sun, the exact two schoolchildren walking up the stack of giant textbooks on the RIGHT, the paper planes, and colorful blue-green-yellow curved ribbons along the bottom. Maintain original 16:9 composition and positions, children and books occupy the right 45%, beautiful original high-quality vivid 3D illustration. REMOVE the entire top navigation white panel with logo/menu/buttons, replace by continuous blue sky. REMOVE all large headline, badge, paragraph text, feature white panel and icons, call-to-action buttons on LEFT, leaving the left 55% as bright pale sky with ample clean space for live HTML copy. REMOVE entire bottom white statistics panel and all its text/icons, reveal the blue-green ribbon behind. REMOVE all floating typography including top right phrase and bottom right handwriting. Preserve textbook spine labels 自信 / 习惯 / 方法 as in original. Do not add new typography or new panels. This is image-only art for the functional HTML website; perfectly match the reference imagery instead of redesigning it.

身份插画最终提示词：

> Extract/recreate only the THREE ROLE ILLUSTRATIONS from this provided registration UI as one clean production sprite sheet, faithful to the reference illustration style and identities: LEFT smiling schoolboy with orange graduation cap and orange vest white shirt; CENTER friendly father in blue shirt and mother in yellow shirt together; RIGHT friendly female teacher with round glasses, green blouse holding book and pointer. Three equal square panels side by side, final aspect ratio 3:1. Each subject occupies middle 70% of its own square with equal margins, bust portraits, crisp polished friendly 3D cartoon as reference. Genuine transparent background throughout all panels. No panel borders, no shadows behind panels, no card backgrounds, no typography, no UI, no logo. Do not include any other parts of reference. This is a CSS sprite: centers must be at 1/6, 1/2 and 5/6 of image width, with all heads aligned vertically.

## 验证与边界

- `auth-active-role-session.spec.mjs` 11/11 通过；登录会话仍以服务端角色为准、保留失效响应保护，未恢复家长独立注册或短信验证码。
- `auth-reference.browser.integration.spec.mjs` 3/3 通过。使用原有独立 `127.0.0.1:55439/learning_projects_test` 虚构账号及其 Nest API（55440），前端通过 5196 临时代理连接，未修改正式代理配置。真实学生登录、错误密码、刷新恢复会话及合法回跳均实测通过；请求仅延迟一次以检查加载锁定，并人工断网一次检查重试。没有伪造成功登录响应。
- 浏览器检查包含三个身份卡选择、必填字段聚焦、错误清除、密码显隐、忘记密码说明、加载时锁定身份/输入、防重复提交、回车提交、跨站回跳拒绝、减少动画偏好。
- 电脑 1440、宽屏 1920、平板 820、手机 390 与窄屏 320 布局检查，无横向溢出、断图和页面脚本错误。截图在 `artifacts/login-reference-rebuild/`。
- 前端生产构建通过；原有大文件分包提醒仍存在。未修改后端，无需扩展至教材、OCR 或模型测试。
- 真实成功登录验收为虚构学生账号；家长、教师的真实账号授权登录与生产环境未验收。注册仅检查视觉和入口，不创建真实用户。页脚原有法律/帮助占位链接仍待对应内容提供，未编造协议。

## 回退

本次只改变前端页面、共用认证视觉和新增素材。回退本次页面改动及素材即可；不要回退同工作区原有账号规则或其他功能改动。无接口、Schema 或数据库迁移。

## 首页背景细节增强（2026-09-11）

按阿磊反馈，使用内置 image_gen 对现有背景做细节增强，现首页引用 `frontend/src/assets/brand/hero-sunrise-detail-v3.png`。保留原图作为回退。实际输出尺寸经文件检查为 1672×941，并非请求中的原生 3840×2160；没有插值放大或伪报 4K。

提示词：Enhance this exact existing website hero background to maximum resolution and detail. OUTPUT REQUEST: 3840 x 2160 pixels, 4K UHD landscape, highest available quality. This is a faithful high-resolution restoration, NOT a redesign. Preserve the exact composition, two schoolchildren identities/clothes/poses, their placement on the right, sun, blue sky, white clouds, school architecture, paper planes, book staircase and curved colored ribbons. Keep left 55% bright empty sky for HTML text. Resolve fine sharp details in hair strands, backpack seams and zippers, fabric weave, sneaker soles, crisp book page edges, school windows, leaves, grass and flowers. Clean high-quality detailed 3D illustration, sharp foreground and subjects, no blurry smear, no artificial sharpening halos, no extra objects. Preserve existing book text 自信, 习惯, 方法 exactly. No other new text, no interface panels, no watermark. Full image, same 16:9 framing, no crop. Prioritize truly high-resolution detailed output for a large retina desktop monitor.

## Codex CLI 原生 4K 尝试（2026-09-11）

用户明确要求尝试 CLI。已配置的生图包装器先使用全局 CLI 0.147.0，因当前模型要求更高版本而启动失败；随后通过临时 npm exec 使用官方 CLI 0.154.0，没有改全局安装和配置。第二次完成并生成图片，实际尺寸仍为 1672×941，未达到 3840×2160。试验结果保存在 `artifacts/login-reference-rebuild/cli-4k-attempt.png`，完整提示词在同目录 `cli-4k-prompt.txt`。首页继续使用此前的 detail-v3，不以同尺寸试验图冒充 4K 替换。后续可选择支持精确尺寸的 API，或明确使用超分辨率增强（与原生 4K 区分）。

### 2026-09-11：已交付增强版 4K

用户批准保留当前构图、超分辨率增强至 3840×2160。使用官方 Real-ESRGAN 便携 macOS 20220424 版本的 realesrgan-x4plus 模型（tile 256），将 hero-sunrise-detail-v3.png 从 1672×941 神经网络增强至 6688×3764，再以 Lanczos 收敛至精确 3840×2160。原始比例与 16:9 有约 0.053% 差异，尺寸归一不裁剪内容。属于增强版 4K，非原生 4K 生图。

保留 PNG 母版 hero-sunrise-enhanced-4k.png，首页加载像素无损 WebP hero-sunrise-enhanced-4k.webp（5,929,190 字节），更新图片固有宽高。检查完整构图和人物、背包、书本局部；浏览器实测 naturalWidth=3840、naturalHeight=2160、complete=true。1920×1080、2 倍像素截图：artifacts/login-reference-rebuild/home-enhanced-4k.png。工具来源：https://github.com/xinntao/Real-ESRGAN 。未提交或部署。
