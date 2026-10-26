# 旧读取策略失败记录

实际执行，退出码1。

```text
bash -c 'set -a; source prototypes/ai-gateway-prototype/runtime.domestic.env; set +a; EMBED_ROUTE="$AI_GATEWAY_EMBEDDING_ROUTES" node -e "JSON.parse(process.env.EMBED_ROUTE)"'

<anonymous_script>:1
{grade8-math-embedding-v1:{model:text-embedding-v4,endpointEnv:GRADE8_MATH_EMBEDDING_ENDPOINT,apiKeyEnv:DASHSCOPE_API_KEY,dimension:1024}}
 ^

SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
```

结论：shell source 会移除清单 JSON 的双引号，旧探针读取策略在请求前失败。
