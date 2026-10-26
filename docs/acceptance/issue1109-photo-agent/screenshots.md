# 双主题布局与原生键盘焦点

本组截图使用合成白色原图及合成题目；白色区域就是夹具，不是图片加载失败。原图解码与字节一致性另由浏览器断言覆盖。garden 五宽度、smart-blue 手机/桌面均完成原生编辑、核对、收录、详情和辅导刷新。Tab 移动后的焦点可见、无遮挡，以下为原始 DOM/CSS 读数。

```json
{
  "focus": {
    "garden-390": {
      "tag": "BUTTON",
      "text": "收起编辑",
      "keyboardVisible": true,
      "outlineStyle": "solid",
      "outlineWidth": "2px",
      "outlineColor": "rgb(243, 181, 68)",
      "outlineOffset": "3px",
      "inViewport": true,
      "unobscured": true
    },
    "garden-1440": {
      "tag": "BUTTON",
      "text": "收起编辑",
      "keyboardVisible": true,
      "outlineStyle": "solid",
      "outlineWidth": "2px",
      "outlineColor": "rgb(243, 181, 68)",
      "outlineOffset": "3px",
      "inViewport": true,
      "unobscured": true
    },
    "smart-blue-390": {
      "tag": "BUTTON",
      "text": "收起编辑",
      "keyboardVisible": true,
      "outlineStyle": "solid",
      "outlineWidth": "2px",
      "outlineColor": "rgb(21, 101, 192)",
      "outlineOffset": "3px",
      "inViewport": true,
      "unobscured": true
    },
    "smart-blue-1440": {
      "tag": "BUTTON",
      "text": "收起编辑",
      "keyboardVisible": true,
      "outlineStyle": "solid",
      "outlineWidth": "2px",
      "outlineColor": "rgb(21, 101, 192)",
      "outlineOffset": "3px",
      "inViewport": true,
      "unobscured": true
    }
  },
  "imageSha256": {
    "review-garden-320.png": "e5d3fd4a16a1540143f8de45c0473e52aa8778087de736c93e64f1dce3e03042",
    "review-garden-390.png": "07e231b34154a9365469cd47be29e6dacc89082a18490383a70db95613810e9f",
    "review-garden-430.png": "b5d2519dc6a0f268c043051b8ae47bbbce38452140a2bfc2b396167d410eb526",
    "review-garden-1024.png": "8817fa2b05b52a78fb524f579d3353bf25a2ef23a876d7064244d54b94d2e460",
    "review-garden-1440.png": "64d3677287a46206024b0f3f5794cd6211f3309213730cdfab723c2c28c46e8a",
    "edit-focus-garden-390.png": "26ef38e7d8dd16a2ecebb678dbe936955df9e93409cbb7496abaab50703d378b",
    "edit-focus-garden-1440.png": "327bcd2ffe458840a36c43e23c9a5d5153b7d43cee6870898e12a31569b6b069",
    "review-smart-blue-390.png": "e830eee9e5cc2bcc731792c17736abc87c69fa64fdf0dd9d3ed9a951cd17aaf5",
    "review-smart-blue-1440.png": "0b8a5b986d95dc800d93dfddb2943b72825eff79e3cdab4682b13b957a40b716",
    "edit-focus-smart-blue-390.png": "e4b34938f0d2f4fab00fb03a37c299f88781866ee4552f7312c069bb11a9ce31",
    "edit-focus-smart-blue-1440.png": "0d47cac2cb1463fb581406c1498d831cad9c2a18bf47401fa4ed7b8a3713f932"
  }
}
```

![review-garden-320.png](review-garden-320.png)

![review-garden-390.png](review-garden-390.png)

![review-garden-430.png](review-garden-430.png)

![review-garden-1024.png](review-garden-1024.png)

![review-garden-1440.png](review-garden-1440.png)

![edit-focus-garden-390.png](edit-focus-garden-390.png)

![edit-focus-garden-1440.png](edit-focus-garden-1440.png)

![review-smart-blue-390.png](review-smart-blue-390.png)

![review-smart-blue-1440.png](review-smart-blue-1440.png)

![edit-focus-smart-blue-390.png](edit-focus-smart-blue-390.png)

![edit-focus-smart-blue-1440.png](edit-focus-smart-blue-1440.png)
