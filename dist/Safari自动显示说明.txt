# 让记录自动出现在原网站列表

新版 v1.1 的流程是：定时创建 → 收到成功通知 → 点通知打开原网站 → Safari 扩展自动把记录加入列表。
以后无需复制 payload。Submit 仍由你在网站手动点击。

重要边界：这是「通过通知链接打开网站时自动导入」，不是服务器同步。你从普通旧书签打开网站时，Safari 收不到 Scriptable 的新记录。iPhone 的后台脚本不能直接修改 Safari 的 localStorage。

## 一次性升级

1. 用新版 NeverRun Daily.js 或 txt 的全文覆盖 Scriptable 内原来的 NeverRun Daily，保持名称不变。原来的快捷指令、run.txt 和每天的定时设置都不用重建。
2. 原账号信息和历史记录仍保存在钥匙串，不需要重新配置；旧版记录第一次生成导入链接时可能再刷新一次登录，但不会再创建 sportId。
3. 从 App Store 安装 Userscripts（开发者 Justin Wasack）：https://apps.apple.com/app/id1463298887 。这是用于运行配套脚本的 Safari 扩展。
4. 打开 Userscripts，查看或设置脚本目录。把包内的 NeverRun List Sync.user.js 放到这个目录中，保留 .user.js 扩展名。这个文件无需放进 Scriptable。
5. 在 iPhone 设置中找到 Safari → 扩展 → Userscripts，启用扩展。在原网站上授权 Userscripts 访问 doomshriek.5dbwat4.top 即可，无需给其他网站权限。
6. 在 Safari 打开原网站，从网页菜单进入 Userscripts 扩展面板一次，让它读取新增的脚本。确认 NeverRun List Sync 已启用，再刷新网页。

Userscripts 的设置入口可能随 iOS 版本变化；也可从 Safari 网页菜单的「管理扩展」进入。以后无需每天打开扩展面板；只有安装或更换这个扩展脚本文件后需要再打开面板读取更改。

如果脚本目录在 iCloud Drive，请让该目录保持已下载，避免文件未下载导致扩展暂时不可用。

## 先用已生成的记录验证，不新增一条

1. 在 Scriptable 运行 NeverRun Daily。
2. 选择「查看今天／打开网站」。如果是过去日期，选「按日期查看记录」。
3. 选择「打开网站（自动导入）」。
4. 在 Safari 中登录与 Scriptable 相同的账号。首次未登录或账号不一致时，扩展会提示并停止导入；完成正确账号配置后，再从脚本打开这条记录。
5. 导入成功后页面会刷新一次。在 Submit 页的编号列表，或 Manage 页的数量中检查记录；无需点 Submit 来验证。

同一个链接重复打开不会重复添加编号，也不会把网页已有记录的 used 状态改回未使用。

如果打开到其他浏览器，扩展不会生效；需在 Safari 中打开该链接。通知由 iOS/Scriptable 交给浏览器处理，请确认手机的默认浏览器为 Safari。

## 以后每天怎么用

每天定时仍执行 run.txt。成功通知增加了网站链接：点通知，原网站加载时扩展自动导入当天那条记录。
旧版本已经送达的通知没有链接；升级后请用脚本菜单打开历史记录，或等待新版的下一次成功通知。
当天已创建的记录再运行 run 会跳过创建，但可以发送新版带链接的通知。

check.txt 仍只检查登录，不产生记录或导入链接。status.txt 仍只读取本机状态，不刷新登录。

导入链接只携带账号标识、sportId 和时间，不携带密码或 Token。数据放在 URL 的 # 片段中，HTTP 请求不会发送该片段，但目标网页和具有该站点访问权的扩展可以读取它。不要公开分享自己的记录链接。

## 无变化时检查

- 从普通旧网址打开：请点成功通知，或从脚本菜单的「打开网站」进入。
- 地址中有 neverrun_import，但列表没变化：确认 Userscripts 已启用、已获该站点权限、已读取脚本文件，然后刷新。
- 显示账号不一致：切换到创建记录的同一账号后，再打开导入链接。
- 页面显示首次账号配置：先配置，再打开原来的通知或脚本中的链接。
- 已有编号：不会重复加入，也不会覆盖网页上的已使用标记。
- 原网站修改数据格式：扩展会停止导入并显示错误提示，不覆盖已有列表。

## 验证范围

本地测试已覆盖链接生成、旧记录兼容、账号校验、保留已使用状态、去重、坏数据保护、已打开页面收到新链接，以及全部原有创建流程。
尚未在你的 iPhone 上验证 Userscripts 安装、权限、通知跳转和原网站显示。升级完需按上面的已有记录流程实际验证。

依据：
- Userscripts 的目录、安装和执行规则：https://github.com/quoid/userscripts#usage
- Scriptable 通知 openURL：https://docs.scriptable.app/notification/#openurl
- Apple 的网页 JavaScript 操作需要当前 Safari 网页：https://support.apple.com/guide/shortcuts/apd218e2187d/ios
