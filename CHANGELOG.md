# 更新日志 / Changelog

按版本倒序。每个版本先中文后英文。只记录**用户能感知的改动**;实现细节看 `git log`。
Newest first. Chinese and English per version. Only user-visible changes; see `git log` for internals.

## 发布状态 / Release status

| 版本 | 日期 | npm | 说明 |
| --- | --- | --- | --- |
| 0.5.3 | 2027-01-01 | 待发布 | 适配 DSH 0.4.0-rc.2 和 0.4.1-alpha.2 |
| 0.5.2 | 2026-12-28 | ✅ latest | 适配 DSH 0.4，修复模型选择和文件夹接力 |
| 0.5.1 | 2026-12-15 | ✅ | 修复设置读写与团队开关样式 |
| 0.5.0 | 2026-11-27 | ✅ | Agent Teams 集成 |
| 0.4.9 | 2026-10-29 | ✅ | 收录 0.4.7、0.4.8 的全部改动 |
| 0.4.8 | 2026-10-28 | ✅ | |
| 0.4.7 | 2026-10-28 | — | 已 tag `v0.4.7`,未发布 |
| 0.4.6 | 2026-10-28 | — | 未 tag、未发布 |
| 0.4.5 | 2026-10-28 | ✅ | |
| 0.4.3 | 2026-10-28 | — | 未 tag、未发布(内容随 0.4.5 上线) |
| 0.4.2 | 2026-10-28 | ✅ | |
| 0.3.5 | 2026-10-28 | — | 已 tag,未发布 |
| 0.3.4 | 2026-10-28 | — | 已 tag,未发布 |
| 0.3.3 | 2026-10-28 | — | 已 tag,未发布 |
| 0.2.3 | 2026-10-27 | — | 已 tag,未发布 |
| 0.2.2 | 2026-10-25 | ✅ | |
| 0.2.1 | 2026-10-25 | ✅ | 首个版本 |

`0.3.0`–`0.3.2`、`0.4.0`、`0.4.1` 是本地验证用的中间版本,没有单独发布,改动并入后一版。

---

## 0.5.3 — 2027-01-01

**中文**

- 保留 DSH 0.4.0-rc.1 和 rc.2 支持，修复 npm 安装时不接受 DSH 0.4.1-alpha.2 及其 Cordis 预发布版的问题。无需迁移选择器设置。

**English**

- Kept support for DSH 0.4.0-rc.1 and rc.2 and fixed npm peer ranges that rejected DSH 0.4.1-alpha.2 and its Cordis prerelease. No picker settings migration is needed.

## 0.5.2 — 2026-12-28

**中文**

- 修复 DSH 0.4.0-rc.1 拒绝加载插件的问题。输入框和 `/model` 弹窗继续使用自定义名称、分区和排序，可继续对话的子智能体也能选择模型。
- DSH 0.4 会锁定当前步骤及其重试使用的模型。文件夹接力会在请求最终失败后为下一步选好备用模型，**失败的消息需手动重发**。接力会跳过无法解析的候选，不覆盖期间手动切换的模型。

**English**

- Fixed plugin loading on DSH 0.4.0-rc.1. The composer and `/model` popup retain custom names, sections and ordering. Continuable subagents can now select models too.
- DSH 0.4 locks the model for a step and its retries. After an eligible terminal error, folder failover selects a fallback for the next step. **Resend the failed message manually.** Failover skips unresolved models and respects manual model changes made during lookup.

## 0.5.1 — 2026-12-15

**中文**

- 修复在 DSH 0.3.0-rc.2 上读取、保存选择器设置及查询文件夹接力状态时出现的 HTTP 400。读取失败时可重试，读取到完整设置前会暂停写入。
- 「使用智能体团队」开关恢复为 DSH 原版的圆形滑块、轨道和主题配色，暗色模式下关闭状态也清晰可见。仍可直接点整行切换。

**English**

- Fixed HTTP 400 errors when loading or saving picker settings and checking folder failover status on DSH 0.3.0-rc.2. You can retry failed reads. Writes stay disabled until the full settings load.
- The Agent Teams switch now matches DSH’s round thumb, track and theme colors, including a light thumb when off in dark mode. The entire row remains clickable.

## 0.5.0 — 2026-11-27

**中文**

- **在模型选择器菜单中切换智能体团队模式。** 宿主提供该服务时，可为当前会话启用或停用 Agent Teams。用过团队模式后再关闭会先确认，并保留现有任务和子智能体。

**English**

- **Toggle Agent Teams from the model picker menu.** When the host provides the service, switch Agent Teams on or off for the current session. Turning it off after use asks for confirmation and keeps existing tasks and subagents.

## 0.4.9 — 2026-10-29

**中文**

