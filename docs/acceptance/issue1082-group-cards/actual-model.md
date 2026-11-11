# 本期真实模型自主呈现验证

2026-10-29，阿磊明确授权仅本次两条合成文本。使用本机既有私有DeepSeek配置与原官方端点，凭据不回显、不入库、不提交；未使用学生题目、聊天或生产数据，未修改生产、52382、模型配置或能力绑定。先前自动审批拒绝及等待授权的历史保留。

两条输入均通过：模型使用auto工具选择，自主以present_learning_ui创建同一组中的两道选择和一个填空，公共UI v2解码通过；问候直接回复文字、零工具调用。工具参数/描述与生产相同，生产Runner执行，供应商非流式结果被适配为Port事件。它证明本期VC-01的两条实际供应商样本，不单独证明网关透传、完整owner/数据库路径、教学质量稳定性或线上验收；这些层级分别沿已有证据和后续检查判定。

探针代码基线c50e38f9，当前使用的三个生产文件指纹如下，后续版本变化须核对这些实际输入。

```json
{
  "backend/src/learning-core/coach-agent/coach-agent-runner.ts": "e2bea4e6c8b3123144a24678618e0e7106ed7d06d3280d3557da13dd065429df",
  "backend/src/learning-core/coach-agent/coach-agent-tools.ts": "d219154a394bc6889539a3660a1a812e91ef4e1ae72761c8f8806e45f74969af",
  "backend/src/learning-core/public/v1/coach-agent-ui.ts": "c7ffe21a5f55251e202bbacdd64b36a038d4aa6e9c213ae84537f4ae31178d02"
}
```

## 脱敏完整结果（仅合成内容）

```json
{
  "at": "2026-10-29T14:36:51.778Z",
  "codeVersion": "c50e38f9aaac85bd49218c33fa0a9f0b0b785613",
  "uiVersion": 2,
  "endpoint": "https://api.deepseek.com/v1/chat/completions",
  "alias": "local-coach-1082",
  "model": "deepseek-flash",
  "disableThinking": true,
  "toolChoice": "auto",
  "scope": "Two synthetic inputs, actual provider non-streaming responses adapted through production Runner and shared UI v2 decoder; no gateway capability activation, owner, database, production or 52382 changes.",
  "results": [
    {
      "name": "two-question",
      "prompt": "我想学单位换算，但是不知道自己卡在哪里。请先同时了解两个方面：我对单位大小的判断、以及我现在的困惑。可以给我容易回答的选择和一个简短填写处，一起给出，收齐后再讲解。",
      "observedModels": [
        "deepseek-flash"
      ],
      "executions": [
        {
          "name": "present_learning_ui",
          "input": {
            "layout": "stack",
            "blocks": [
              {
                "id": "size_judge",
                "type": "choice",
                "purpose": "diagnostic",
                "prompt": "凭直觉判断：下面哪一组单位的大小关系是对的？（不用算，选你觉得最顺眼的）",
                "options": [
                  {
                    "id": "a",
                    "label": "1 米 > 1 厘米 > 1 毫米"
                  },
                  {
                    "id": "b",
                    "label": "1 厘米 > 1 米 > 1 毫米"
                  },
                  {
                    "id": "c",
                    "label": "1 毫米 > 1 厘米 > 1 米"
                  },
                  {
                    "id": "d",
                    "label": "说不准，我平时靠记公式，不靠感觉"
                  }
                ],
                "allowNotes": true
              },
              {
                "id": "size_judge2",
                "type": "choice",
                "purpose": "diagnostic",
                "prompt": "再判断一个：1 千克和 1000 克相比，哪个更重？",
                "options": [
                  {
                    "id": "a",
                    "label": "1 千克更重"
                  },
                  {
                    "id": "b",
                    "label": "1000 克更重"
                  },
                  {
                    "id": "c",
                    "label": "一样重"
                  },
                  {
                    "id": "d",
                    "label": "不确定"
                  }
                ],
                "allowNotes": true
              },
              {
                "id": "confusion",
                "type": "fill_blank",
                "purpose": "diagnostic",
                "prompt": "用一两句话说说你现在最卡的地方（写关键词也行，比如“不知道该乘还是该除”“小数点往哪边移”“记不住进率”）。",
                "fields": [
                  {
                    "id": "stuck",
                    "label": "我最卡的是……"
                  },
                  {
                    "id": "example",
                    "label": "（可选）一道我做错或看不懂的题："
                  }
                ],
                "allowNotes": true
              }
            ]
          },
          "decoded": true,
          "questionCount": 3
        }
      ],
      "events": [
        {
          "type": "text_delta",
          "text": "我会同时了解这两方面，请按你的直觉作答即可。"
        },
        {
          "type": "tool_status"
        },
        {
          "type": "ui"
        },
        {
          "type": "tool_status"
        },
        {
          "type": "completed",
          "content": "我会同时了解这两方面，请按你的直觉作答即可。",
          "waiting": true
        }
      ],
      "passed": true
    },
    {
      "name": "plain-chat",
      "prompt": "你好，先简单打个招呼就好，一句话即可。",
      "observedModels": [
        "deepseek-flash"
      ],
      "executions": [],
      "events": [
        {
          "type": "text_delta",
          "text": "你好！很高兴见到你，今天想一起学点什么？"
        },
        {
          "type": "completed",
          "content": "你好！很高兴见到你，今天想一起学点什么？",
          "waiting": false
        }
      ],
      "passed": true
    }
  ]
}
```
