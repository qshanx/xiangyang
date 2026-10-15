# Layout geometry regression

Final b87f2e89 independent reviews passed, but formal partialCI frontend failed the legacy width assertion. The pipeline is failed; after that failure, its remaining browser phase was cancelled exit143, with no proof. All earlier output is retained privately.

The standalone original case passed, and measured parent/reading widths are identical with zero horizontal padding/border. The previous assertion read the two widths through separate async calls after only two animation frames; this does not guarantee a common layout instant during responsive navigation. No production layout change was made. The check now waits for actual sidebar/main-area transitions and measures every ancestor content box together in one browser evaluation, accounting for actual padding/border/margin. The readable-width minimum stays unchanged. A deliberate50% text-column contraction must be detected; removing it must restore full-width geometry. Minimal case1/1 and complete legacy13/13 pass, zero skips.

Safe original diagnostic:

```text
# geometry-diagnostic {".structured-body":{"width":230,"left":45,"right":275,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block":{"width":230,"left":45,"right":275,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block-copy":{"width":230,"left":45,"right":275,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".normalized-body":{"width":230,"left":45,"right":275,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"}}
# geometry-diagnostic {".structured-body":{"width":340,"left":45,"right":385,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block":{"width":340,"left":45,"right":385,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block-copy":{"width":340,"left":45,"right":385,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".normalized-body":{"width":340,"left":45,"right":385,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"}}
# geometry-diagnostic {".structured-body":{"width":394.765625,"left":346.234375,"right":741,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block":{"width":394.765625,"left":346.234375,"right":741,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".structure-block-copy":{"width":394.765625,"left":346.234375,"right":741,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"},".normalized-body":{"width":394.765625,"left":346.234375,"right":741,"paddingLeft":"0px","paddingRight":"0px","borderLeft":"0px","borderRight":"0px","display":"block","columns":"none"}}
```

Final minimal fixed-case raw output:

```text
TAP version 13
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
ok 1 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 12833.552542
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 13001.899208

```
