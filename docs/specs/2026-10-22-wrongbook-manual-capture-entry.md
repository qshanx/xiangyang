# 学生错题本单题收录入口

关联 #1081。

## Problem Statement

学生在错题本点击“录入错题”时，入口错误地进入教师拍题的解题模式，默认用途为“解题”，无法直接开始错题收录。

## Acceptance Criteria

- AC-01：已登录学生从错题本点击“录入错题”后，必须进入 `/student/photo-study`，查询参数包含 `mode=collect` 和 `collectionStyle=manual_single`；已选错题本和原页面地址继续作为上下文传递。页面进入“识别题目”的单题收录流程，单题上传控件不得开启多选。

## Verification

### 可执行合同

在与待审提交完全一致的隔离 staging 实例中，以已登录学生身份分别验证现有入口：1440px 桌面打开错题本、选择一个错题本、点击“录入错题”；390px 手机从错题本首页点击“录入错题”。手机非空分本列表不显示页头录入按钮，空本保留已有录入按钮；本票不改变这些布局。通过条件是：

1. 地址为 `/student/photo-study`，并同时含有 `mode=collect`、`collectionStyle=manual_single` 和当前错题本 `returnTo`；桌面已选本须保留 `notebook`，手机首页未选本不得伪造该参数。出现 `mode=teacher`、缺少适用参数或离开拍题页即为失败。
2. 桌面上传区或手机相册控件使用的 `<input type=file>` 的 `multiple` 属性为 `false`，且页面不显示“解题 / 识别题目”的教师拍题用途切换；任一项不满足即为失败。
3. 记录 `git rev-parse HEAD`、`bash scripts/local-staging.sh status --owner <实际占用任务>` 的实例/前后端来源和浏览器检查原始输出。本次按 Issue #1081 后续决定复用 `issue:1055` 的 5255 隔离实例，不接管其他任务实例。只有来源与提交一致、服务健康且上述断言均通过，才能将 AC-01 标为通过。

浏览器回归 `frontend/test/wrongbook-capture-entry.browser.integration.spec.mjs` 通过真实 `WrongBook` 和 `PhotoStudy` 页面验证上述路由、上下文、用途切换和单题上传属性。服务或快照不可用时，保留失败输出；修复环境后从同一入口重新执行，不以旧的 HMR 页面或夹具结果代替隔离环境验收。

## Out of Scope

教师拍题的解题用途、模型识题、题目持久化、数据库结构和生产部署不在本次范围。
