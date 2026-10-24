# 已发布教材只读预览：浏览器验收证据

关联 #1074。本证据针对已发布教材版本的管理端预览，验证版本化内容不可通过旧的“内容编辑”路径覆盖。

执行提交：`8194669bc16a0ff3aff7c14835b395bb068ee878`。

执行命令：

```sh
cd frontend
CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
GRADE9_TEXTBOOK_UI_SCREENSHOTS='<本目录>/versioned-preview-screenshots' \
GRADE9_TEXTBOOK_UI_EVIDENCE='<本目录>/versioned-preview-browser-evidence.json' \
node --test --experimental-strip-types test/grade9-textbook-review.browser.integration.spec.mjs
```

真实 Vue 页面由 Vite 启动；浏览器请求使用受控的本地 fixture API，不访问生产服务或写入任何业务数据。测试总计 1/1 通过，控制了已发布教材的 `versionRef`。每次截图前，测试会等待淡入结束，并确认弹窗 `opacity: 1`、`visibility: visible`、`pointer-events: auto`，以及标题关闭按钮有实际可点击尺寸；关闭通过真实坐标点击完成。在 320、390、430、1024、1440px 五种宽度逐一验证：

| 宽度 | 内容编辑入口 | 只读下一版本提示 | 实际滚动 | 弹窗和页面横向溢出 | 关闭 |
| --- | --- | --- | --- | --- | --- |
| 320px | 隐藏 | 可见 | 0 → 5221px | 无 | 标题关闭按钮 |
| 390px | 隐藏 | 可见 | 0 → 5221px | 无 | 标题关闭按钮 |
| 430px | 隐藏 | 可见 | 0 → 3609px | 无 | 标题关闭按钮 |
| 1024px | 隐藏 | 可见 | 0 → 2296px | 无 | 标题关闭按钮 |
| 1440px | 隐藏 | 可见 | 0 → 2296px | 无 | 标题关闭按钮 |

截图、SHA-256 与完整 DOM 检查结果见 [JSON 证据](versioned-preview-browser-evidence.json)，原始执行输出见 [TAP](versioned-preview-browser.tap)：

![320px](versioned-preview-screenshots/versioned-preview-320.png)

![390px](versioned-preview-screenshots/versioned-preview-390.png)

![430px](versioned-preview-screenshots/versioned-preview-430.png)

![1024px](versioned-preview-screenshots/versioned-preview-1024.png)

![1440px](versioned-preview-screenshots/versioned-preview-1440.png)

这证明本次管理端只读行为和布局；不代表生产教材已导入、向量已生成、AI 教练已实际检索，或人工教材语义审核已完成。
