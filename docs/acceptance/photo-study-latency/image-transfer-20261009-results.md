# 十图原始结构化结果

全部 20 次探索、40 次正式对照、12 次裁剪核对均保留，无模型失败或剔除。输出仅含合成题。JSON 从 SSH 文本逐行解析，排除空行；不冒称与原始终端文件逐字节相同。

```json
{
  "probe": [
    {
      "kind": "identity",
      "modelId": 17,
      "provider": "deepseek",
      "modelCode": "deepseek-flash",
      "endpoint": "https://api.deepseek.com/v1/chat/completions",
      "sourceSha256": "d9326add713be28f6df655dfdea7a12994990c21069f1301e99df667068b6c7e"
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 0,
      "variant": "original",
      "originalBytes": 1996886,
      "imageBytes": 1996886,
      "inputSha256": "ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04",
      "prepareMs": 0,
      "requestBytes": 2667845,
      "headersMs": 2447,
      "networkMs": 3884,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 183,
        "total_tokens": 2296,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3981
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1996886,
      "imageBytes": 230381,
      "inputSha256": "ccbdd99e94b67343d9b08d29ce48c4cc7aae885c58045b47621655c4769ff2a4",
      "prepareMs": 93,
      "requestBytes": 312506,
      "headersMs": 396,
      "networkMs": 1568,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 186,
        "total_tokens": 2299,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1089
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "1. 分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "1. 分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1670
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2008205,
      "imageBytes": 185005,
      "inputSha256": "04cdd1cad36a79d054df1d6b076ca9d4b8c9b7ed8018e1033f21161549653acb",
      "prepareMs": 61,
      "requestBytes": 252007,
      "headersMs": 274,
      "networkMs": 1331,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1097
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1397
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 0,
      "variant": "original",
      "originalBytes": 2008205,
      "imageBytes": 2008205,
      "inputSha256": "60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb",
      "prepareMs": 0,
      "requestBytes": 2682938,
      "headersMs": 2129,
      "networkMs": 3330,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3356
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 0,
      "variant": "original",
      "originalBytes": 1974228,
      "imageBytes": 1974228,
      "inputSha256": "879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee",
      "prepareMs": 0,
      "requestBytes": 2637634,
      "headersMs": 2393,
      "networkMs": 3727,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 196
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 181,
            "width": 826,
            "height": 116
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 492,
            "width": 870,
            "height": 218
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 868,
            "width": 870,
            "height": 233
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 3757
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1974228,
      "imageBytes": 216956,
      "inputSha256": "3a5b5c3734d743153c4b19f23113fedf711b0d624cd766b9fe37c0952f153830",
      "prepareMs": 55,
      "requestBytes": 294607,
      "headersMs": 439,
      "networkMs": 1616,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1092
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 173,
            "width": 826,
            "height": 146
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 477,
            "width": 848,
            "height": 219
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 868,
            "width": 848,
            "height": 262
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 1679
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1955317,
      "imageBytes": 219625,
      "inputSha256": "f75eb6c4a6cff917103ba0d4f431ee25e09dc9f1983c4c7f0880da55d215656b",
      "prepareMs": 65,
      "requestBytes": 298166,
      "headersMs": 352,
      "networkMs": 1909,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 136,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1089
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1980
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 0,
      "variant": "original",
      "originalBytes": 1955317,
      "imageBytes": 1955317,
      "inputSha256": "95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1",
      "prepareMs": 0,
      "requestBytes": 2612421,
      "headersMs": 2330,
      "networkMs": 3590,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 136,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3614
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 0,
      "variant": "original",
      "originalBytes": 2138755,
      "imageBytes": 2138755,
      "inputSha256": "29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5",
      "prepareMs": 0,
      "requestBytes": 2857005,
      "headersMs": 2655,
      "networkMs": 3888,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3918
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2138755,
      "imageBytes": 254456,
      "inputSha256": "c7c763cdf4dea804883427289221f6c8664e55d75c92cd58965472922d9d3153",
      "prepareMs": 50,
      "requestBytes": 344606,
      "headersMs": 469,
      "networkMs": 1539,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1089
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1597
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1919665,
      "imageBytes": 209948,
      "inputSha256": "1f9695b177d84af9047e7c38dbe2e953a0aea26b4e63aa49150e86d5a782fff9",
      "prepareMs": 55,
      "requestBytes": 285262,
      "headersMs": 412,
      "networkMs": 1580,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1089
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1640
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 0,
      "variant": "original",
      "originalBytes": 1919665,
      "imageBytes": 1919665,
      "inputSha256": "d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e",
      "prepareMs": 0,
      "requestBytes": 2564885,
      "headersMs": 2159,
      "networkMs": 3384,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3409
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 0,
      "variant": "original",
      "originalBytes": 2108603,
      "imageBytes": 2108603,
      "inputSha256": "973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e",
      "prepareMs": 0,
      "requestBytes": 2816802,
      "headersMs": 2685,
      "networkMs": 4143,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 140,
        "total_tokens": 2261,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4169
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2108603,
      "imageBytes": 217165,
      "inputSha256": "7ecf549b225b764c80cac98534edcbe46e7c051ab2b86c9658815e9bee119f54",
      "prepareMs": 46,
      "requestBytes": 294887,
      "headersMs": 435,
      "networkMs": 1948,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 140,
        "total_tokens": 2261,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1097
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\ x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\ x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1999
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2037257,
      "imageBytes": 222437,
      "inputSha256": "44586ba83b27550ec769ee1d77eb60c1b2a3de2563f5f8f4d41f6ebf9c4daf4f",
      "prepareMs": 70,
      "requestBytes": 301914,
      "headersMs": 287,
      "networkMs": 1665,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 150,
        "total_tokens": 2263,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1089
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1740
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 0,
      "variant": "original",
      "originalBytes": 2037257,
      "imageBytes": 2037257,
      "inputSha256": "6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830",
      "prepareMs": 0,
      "requestBytes": 2721673,
      "headersMs": 2545,
      "networkMs": 4200,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 150,
        "total_tokens": 2263,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4225
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 0,
      "variant": "original",
      "originalBytes": 1989015,
      "imageBytes": 1989015,
      "inputSha256": "d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a",
      "prepareMs": 0,
      "requestBytes": 2657350,
      "headersMs": 2489,
      "networkMs": 3879,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3906
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1989015,
      "imageBytes": 220936,
      "inputSha256": "9dbd5674dd3ae2fb3acc69ed3da4f6ab67024c96789608bd76bb9654319e2630",
      "prepareMs": 62,
      "requestBytes": 299915,
      "headersMs": 348,
      "networkMs": 1797,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1083
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1866
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2048020,
      "imageBytes": 238492,
      "inputSha256": "29bd905eb2789a8dca697c4eca6f2fc232bcaa6b56772b928eae7ff368cfbb3e",
      "prepareMs": 43,
      "requestBytes": 323323,
      "headersMs": 308,
      "networkMs": 1377,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1024
        },
        "prompt_cache_hit_tokens": 1024,
        "prompt_cache_miss_tokens": 1083
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1426
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 0,
      "variant": "original",
      "originalBytes": 2048020,
      "imageBytes": 2048020,
      "inputSha256": "83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70",
      "prepareMs": 0,
      "requestBytes": 2736026,
      "headersMs": 2101,
      "networkMs": 4069,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4100
    }
  ],
  "formal": [
    {
      "kind": "identity",
      "modelId": 17,
      "provider": "deepseek",
      "modelCode": "deepseek-flash",
      "endpoint": "https://api.deepseek.com/v1/chat/completions",
      "sourceSha256": "d9326add713be28f6df655dfdea7a12994990c21069f1301e99df667068b6c7e"
    },
    {
      "kind": "candidate",
      "sha256": "68f27ab451409dc5f3bd876a6c86b10c3ce5e6bb4ff9aed04cb4025ccf996bdd"
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 0,
      "variant": "original",
      "originalBytes": 1996886,
      "imageBytes": 1996886,
      "inputSha256": "ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04",
      "prepareMs": 97,
      "requestBytes": 2667845,
      "headersMs": 2185,
      "networkMs": 3601,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 183,
        "total_tokens": 2296,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3684
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1996886,
      "imageBytes": 230381,
      "inputSha256": "ccbdd99e94b67343d9b08d29ce48c4cc7aae885c58045b47621655c4769ff2a4",
      "prepareMs": 79,
      "requestBytes": 312506,
      "headersMs": 152,
      "networkMs": 1701,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 183,
        "total_tokens": 2296,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1780
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2008205,
      "imageBytes": 185005,
      "inputSha256": "04cdd1cad36a79d054df1d6b076ca9d4b8c9b7ed8018e1033f21161549653acb",
      "prepareMs": 56,
      "requestBytes": 252007,
      "headersMs": 124,
      "networkMs": 1468,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1524
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 0,
      "variant": "original",
      "originalBytes": 2008205,
      "imageBytes": 2008205,
      "inputSha256": "60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb",
      "prepareMs": 44,
      "requestBytes": 2682938,
      "headersMs": 2141,
      "networkMs": 3345,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3372
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 0,
      "variant": "original",
      "originalBytes": 1974228,
      "imageBytes": 1974228,
      "inputSha256": "879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee",
      "prepareMs": 56,
      "requestBytes": 2637634,
      "headersMs": 2347,
      "networkMs": 3359,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 196
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 173,
            "width": 826,
            "height": 132
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 477,
            "width": 848,
            "height": 204
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 854,
            "width": 848,
            "height": 218
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 3399
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1974228,
      "imageBytes": 216956,
      "inputSha256": "3a5b5c3734d743153c4b19f23113fedf711b0d624cd766b9fe37c0952f153830",
      "prepareMs": 59,
      "requestBytes": 294607,
      "headersMs": 284,
      "networkMs": 1435,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 196
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 173,
            "width": 826,
            "height": 146
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 477,
            "width": 848,
            "height": 233
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 868,
            "width": 848,
            "height": 262
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 1493
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1955317,
      "imageBytes": 219625,
      "inputSha256": "f75eb6c4a6cff917103ba0d4f431ee25e09dc9f1983c4c7f0880da55d215656b",
      "prepareMs": 80,
      "requestBytes": 298166,
      "headersMs": 170,
      "networkMs": 1710,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 136,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1788
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 0,
      "variant": "original",
      "originalBytes": 1955317,
      "imageBytes": 1955317,
      "inputSha256": "95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1",
      "prepareMs": 40,
      "requestBytes": 2612421,
      "headersMs": 2320,
      "networkMs": 3595,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 139,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "6. 解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "6. 解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3618
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 0,
      "variant": "original",
      "originalBytes": 2138755,
      "imageBytes": 2138755,
      "inputSha256": "29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5",
      "prepareMs": 66,
      "requestBytes": 2857005,
      "headersMs": 2504,
      "networkMs": 3669,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3706
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2138755,
      "imageBytes": 254456,
      "inputSha256": "c7c763cdf4dea804883427289221f6c8664e55d75c92cd58965472922d9d3153",
      "prepareMs": 58,
      "requestBytes": 344606,
      "headersMs": 250,
      "networkMs": 1472,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1530
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1919665,
      "imageBytes": 209948,
      "inputSha256": "1f9695b177d84af9047e7c38dbe2e953a0aea26b4e63aa49150e86d5a782fff9",
      "prepareMs": 94,
      "requestBytes": 285262,
      "headersMs": 176,
      "networkMs": 1323,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1415
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 0,
      "variant": "original",
      "originalBytes": 1919665,
      "imageBytes": 1919665,
      "inputSha256": "d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e",
      "prepareMs": 43,
      "requestBytes": 2564885,
      "headersMs": 2118,
      "networkMs": 3432,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3456
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 0,
      "variant": "original",
      "originalBytes": 2108603,
      "imageBytes": 2108603,
      "inputSha256": "973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e",
      "prepareMs": 55,
      "requestBytes": 2816802,
      "headersMs": 2543,
      "networkMs": 4123,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 141,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4155
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2108603,
      "imageBytes": 217165,
      "inputSha256": "7ecf549b225b764c80cac98534edcbe46e7c051ab2b86c9658815e9bee119f54",
      "prepareMs": 62,
      "requestBytes": 294887,
      "headersMs": 277,
      "networkMs": 1542,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 141,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\ x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\ x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1602
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2037257,
      "imageBytes": 222437,
      "inputSha256": "44586ba83b27550ec769ee1d77eb60c1b2a3de2563f5f8f4d41f6ebf9c4daf4f",
      "prepareMs": 66,
      "requestBytes": 301914,
      "headersMs": 160,
      "networkMs": 1261,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 150,
        "total_tokens": 2263,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1326
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 0,
      "variant": "original",
      "originalBytes": 2037257,
      "imageBytes": 2037257,
      "inputSha256": "6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830",
      "prepareMs": 43,
      "requestBytes": 2721673,
      "headersMs": 1896,
      "networkMs": 3112,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 150,
        "total_tokens": 2263,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3137
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 0,
      "variant": "original",
      "originalBytes": 1989015,
      "imageBytes": 1989015,
      "inputSha256": "d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a",
      "prepareMs": 42,
      "requestBytes": 2657350,
      "headersMs": 2378,
      "networkMs": 3517,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3540
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 1989015,
      "imageBytes": 220936,
      "inputSha256": "9dbd5674dd3ae2fb3acc69ed3da4f6ab67024c96789608bd76bb9654319e2630",
      "prepareMs": 54,
      "requestBytes": 299915,
      "headersMs": 235,
      "networkMs": 1655,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1707
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 0,
      "variant": "jpeg",
      "originalBytes": 2048020,
      "imageBytes": 238492,
      "inputSha256": "29bd905eb2789a8dca697c4eca6f2fc232bcaa6b56772b928eae7ff368cfbb3e",
      "prepareMs": 59,
      "requestBytes": 323323,
      "headersMs": 639,
      "networkMs": 1861,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1919
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 0,
      "variant": "original",
      "originalBytes": 2048020,
      "imageBytes": 2048020,
      "inputSha256": "83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70",
      "prepareMs": 48,
      "requestBytes": 2736026,
      "headersMs": 2248,
      "networkMs": 3454,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3483
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 1996886,
      "imageBytes": 230381,
      "inputSha256": "ccbdd99e94b67343d9b08d29ce48c4cc7aae885c58045b47621655c4769ff2a4",
      "prepareMs": 56,
      "requestBytes": 312506,
      "headersMs": 196,
      "networkMs": 1721,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 183,
        "total_tokens": 2296,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1776
    },
    {
      "kind": "sample",
      "id": "factorization",
      "round": 1,
      "variant": "original",
      "originalBytes": 1996886,
      "imageBytes": 1996886,
      "inputSha256": "ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04",
      "prepareMs": 40,
      "requestBytes": 2667845,
      "headersMs": 2296,
      "networkMs": 3592,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 183,
        "total_tokens": 2296,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "分解因式：$x^2-6x+9$。",
              "type": "single_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$(x-3)^2$"
                },
                {
                  "label": "B",
                  "content": "$(x+3)^2$"
                },
                {
                  "label": "C",
                  "content": "$x(x-6)$"
                },
                {
                  "label": "D",
                  "content": "$(x-9)^2$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "因式分解",
                "完全平方公式"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3615
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 1,
      "variant": "original",
      "originalBytes": 2008205,
      "imageBytes": 2008205,
      "inputSha256": "60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb",
      "prepareMs": 42,
      "requestBytes": 2682938,
      "headersMs": 2418,
      "networkMs": 3555,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3578
    },
    {
      "kind": "sample",
      "id": "geometry",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 2008205,
      "imageBytes": 185005,
      "inputSha256": "04cdd1cad36a79d054df1d6b076ca9d4b8c9b7ed8018e1033f21161549653acb",
      "prepareMs": 70,
      "requestBytes": 252007,
      "headersMs": 456,
      "networkMs": 2116,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 131,
        "total_tokens": 2252,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，在直角三角形ABC中，∠C=90°，AC=6，BC=8，求AB的长度。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "勾股定理",
                "直角三角形"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 2185
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 1974228,
      "imageBytes": 216956,
      "inputSha256": "3a5b5c3734d743153c4b19f23113fedf711b0d624cd766b9fe37c0952f153830",
      "prepareMs": 62,
      "requestBytes": 294607,
      "headersMs": 178,
      "networkMs": 1336,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 196
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 173,
            "width": 826,
            "height": 117
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 477,
            "width": 826,
            "height": 204
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 868,
            "width": 826,
            "height": 204
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 1396
    },
    {
      "kind": "sample",
      "id": "three-questions",
      "round": 1,
      "variant": "original",
      "originalBytes": 1974228,
      "imageBytes": 1974228,
      "inputSha256": "879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee",
      "prepareMs": 40,
      "requestBytes": 2637634,
      "headersMs": 2209,
      "networkMs": 3380,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2116,
        "completion_tokens": 107,
        "total_tokens": 2223,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 196
      },
      "result": [
        {
          "rect": {
            "x": 130,
            "y": 173,
            "width": 826,
            "height": 146
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 477,
            "width": 848,
            "height": 219
          },
          "materialRects": []
        },
        {
          "rect": {
            "x": 130,
            "y": 854,
            "width": 848,
            "height": 232
          },
          "materialRects": []
        }
      ],
      "ok": true,
      "elapsedMs": 3403
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 1,
      "variant": "original",
      "originalBytes": 1955317,
      "imageBytes": 1955317,
      "inputSha256": "95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1",
      "prepareMs": 44,
      "requestBytes": 2612421,
      "headersMs": 4258,
      "networkMs": 5743,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 136,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 5767
    },
    {
      "kind": "sample",
      "id": "fraction-equation",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 1955317,
      "imageBytes": 219625,
      "inputSha256": "f75eb6c4a6cff917103ba0d4f431ee25e09dc9f1983c4c7f0880da55d215656b",
      "prepareMs": 76,
      "requestBytes": 298166,
      "headersMs": 225,
      "networkMs": 1399,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 136,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程：$\\frac{x-1}{3}+\\frac{x+2}{2}=4$。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一元一次方程",
                "解一元一次方程",
                "去分母"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1473
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 2138755,
      "imageBytes": 254456,
      "inputSha256": "c7c763cdf4dea804883427289221f6c8664e55d75c92cd58965472922d9d3153",
      "prepareMs": 77,
      "requestBytes": 344606,
      "headersMs": 171,
      "networkMs": 1371,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1447
    },
    {
      "kind": "sample",
      "id": "percent-profit",
      "round": 1,
      "variant": "original",
      "originalBytes": 2138755,
      "imageBytes": 2138755,
      "inputSha256": "29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5",
      "prepareMs": 61,
      "requestBytes": 2857005,
      "headersMs": 1861,
      "networkMs": 2990,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 133,
        "total_tokens": 2246,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "百分数应用",
                "利润率"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3029
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 1,
      "variant": "original",
      "originalBytes": 1919665,
      "imageBytes": 1919665,
      "inputSha256": "d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e",
      "prepareMs": 43,
      "requestBytes": 2564885,
      "headersMs": 2229,
      "networkMs": 3491,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3516
    },
    {
      "kind": "sample",
      "id": "probability",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 1919665,
      "imageBytes": 209948,
      "inputSha256": "1f9695b177d84af9047e7c38dbe2e953a0aea26b4e63aa49150e86d5a782fff9",
      "prepareMs": 57,
      "requestBytes": 285262,
      "headersMs": 682,
      "networkMs": 2099,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 149,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "概率",
                "古典概型"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 2155
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 2108603,
      "imageBytes": 217165,
      "inputSha256": "7ecf549b225b764c80cac98534edcbe46e7c051ab2b86c9658815e9bee119f54",
      "prepareMs": 55,
      "requestBytes": 294887,
      "headersMs": 270,
      "networkMs": 1556,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 141,
        "total_tokens": 2262,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "解二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1611
    },
    {
      "kind": "sample",
      "id": "simultaneous-equations",
      "round": 1,
      "variant": "original",
      "originalBytes": 2108603,
      "imageBytes": 2108603,
      "inputSha256": "973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e",
      "prepareMs": 55,
      "requestBytes": 2816802,
      "headersMs": 2382,
      "networkMs": 4138,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2121,
        "completion_tokens": 140,
        "total_tokens": 2261,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 201
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1536,
            "height": 1024
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "二元一次方程组",
                "代入消元法",
                "加减消元法"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4176
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 1,
      "variant": "original",
      "originalBytes": 2037257,
      "imageBytes": 2037257,
      "inputSha256": "6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830",
      "prepareMs": 58,
      "requestBytes": 2721673,
      "headersMs": 2261,
      "networkMs": 3396,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 150,
        "total_tokens": 2263,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数解析式",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3422
    },
    {
      "kind": "sample",
      "id": "linear-function",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 2037257,
      "imageBytes": 222437,
      "inputSha256": "44586ba83b27550ec769ee1d77eb60c1b2a3de2563f5f8f4d41f6ebf9c4daf4f",
      "prepareMs": 62,
      "requestBytes": 301914,
      "headersMs": 258,
      "networkMs": 1668,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2113,
        "completion_tokens": 148,
        "total_tokens": 2261,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 193
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1672,
            "height": 941
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "一次函数y=kx+b的图象经过点(1,2)和(3,6)。求k、b的值，并求x=-2时y的值。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "一次函数",
                "待定系数法",
                "函数值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1729
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 1989015,
      "imageBytes": 220936,
      "inputSha256": "9dbd5674dd3ae2fb3acc69ed3da4f6ab67024c96789608bd76bb9654319e2630",
      "prepareMs": 55,
      "requestBytes": 299915,
      "headersMs": 145,
      "networkMs": 1619,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 1674
    },
    {
      "kind": "sample",
      "id": "sector-geometry",
      "round": 1,
      "variant": "original",
      "originalBytes": 1989015,
      "imageBytes": 1989015,
      "inputSha256": "d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a",
      "prepareMs": 41,
      "requestBytes": 2657350,
      "headersMs": 2305,
      "networkMs": 3660,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 142,
        "total_tokens": 2249,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "如图，扇形AOB的半径是6厘米，圆心角∠AOB=60°。求这个扇形的面积和周长，结果保留π。",
              "type": "short_answer",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [],
              "subject": "数学",
              "knowledgePoints": [
                "扇形面积",
                "扇形周长",
                "弧长"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 3683
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 1,
      "variant": "original",
      "originalBytes": 2048020,
      "imageBytes": 2048020,
      "inputSha256": "83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70",
      "prepareMs": 43,
      "requestBytes": 2736026,
      "headersMs": 2698,
      "networkMs": 4054,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 4078
    },
    {
      "kind": "sample",
      "id": "multiple-choice",
      "round": 1,
      "variant": "jpeg",
      "originalBytes": 2048020,
      "imageBytes": 238492,
      "inputSha256": "29bd905eb2789a8dca697c4eca6f2fc232bcaa6b56772b928eae7ff368cfbb3e",
      "prepareMs": 51,
      "requestBytes": 323323,
      "headersMs": 910,
      "networkMs": 2371,
      "reportedModel": "deepseek-flash",
      "usage": {
        "prompt_tokens": 2107,
        "completion_tokens": 190,
        "total_tokens": 2297,
        "prompt_tokens_details": {
          "cached_tokens": 1920
        },
        "prompt_cache_hit_tokens": 1920,
        "prompt_cache_miss_tokens": 187
      },
      "result": [
        {
          "rect": {
            "x": 0,
            "y": 0,
            "width": 1448,
            "height": 1086
          },
          "materialRects": [],
          "source": {
            "rawCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "displayCard": {
              "title": "下列计算正确的是（多选）。",
              "type": "multiple_choice",
              "difficulty": 1,
              "correctAnswer": "",
              "analysis": "",
              "options": [
                {
                  "label": "A",
                  "content": "$\\sqrt{9}=3$"
                },
                {
                  "label": "B",
                  "content": "$(-2)^2=-4$"
                },
                {
                  "label": "C",
                  "content": "$2^{-1}=\\frac{1}{2}$"
                },
                {
                  "label": "D",
                  "content": "$|-5|=5$"
                }
              ],
              "subject": "数学",
              "knowledgePoints": [
                "算术平方根",
                "有理数的乘方",
                "负整数指数幂",
                "绝对值"
              ],
              "userAnswer": "",
              "errorReason": "待确认",
              "remediation": "按分步提示完成变式训练。",
              "stepHints": [],
              "pitfalls": [],
              "recognitionEvidence": {
                "complete": true,
                "missing": [],
                "answerStatus": "not_provided",
                "source": "image"
              },
              "variants": []
            },
            "model": {
              "id": 17,
              "provider": "deepseek",
              "modelCode": "deepseek-flash",
              "apiEndpoint": "https://api.deepseek.com/v1/chat/completions",
              "updatedAt": "2026-09-22T07:08:14.766Z"
            },
            "requiresReference": true
          }
        }
      ],
      "ok": true,
      "elapsedMs": 2422
    }
  ],
  "cropChecks": [
    {
      "kind": "identity",
      "modelId": 17,
      "provider": "deepseek",
      "modelCode": "deepseek-flash",
      "endpoint": "https://api.deepseek.com/v1/chat/completions",
      "sourceSha256": "d9326add713be28f6df655dfdea7a12994990c21069f1301e99df667068b6c7e"
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "original",
      "index": 0,
      "rect": {
        "x": 130,
        "y": 173,
        "width": 826,
        "height": 132
      },
      "card": {
        "title": "解方程：2x + 5 = 17。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "一元一次方程",
          "解一元一次方程"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "original",
      "index": 1,
      "rect": {
        "x": 130,
        "y": 477,
        "width": 848,
        "height": 204
      },
      "card": {
        "title": "一辆汽车以每小时60千米的速度行驶，行驶了2.5小时，这辆汽车一共行驶了多少千米？",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "行程问题",
          "速度、时间与路程的关系"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "original",
      "index": 2,
      "rect": {
        "x": 130,
        "y": 854,
        "width": 848,
        "height": 218
      },
      "card": {
        "title": "化简分式：$\\frac{x^2-9}{x-3}$，其中$x\\neq 3$。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "分式化简",
          "平方差公式",
          "分式有意义的条件"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "jpeg",
      "index": 0,
      "rect": {
        "x": 130,
        "y": 173,
        "width": 826,
        "height": 146
      },
      "card": {
        "title": "解方程：2x + 5 = 17。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "一元一次方程",
          "解方程"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "jpeg",
      "index": 1,
      "rect": {
        "x": 130,
        "y": 477,
        "width": 848,
        "height": 233
      },
      "card": {
        "title": "一辆汽车以每小时60千米的速度行驶，行驶了2.5小时，这辆汽车一共行驶了多少千米？",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "行程问题",
          "速度、时间与路程的关系"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 0,
      "variant": "jpeg",
      "index": 2,
      "rect": {
        "x": 130,
        "y": 868,
        "width": 848,
        "height": 262
      },
      "card": {
        "title": "化简分式：$\\frac{x^2-9}{x-3}$，其中$x\\neq 3$。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "分式化简",
          "平方差公式",
          "分式有意义的条件"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "jpeg",
      "index": 0,
      "rect": {
        "x": 130,
        "y": 173,
        "width": 826,
        "height": 117
      },
      "card": {
        "title": "解方程：2x + 5 = 17。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "一元一次方程",
          "解方程"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "jpeg",
      "index": 1,
      "rect": {
        "x": 130,
        "y": 477,
        "width": 826,
        "height": 204
      },
      "card": {
        "title": "一辆汽车以每小时60千米的速度行驶，行驶了2.5小时，这辆汽车一共行驶了多少千米？",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "行程问题",
          "速度、时间与路程的关系"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "jpeg",
      "index": 2,
      "rect": {
        "x": 130,
        "y": 868,
        "width": 826,
        "height": 204
      },
      "card": {
        "title": "化简分式：$\\frac{x^2-9}{x-3}$，其中$x\\neq 3$。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "分式化简",
          "平方差公式",
          "分式有意义的条件"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "original",
      "index": 0,
      "rect": {
        "x": 130,
        "y": 173,
        "width": 826,
        "height": 146
      },
      "card": {
        "title": "3. 解方程：2x + 5 = 17。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "一元一次方程",
          "解一元一次方程"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "original",
      "index": 1,
      "rect": {
        "x": 130,
        "y": 477,
        "width": 848,
        "height": 219
      },
      "card": {
        "title": "一辆汽车以每小时60千米的速度行驶，行驶了2.5小时，这辆汽车一共行驶了多少千米？",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "行程问题",
          "速度、时间与路程的关系"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    },
    {
      "kind": "crop",
      "round": 1,
      "variant": "original",
      "index": 2,
      "rect": {
        "x": 130,
        "y": 854,
        "width": 848,
        "height": 232
      },
      "card": {
        "title": "化简分式：$\\frac{x^2-9}{x-3}$，其中$x\\neq 3$。",
        "type": "short_answer",
        "difficulty": 1,
        "correctAnswer": "",
        "analysis": "",
        "options": [],
        "subject": "数学",
        "knowledgePoints": [
          "分式化简",
          "平方差公式",
          "分式有意义的条件"
        ],
        "userAnswer": "",
        "errorReason": "待确认",
        "remediation": "按分步提示完成变式训练。",
        "stepHints": [],
        "pitfalls": [],
        "recognitionEvidence": {
          "complete": true,
          "missing": [],
          "answerStatus": "not_provided",
          "source": "image"
        },
        "variants": []
      }
    }
  ],
  "original": {
    "n": 20,
    "success": 20,
    "p50": 3559.0,
    "p95": 4255.55,
    "max": 5767,
    "headersMedian": 2300.5,
    "imageBytesMedian": 2002545.5
  },
  "candidate": {
    "n": 20,
    "success": 20,
    "p50": 1642.5,
    "p95": 2196.85,
    "max": 2422,
    "headersMedian": 230.0,
    "imageBytesMedian": 220280.5
  }
}
```