- **修复:文件夹接力带着不被支持的思考强度导致整轮失败。** 宿主在发请求前会检查模型是否声明了所选强度,不支持就直接报 `UNSUPPORTED_REASONING_EFFORT` 并结束整轮,这发生在“请求出错”回调之前,接力没法事后补救。现在已绑定文件夹的会话每次请求前,会按目标模型此刻声明的档位校正强度:模型提供就保留;不提供就用它的最高档;模型当前完全不声明推理(例如目录回退到不含强度档位的静态表)就去掉强度参数。没绑定文件夹的会话不受这个保护。
- **普通胶囊更有质感。** 蓝 / 红 / 青改成上下渐变底、1px 同色细边、顶部高光,文字向主文字色靠拢以提高对比度;悬停时边框变亮并带很淡的光晕。自定义颜色同样加了高光和细边,文字仍按对比度算法取同色系。炫彩胶囊不变。
- **分区标题更醒目。** 14px 衬线粗体,英文用内嵌的 Playfair Display(Latin 子集约 18 KB,离线可用),中文回退到系统衬线字体;底色是从左到右渐隐的深色块,吸顶时仍然盖住下面的模型行。
- **设置 → 通用 新增「分区标题艺术效果」开关**(默认开启)。关闭后恢复 DSH 原本的分区标题。配置项 `headings.art`,旧配置缺省按开启处理。
- 「分组与分区」里每个分区的批量按钮,英文文案由 `Capsule color` 缩短为 `Capsules`,避免被截断;列宽不变。
- 新增 `OFL-PlayfairDisplay.txt` 和 `NOTICE` 中的字体声明:Playfair Display 采用 SIL OFL 1.1,内嵌子集按许可要求改名为 `MPC Heading`。
- 接力与胶囊相关的 0.4.7、0.4.8 改动一并收录。

**English**

- **Fix: a folder relay could carry a reasoning effort the next model does not offer, failing the whole turn.** The host validates the requested effort before sending and ends the turn with `UNSUPPORTED_REASONING_EFFORT`. That check runs before the request-error hook, so a relay cannot recover afterwards. For sessions bound to a folder, every request is now fitted to what the target model declares right now: kept when offered, raised to its highest level when not, and dropped when the model currently declares no reasoning at all (for example a catalog that fell back to a table without effort levels). Sessions not bound to a folder are not covered.
- **Plain capsules have more depth.** Blue / red / cyan use a vertical gradient fill, a 1px same-hue edge and a top highlight, with text mixed toward the primary label color for contrast; hover brightens the edge with a faint glow. Custom colors get the same highlight and edge while keeping the contrast-safe text color. The holographic capsule is unchanged.
- **More prominent section headings.** 14px bold serif; Latin text uses an embedded Playfair Display (a ~18 KB Latin subset that works offline), CJK falls back to the system serif. The background is a dark band fading from left to right and still covers the rows underneath while the heading is sticky.
- **New toggle in Settings → General: "Styled section headings"** (on by default). Off restores the original DSH section heading. Config key `headings.art`; older configs without it count as on.
- The per-section bulk button in "Groups & partitions" is now `Capsules` in English (was `Capsule color`, which got clipped); column widths are unchanged.
- Added `OFL-PlayfairDisplay.txt` and a font notice in `NOTICE`: Playfair Display is licensed under SIL OFL 1.1, and the embedded subset is renamed `MPC Heading` as the license requires for modified versions.
- Includes the 0.4.7 and 0.4.8 changes (relay on network errors and provider refusals, holo capsule text centering).

## 0.4.8 — 2026-10-28

**中文**

- 炫彩胶囊里的文字在垂直方向偏下约 1px,改为上下不等内边距,西文上下各留 4.88px(微软雅黑差 0.3px)。胶囊高度仍是 18px,布局不变。

**English**

- Text inside the holo capsule sat about 1px low. Asymmetric padding now centres it: 4.88px above and below with Segoe UI (Microsoft YaHei is 0.3px off). The capsule is still 18px tall and the layout does not move.

## 0.4.7 — 2026-10-28

**中文**

- 文件夹接力的触发条件扩展。之前只在额度耗尽 / 限流 / 鉴权失败时换成员,遇到网络错误(`ECONNRESET`)、上游 5xx、或服务商直接拒绝(400/403/404)时会一直卡死在同一个成员上。现在:
  - 额度类错误:停用到次日零点(不变)
  - 网络 / 5xx / 超时:停用 10 分钟
  - 服务商拒绝(HTTP 400/403/404):停用 1 小时
  - 上下文超长等与「这个成员不可用」无关的错误仍然不接力
- 同一请求里所有成员都被拒绝时,会撤销这些短停用,避免一次坏请求把整个文件夹锁死一小时。

**English**

