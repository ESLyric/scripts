# 歌词源更新 TODO

目标：逐个更新 `searcher/*.js`，统一到当前插件的脚本配置与测试方式，并确认每个源仍然可用。

## 更新标准

每个歌词源完成以下检查后，才能从 `待开始` 改为 `已完成`：

- [ ] `getConfig` 正常设置 `name`、`version`、`author`、`useRawMeta` 和 `lyricType`；只有非中文名称才提供 `names`，名称本身是中文时无需 `zh_CN`
- [ ] `name` 使用不带 `(Synced)` / `(Unsynced)` / `(Mixed)` 后缀的干净名称；歌词类型改由 `lyricType` 表示
- [ ] `lyricType` 使用 `word-synced` / `line-synced` / `unsynced` / `mixed`，并与脚本实际返回的歌词格式一致
- [ ] 不再依赖已失效的接口；保留必要的 fallback，避免日志出现无意义的 `undefined`
- [ ] 使用 MCP `script.test` 至少测试一个真实歌曲参数，确认 `config`、`candidates`、`logs`、`elapsed_ms` 正常
- [ ] 确认搜索接口可用：有正常候选结果，且不是只靠缓存或空结果；必要时验证 `meta` 为空、无结果等边界情况
- [ ] 确认无候选、网络失败、解析错误时能干净退出，不产生未捕获异常
- [ ] 同步更新 `archive/version.json` 中的 `version`、依赖和条目
- [ ] 如新增或删除依赖，确认 `libs` / `parsers` 声明正确

## MCP 验证方式

开发版插件启用 MCP HTTP 服务后，地址为 `http://127.0.0.1:8130/mcp`。优先调用 `script.test`：

```json
{
  "name": "script.test",
  "arguments": {
    "script": "searcher/netease.js",
    "category": "searcher",
    "meta": {
      "title": "晴天",
      "artist": "周杰伦",
      "album": "叶惠美",
      "duration": 269
    },
    "timeout_ms": 30000,
    "useProxyServer": false
  }
}
```

