# #538 旧五题判分验收

在独立 Chrome 的兼容接口验收页填完同一组五题。第五题填写「(x-1)^2，因为中间项-2x=2·x·(-1)，所以括号里用减号。」，提交判分并读回该轮。页面请求实际 Nest 接口，数据存入一次性 PostgreSQL，模型回包受控。

- 改前 91116a66569a50ba2646f4209302267af783ed49。第五题标错，一轮 4/5。
- 改后 67007b9273d0581a7f7bd0ebb8334bd9870f59b4。第五题判对，一轮 5/5，同轮读回无待判题。录像展示的是旧五题接口。

![上为改前，下为改后](comparison.png)

[播放改后实录](recording.mp4) · [GitHub 复测记录](https://github.com/qshanx/xiangyang/issues/538#issuecomment-7240224999)