- Folder failover now also triggers on network errors (`ECONNRESET`), upstream 5xx and provider refusals (HTTP 400/403/404), not just quota / rate limit / auth. Previously one flaky member could keep receiving every request.
  - Quota errors: parked until the next local midnight (unchanged)
  - Transport / 5xx / timeout: parked for 10 minutes
  - Provider refusal (HTTP 400/403/404): parked for 1 hour
  - Context overflow and other errors unrelated to member usability still never relay
- When every member refuses the same request, those short parkings are undone so one bad request cannot lock the whole folder for an hour.

## 0.4.6 — 2026-10-28

**中文**

- 去掉炫彩胶囊上多余的白紫色焦点环。输入框的触发器本身已经画了焦点环,叠加后显得刺眼;悬停和键盘聚焦现在只让光晕轻微变亮。

**English**

- Removed the extra white/violet focus ring on the holo capsule. The composer trigger already draws its own focus ring, and stacking them looked harsh; hover and keyboard focus now only brighten the glow slightly.

## 0.4.5 — 2026-10-28

**中文**

- 炫彩胶囊重做,每个胶囊独立动画:彩虹边框 5.5s 转一圈,一道冷色折射光 9s 反向漂移,紫色与青色光晕各自呼吸。
- 去掉横穿胶囊的扫光带(它压在边框图层上,让边缘看起来比边框还粗)。
- 光晕收敛到 4–6px,悬停不再放大,只多转一点边框;输入框那一行上下只有约 5px,不会再被光晕糊住。
- 修正光晕被父容器裁成矩形的问题(用抵消的 padding/margin,布局不动)。
- `prefers-reduced-motion` 下保留静态渐变边框,键盘焦点有内侧描边。

**English**

- The holo capsule is now animated per capsule: the rainbow border turns every 5.5 s, a pale catch-light drifts the other way every 9 s, and the violet and cyan glows breathe on their own periods.
- Removed the left-to-right sheen band; it sat on top of the border layer and made the edge look thicker than the border.
- Glow is 4–6 px and no longer grows on hover (hover only gives the border an extra turn); the composer row only leaves about 5 px above and below the capsule.
- Fixed the glow being clipped into a rectangle by its parent container (cancelling padding/margin, so the layout does not move).
- `prefers-reduced-motion` keeps the static gradient border; keyboard focus draws an inner ring.

## 0.4.3 — 2026-10-28

**中文**

- 重启 DSH 后不再长时间显示「正在加载模型…」:把上一次成功的模型目录和每个会话上次使用的模型缓存到 localStorage,宿主重建目录期间先画缓存。
- `/model` 弹窗改为包装宿主的注册表,不再每秒轮询。
- 接力逻辑搬到可单测的 `src/relay.js` 并加固:尊重插件的启用开关;同一次请求里每个成员最多跳一次,避免在失败的切换里打转;宿主的 selectModel 被拒绝时不再偷偷改路由;只处理与当前路由 provider 一致的错误。
- 文件夹绑定与停用状态持久化到 `~/.dsh/state/dsh-model-picker-control.json`,重启后不丢(不写进 `config.picker`,那会触发宿主重载整个模型目录)。
- 清理死代码,补 MIT NOTICE,`prims.js` 的说明从「照搬宿主」改为「改编自宿主」。

**English**

- No more long "Loading models..." after a full DSH restart: the last good model catalog and each session's last model are cached in localStorage and painted while the host rebuilds its catalog.
- The `/model` popup now wraps the host's contribution registry instead of polling every second.
- Failover moved into the unit-tested `src/relay.js` and hardened: it honours the plugin's `enabled` switch, allows at most one hop per member per request, no longer re-routes behind the UI's back when the host refuses a `selectModel`, and ignores errors whose provider differs from the routed request.
- Folder bindings and parked members persist to `~/.dsh/state/dsh-model-picker-control.json` and survive restarts (not written into `config.picker`, which would make the host reload its whole model catalog).
- Removed dead code, added the MIT NOTICE, and reworded the `prims.js` header from "verbatim" to "adapted".

## 0.4.2 — 2026-10-28

**中文**

- 胶囊新增两种色调:自定义颜色(取色器 + 十六进制/RGB,默认白色,文字颜色自动推导为同色系且对比度足够)和炫彩(彩虹边框)。
- 胶囊可以只有颜色没有文字;每个胶囊有单独的清除按钮。
- 分区行新增「胶囊颜色」,一键把某个分区里所有模型设成同一色调;「清除空胶囊」一次删掉所有无色胶囊。
- 设置页的隐藏复选框换成眼睛图标,每个 provider 卡片标题栏加一只眼睛,一键显示/隐藏该 provider 的所有模型。
- 设置页改用固定栅格,列对齐、不再换行或溢出,窄宽度自动收拢。
- 修复:接力只考虑文件夹所在分组里可见的成员。