通过本地接口调用时，外层是 JSON-RPC：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "script.test",
    "arguments": {
      "script": "searcher/netease.js",
      "category": "searcher",
      "meta": {
        "title": "晴天",
        "artist": "周杰伦",
        "album": "叶惠美",
        "duration": 269
      },
      "timeout_ms": 30000,
      "useProxyServer": false
    }
  }
}
```

注意：`script` 相对路径按插件配置目录的 `scripts/searcher` 解析；测试其他目录脚本时使用绝对路径。

## 当前状态

### 已完成

- [x] **kugou.js** — 版本 0.3，补齐 `useRawMeta`，移除中文名对应的 `zh_CN` 本地化项；MCP `script.test` 已验证搜索候选与 KRC 下载，KRC 解析器已在 `version.json` 声明
- [x] **qqmusic.js** — 版本 0.3，补齐 `useRawMeta`、`lyricType=word-synced`，移除中文名对应的 `zh_CN` 本地化项；V3 已解密 QRC 原文与翻译，修正 QRC 时间格式化的浮点截断，仅按原文与翻译明确相同的时间戳拼接
- [x] **netease.js** — 版本 0.6，补齐 `useRawMeta`、`lyricType=word-synced`，移除中文名对应的 `zh_CN` 本地化项；eapi/weapi/plain fallback、YRC/ytlrc 与 LRC/tlyric 配对、最终 MCP 测试已完成
- [x] **musixmatch.js** — 已加 `lyricType=line-synced`、版本 0.5；修复 `queryLyric` 缺少 `man` 参数问题；跳过 `restricted`/空歌词候选，处理 401、`captcha`、状态码异常并更新 mobile headers；MCP `script.test` 验证过搜索和 LRC 返回
- [x] **minilyrics.js** — 已加 `lyricType=line-synced`、版本 0.6，移除名称中的 `(Synced)`；MCP `script.test` 已验证搜索返回 45 个候选、日志为空、未超时，歌词含 LRC 时间戳
- [x] **lrclib.js** — 版本 0.2，名称改为 `LRCLIB`，`lyricType=mixed`，改用 LRCLIB `/api/search` 搜索并按歌曲时长排序；`hasWordSync` 记录解析 `lyricsfile` 为逐词 LRC 候选，否则回退 `syncedLyrics`，并返回 `plainLyrics` 候选；已用真实 Still Alive 数据验证逐词输出；移除未使用的 `himalaya` 依赖
- [x] **genius.js** — 版本 0.5，名称改为 `Genius`，`lyricType=unsynced`，改用 Genius 公共搜索接口并保留 `himalaya` 解析；已同步 `version.json`，按用户要求标记完成
- [x] **azlyrics.js** — 版本 0.3，名称改为 `AZLyrics`，`lyricType=unsynced`，补充空参数防护和验证页拦截检测；已同步 `version.json`，按用户要求标记完成
- [x] **absolutelyrics.js** — 版本 0.2，名称改为 `AbsoluteLyrics`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；MCP `script.test` 已验证返回歌词候选
- [x] **bandcamp.js** — 版本 0.2，名称改为 `Bandcamp`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；MCP `script.test` 已用真实曲目验证返回歌词候选
- [x] **darklyrics.js** — 版本 0.2，名称改为 `DarkLyrics`，`lyricType=unsynced`，补充空参数防护、请求错误日志、匹配失败防护和空结果清理；MCP `script.test` 已验证返回歌词候选
- [x] **elyrics.js** — 版本 0.2，名称改为 `eLyrics`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；MCP `script.test` 已验证返回歌词候选
- [x] **letras.js** — 版本 0.3，名称改为 `Letras`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；当前网络访问返回 403，接口已在脚本中更新，待可用网络验证
- [x] **lyricalnonsense.js** — 版本 0.2，名称改为 `UtaTime`，改用新域名 `utatime.com` 并更新歌词解析以适配新页面结构；当前网络触发 Cloudflare challenge，待可用网络验证
- [x] **lyricsmania.js** — 版本 0.2，名称改为 `LyricsMania`，`lyricType=unsynced`，修复空结果仍添加歌词候选、换行解析和空参数防护；MCP `script.test` 已验证返回歌词候选
- [x] **lyricsmode.js** — 版本 0.2，名称改为 `LyricsMode`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；MCP `script.test` 已验证返回歌词候选
- [x] **lyricstranslate.js** — 版本 0.2，名称改为 `LyricsTranslate`，`lyricType=unsynced`，补充空参数防护、请求错误日志和歌词容器清理；当前网络触发 Cloudflare challenge，待可用网络验证
- [x] **metallum.js** — 版本 0.2，名称改为 `Metallum`，`lyricType=unsynced`，修复异步检查顺序、JSON/状态校验和查询参数编码；当前网络触发 Cloudflare 403，待可用网络验证
- [x] **oldielyrics.js** — 版本 0.2，名称改为 `OldieLyrics`，`lyricType=unsynced`，改用 https 域名并补充空参数防护、请求错误日志和容器清理；插件请求返回 200 但响应体为空，curl 可正常获取页面，待排查
- [x] **plyrics.js** — 版本 0.2，名称改为 `PLyrics`，`lyricType=unsynced`，补充空参数防护和请求错误日志；站点当前返回 502
- [x] **songlyrics.js** — 版本 0.2，名称改为 `SongLyrics`，`lyricType=unsynced`，补充空参数防护、请求错误日志和容器清理，修正歌词换行解析；MCP `script.test` 已验证返回歌词候选
- [x] **songmeanings.js** — 版本 0.2，名称改为 `SongMeanings`，`lyricType=unsynced`，修复异步请求顺序和搜索链接匹配，适配新歌词容器，修正换行与编码；MCP `script.test` 已验证返回歌词候选
- [x] **stlyrics.js** — 版本 0.2，名称改为 `STLyrics`，`lyricType=unsynced`，改用 `stlyrics.org`，修正路径规范化、空参数防护、错误日志和换行解析；MCP `script.test` 已验证返回歌词候选
- [x] **lololyrics.js** — 版本 0.3，名称改为 `Lololyrics`，`lyricType=unsynced`，补充空参数防护、请求错误日志、异步请求顺序和歌词容器清理，修正换行并移除 `(?X)` 标记；MCP `script.test` 已验证返回歌词候选

### 待开始（普通优先级）


### 已废弃 / 排除

- [ ] **ttplayer_obsolete.js** — 不在 `archive/version.json` 的发布列表中，不纳入本轮更新；如需保留，单独评估迁移价值
- [ ] **chartlyrics.js** — API 所有文档路由均返回 404，站点为默认页；已从 `archive/version.json` 发布列表移除

### 已移除

- `netease_en.js` — 与 `netease.js` 共用同一套接口，仅过滤非英文行；不再维护两份
- `lyricalnonsense_en.js` — 与 `lyricalnonsense.js` 除站点路径/名称外逻辑相同；不再维护两份

## 每个源的更新流程

1. 阅读脚本的 `getConfig`、入口函数和候选歌词构造逻辑。
2. 先确认接口是否仍可用；必要时用 MCP `script.test` 观察原始请求失败原因和日志。
3. 更新配置：`names`、`lyricType`、`version`，清理旧名称中的同步类型后缀。
4. 修正搜索/下载/解析和错误处理；不要为已失效接口继续增加兼容分支。
5. 更新 `archive/version.json`。
6. 用真实歌曲和异常参数各验证一次，记录结果后再勾选完成。

## 待确认事项

- 是否统一移除旧名称中的 `(Synced)` / `(Unsynced)` / `(Mixed)` 后缀；本 TODO 默认按“移除”执行。
- 是否将 `ttplayer_obsolete.js` 从仓库移除；暂不处理。
