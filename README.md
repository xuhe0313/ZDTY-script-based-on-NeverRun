# ZDTY · NeverRun iPhone helper

给 iPhone 的单文件 Scriptable 客户端，配合快捷指令个人自动化触发。当前版本为 **v1.2.0**。

## 下载与使用

- [完整安装包](NeverRun-iPhone.zip)
- [首次安装说明](INSTALL.md)
- [每天创建和自动提交的设置](AUTO-SUBMIT.md)
- [脚本文件](dist/NeverRun%20Daily.js) · [方便复制的文本版](dist/NeverRun%20Daily.txt)

使用两个独立的 iPhone 自动化，调用同一个 Scriptable 脚本：

| 时间 | 参数文件 | 操作 |
| --- | --- | --- |
| 每天 20:00 | [run.txt](dist/run.txt) | 刷新登录，创建并保存当天编号 |
| 每天 20:45 | [submit.txt](dist/submit.txt) | 再次刷新登录，提交已满 40 分钟的记录 |

[check.txt](dist/check.txt) 仅测试登录，[status.txt](dist/status.txt) 仅查询本机状态。账号信息在手机上配置，不需要编辑脚本文件。

20:00 的 run 调用 getToken → verifyToken → requestSportId；20:45 的 submit 再认证后调用 submitSport。真实时间间隔不足 40 分钟跳过，未获得完整 SSE 成功回执则禁止盲目重试。手机不运行 40 分钟等待循环。

可选的 [Safari 列表导入](SAFARI-SYNC.md) 用于保留网页手动提交流程：从通知或脚本菜单打开原站时，扩展核对账号并导入列表。直接打开旧书签不会同步新记录。使用自动提交流程无需安装此扩展。

根据公开前端 main 分支（2026-11-22 获取）的接口与编码格式独立实现；公开前端不等于线上部署或后端契约保证。

## 构建与验证

需要 Node.js，执行：

```sh
npm ci --ignore-scripts
npm run build
npm test
```

构建结果位于 dist。手机只需 NeverRun Daily.js 或同内容 txt 中的一份。
CryptoJS 4.2.0 以 MIT 许可证内嵌，无运行时 CDN；许可证包含在脚本末尾。该库已停止维护，这里固定版本用于兼容原站的 AES-CBC 编码，并用独立 WebCrypto 解码测试校验。原站 PBKDF2 的公开固定密钥在构建时计算，手机不用执行 100000 次派生。IV 使用两个原生 UUID 的 SHA-256 前 16 字节，不依赖 CryptoJS 的随机数后备实现。

src/core.cjs 为协议及状态机，src/scriptable.js 为 iOS API 适配和菜单，src/import-bookmark.js 为可选的 Safari 本地记录导入器。生成脚本不需要 Node、WebView 或下载其他模块。

## 边界

账号信息在手机 Scriptable Keychain 中保存。网络仅发往用户指定站点的四个固定接口；拒绝 HTTP 重定向，未关闭 TLS 验证。服务端响应正文不写日志、不放进错误通知。记录文件不含登录密码或 Token。

创建前先写 pending 状态；请求超时、无法解析或被系统中止后不盲目再次创建。登录阶段失败可重试。Keychain 不提供此处可用的跨进程 compare-and-swap；去重是本机持久状态保护，不是服务器的幂等键。不要重复配置自动化。更换设备、网页手动创建及不同用户名别名不在同一去重范围内。

自动化时间由 iOS 配置，脚本本身不注册后台定时。锁屏可用性、真实账号和线上后端仍需用户在手机上验收；本地测试全部使用模拟接口，未创建或提交任何远端记录。完整成功要求 savesports success、sensor success、done 且无 error；HTTP 200 或仅 done 不能当成成功。Scriptable 缓冲整个响应，若长流不结束或 iOS 中止后台任务，将保留待核对状态。

仓库内没有账号数据、密码或 Token。dist 中的脚本与安装说明可以传到手机；不要分享手机内已经保存的钥匙串或记录文件。