**English**

- Two new capsule tones: a free custom colour (picker + hex/RGB, default white, text colour derived in the same hue with enough contrast) and holo (a rainbow border).
- Capsules may be colour-only, and each capsule has its own clear button.
- New per-section "Capsule colour" applies one tone to every model in the section; "Clear empty capsules" removes all text-less capsules at once.
- Hide checkboxes are now eye toggles, and each provider card has an eye in its header that shows or hides all of its models.
- The settings page uses a fixed grid, so columns line up and nothing wraps or overflows; narrow widths collapse.
- Fixed: failover only considers visible members of the folder's own group.

## 0.3.5 — 2026-10-28

**中文**

- 修复接力可能切到已隐藏成员的问题。之前隐藏了某个成员(或被隐藏的 provider、被移到别的分区)后,宿主机侧的接力仍会取原始成员表的第一个,请求被转到看不见的模型上并以 `UND_ERR_SOCKET` 失败。

**English**

- Fixed failover routing to hidden folder members. Hidden members (or members of hidden providers, or moved to another section) are now skipped, so requests no longer land on an invisible model and fail with `UND_ERR_SOCKET`.

## 0.3.4 — 2026-10-28

**中文**

- 设置页顺序调整为:通用、分组与分区、模型、选择器预览——先编辑模型,再在下方卡片里看结果。

**English**

- Settings are now ordered General, Groups and partitions, Models, Picker preview: edit the models first, then check the result in the preview card below.

## 0.3.3 — 2026-10-28

**中文**

- 新增文件夹(模型家族):把同一个显示分组里的一行拖到另一行**中间**即合并,拖上/下边缘仍是排序。文件夹在真实选择器里只占一行,在预览卡片里可展开,支持改名、胶囊、调整成员顺序、拆出成员、解散。
- 文件夹本身就是接力站:额度耗尽(QUOTA / ACCOUNT_QUOTA / RATE_LIMIT / AUTH)时,当前成员停用到次日零点,请求自动切到下一个成员;用眼睛临时隐藏的成员会被跳过。
- 思考等级跟随顶层成员,切换成员后从新成员的最高等级开始。
- 保持宿主原生外观:不显示成员小标签,行做了 memo,文件夹绑定不再吞掉点击。

**English**

- New folders (model families): drag a row onto the **middle** of another row in the same displayed group to merge them; dragging onto the top or bottom edge still reorders. A folder is a single row in the real picker and expands in the preview card (rename, capsule, reorder members, ungroup, dissolve).
- A folder works as a relay: on quota exhaustion (QUOTA / ACCOUNT_QUOTA / RATE_LIMIT / AUTH) the current member is parked until the next local midnight and the request moves to the next member; members hidden with the eye button are skipped.
- Reasoning effort follows the top member, and a member taking over starts at its highest level.
- Keeps the host's native look: no member chips, memoized rows, and folder binding no longer swallows clicks.

## 0.2.3 — 2026-10-27

**中文**

- 后缀胶囊新增「自定义」色调:任意十六进制或 RGB 颜色(默认白色),文字颜色按同色系推导并保证对比度 ≥ 4.5:1,再奇怪的颜色也看得清。
- 设置页的「通用」「分组与分区」「模型」以及模型里每个 provider 卡片都可以折叠,折叠状态记在 localStorage。
- 新增选择器预览卡片:直接拖动模型调整顺序(该分组自动切换为手动排序),眼睛按钮可临时隐藏模型,改动立即生效、无需保存。

**English**

- New "custom" capsule tone: any hex or RGB colour (default white), with the text colour derived in the same hue and kept at ≥ 4.5:1 contrast, so even odd colours stay readable.
- General, Groups and partitions, Models and every provider card under Models can be collapsed; the state is remembered in localStorage.
- New picker preview card: drag models to reorder (the group switches to manual order), and an eye button hides a model temporarily, applied at once without saving.

## 0.2.2 — 2026-10-25

**中文**

- README 改为中英双语,换用作者真实环境的截图。
- 声明 `dsh.engines.dsh`,插件市场可以据此匹配宿主版本。

**English**

- Bilingual README (Chinese and English) with real-world screenshots.
- Declare `dsh.engines.dsh` so the plugin market can match a host version.

## 0.2.1 — 2026-10-25

**中文**

- 首个版本。接管输入框的模型选择器和 `/model` 弹窗,支持改名、跨 provider 分区、排序、隐藏模型、为模型加后缀胶囊;设置页用草稿/保存的方式写回宿主设置。

**English**

- First release. Takes over the composer model picker and the `/model` popup to rename models, group them into cross-provider sections, sort, hide, and add suffix capsules; the settings page edits a draft and saves through the host settings service.
