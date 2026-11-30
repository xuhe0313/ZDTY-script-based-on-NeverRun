# iPhone 安装与设置

这是给 NeverRun 网页配套的 Scriptable 脚本。定时由 iPhone「快捷指令」负责。
run 命令执行：刷新 Token → 验证 Token → Get sportId → 保存编号和时间。
v1.2 已新增 submit 命令：提交当天已满 40 分钟的记录。按约定使用两条自动化，20:00 执行 run.txt，20:45 执行 submit.txt。新设置步骤见「自动提交设置.txt」（源码目录中为 AUTO-SUBMIT.md）。申请编号本身不代表已完成或已计入一次跑步。

v1.1 已增加 Safari 扩展导入：点成功通知打开原网站时，自动加入列表，无需粘贴 payload。需要一次性设置随包的 NeverRun List Sync.user.js；升级和安装步骤见 Safari自动显示说明.txt（源码目录中为 SAFARI-SYNC.md）。直接从普通旧书签打开不会自动接收新记录。

## 1. 在 iPhone 安装 Scriptable

从 App Store 安装开发者 Simon B. Støvring 的 Scriptable：
https://apps.apple.com/app/id1405459188

把安装包传到 iPhone，并在「文件」App 中解压。脚本完全打包在本地，运行时不会下载代码。

## 2. 导入一个脚本

推荐：打开 Scriptable 一次后，将 NeverRun Daily.js 保存到「文件 → iCloud Drive → Scriptable」文件夹；返回 Scriptable 查看是否出现 NeverRun Daily。

如果没有 iCloud Drive 或文件没有出现，用复制方式：

1. 打开同包的 NeverRun Daily.txt，复制全文。
2. 打开 Scriptable，点 + 新建脚本，粘贴全文。
3. 将脚本命名为 NeverRun Daily，保存。

只需导入一个文件。js 与 txt 内容相同，不要分别创建两个脚本。

## 3. 首次配置账号

1. 在 Scriptable 内点 NeverRun Daily 运行。
2. 选择「配置或更换账号」。
3. 在手机上输入你原来在网页使用的 ZJUAM 用户名和密码。
4. 点「验证并保存」，等待提示登录验证成功。

账号密码保存在 Scriptable Keychain（钥匙串），不写入脚本、结果文件或快捷指令参数。与原网页的 Refetch token 相同，脚本会将登录信息按网站要求编码后发给 doomshriek.5dbwat4.top；这种编码并不是对网站隐藏密码。

配置动作只刷新并验证登录，不创建记录。之后可选择「测试登录（不创建）」复查。
此脚本不会读取 Safari 已保存的登录信息，因此首次配置不能省略。

## 4. 创建一个快捷指令

1. 打开「快捷指令 → 快捷指令」，点 +。
2. 命名为「NeverRun 每日创建」。
3. 添加操作，搜索 Scriptable，选择它的 Run Script（运行脚本）。
4. Script 选择 NeverRun Daily。
5. 点 Run NeverRun Daily with Parameter 中的 Parameter。如果弹出文件选择器，选择包里的 check.txt（先将它保存到 iPhone「文件」App 的固定位置并确保已下载）。这是测试参数文件，内容只有 check。不要选脚本文件 NeverRun Daily.js 或 NeverRun Daily.txt。
6. 将 Run In App（在 App 中运行）关闭；如有 Show When Run（运行时显示）也关闭。
7. 手动运行一次，按系统提示允许相关网络或通知访问。应提示「刷新和验证登录成功。此次没有创建记录」。

这里应使用 Scriptable 的 Run Script 动作，不是「打开 URL」，也不是 Safari 的「在网页上运行 JavaScript」。
不要在这个快捷指令中添加「打开 App」、弹出输入框或等待你点击的操作。

脚本参数：

Scriptable 支持文本、列表、字典和文件参数。选择文本文件时，Run Script 会尝试读取文件内容；因此这里可以直接选择对应 txt 文件，无需寻找键盘输入框。文件应固定保存在本机可访问的位置，不要改成每次运行时询问选择文件。

| 参数 | 行为 |
| --- | --- |
| check（选择 check.txt） | 刷新并验证登录，不创建；适合首次与锁屏测试 |
| run（选择 run.txt） | 刷新登录并创建当天记录；今天本脚本已成功则跳过 |
| submit（选择 submit.txt） | 刷新登录，提交当天已满 40 分钟且尚未由本脚本提交的记录 |
| status（选择 status.txt） | 返回今天的本机状态与已保存 payload，不发送网络请求 |

## 5. 先做一次锁屏测试，再设每天 20:00

1. 保持参数选择 check.txt。
2. 在「快捷指令 → 自动化」创建「特定时间」自动化，时间设为几分钟后。
3. 选择每天，选择「立即运行」（旧版本为关闭「运行前询问」）。
4. 让自动化执行刚创建的「NeverRun 每日创建」快捷指令。
5. 锁屏等待，确认有登录测试成功的通知，或解锁后查看快捷指令的执行情况。

成功后，将快捷指令的 Parameter 所选文件从 check.txt 换成 run.txt，将同一个自动化的时间改成 20:00。不要保留另一条重复的测试自动化。

如要立即验证真实创建，可在 Scriptable 菜单选择「立即创建今天的记录」。这会实际请求一个 sportId；当天 20:00 再运行时将跳过，不会再创建一条。

快捷指令的「特定时间」通常按手机所在时区执行。你在中国时设置 20:00 即为北京时间 20:00；若旅行改变手机时区，请相应调整自动化时间。脚本内部的按天去重始终使用北京时间。

## 6. 取出创建结果

打开 Scriptable → NeverRun Daily →「查看今天／打开网站」。可选择自动导入或复制 payload。历史记录可通过「按日期查看记录」读取，日期格式为 YYYY-MM-DD。

复制后，在原网页的 Submit 页面选择 Input your payload，粘贴即可。是否以及何时点击 Submit 由你在网页操作。
创建结果不会自动同步到 Safari 的本地列表。编号与时间首先保存到钥匙串，另外尽力写一份 Scriptable 本机文件副本；通知失败不影响已保存的结果。

### 可选：把记录加入原网页列表

公开版前端在没有任何本地记录时，可能不显示 Input your payload。包中的 Safari-import-bookmark.txt 可作为一个手动导入书签使用：

1. 在 Safari 随便收藏一个网页，编辑该书签，名称改为「导入 NeverRun 记录」。
2. 将书签的网址完整替换为 Safari-import-bookmark.txt 的一整行内容（以 javascript: 开头）。
3. 打开原 NeverRun 网页并完成账号配置。
4. 在 Scriptable 复制目标记录的 payload，回 Safari 点该书签，粘贴 payload。
5. 核对当前网页账号确实是创建记录的账号后，确认导入。页面刷新后可在列表中找到该编号。

书签只修改这个网页的本地列表，不联网创建记录，不提交上传，也不读取密码或 Token。

## 7. 遇到问题

- SETUP_REQUIRED：先到 Scriptable 配置账号。快捷指令不能自动取得 Safari 的账号配置。
- HTTP / AUTH_RESPONSE：先用「测试登录」检查账号和作者的网站服务。服务器若修改接口，需要更新脚本。
- NETWORK：网络未完成。若发生在登录阶段，可以稍后重试；若已经发出创建请求，会进入下面的 UNCERTAIN 状态。
- UNCERTAIN / pending / unknown：请求可能已经创建成功，但手机未收到完整结果。脚本不会自动重试创建。原网页列表是本地数据，列表里没有记录不能证明服务端没有创建。只有已核实未创建，才在脚本菜单选择「解除今天的待核对状态」。没有条件核实时保留限制，次日会按新日期执行。
- SAVE_FAILED：服务端已返回，但本机保存失败。不要直接反复创建，先检查本机状态和存储。
- BUSY：已有一次任务正在刷新登录，稍后查看。系统若在刷新阶段终止了脚本，两分钟后允许重试；在创建阶段终止则保留待核对状态。
- 没收到通知：先看「查看今天」是否已成功，再检查 Scriptable 通知权限与专注模式。通知是否显示与创建是否成功是两回事。
- 锁屏时要求解锁、取不到凭证或运行被系统终止：目前无法宣称该设备上可无人值守。先在解锁状态确认运行，再检查 Scriptable、快捷指令设置和 iOS 版本；不要仅凭模拟测试就认为已完成部署。

去重仅覆盖这个手机、这个脚本保存的同一用户名与北京时间日期，不能发现你在原网页或其他设备另外创建的记录。只启用一条自动化。iOS 钥匙串没有本脚本可用的跨进程原子锁，因此不能承诺任意并发下恰好执行一次。

关机、断网、系统停止自动化时无法保证执行；重启后请先解锁一次再测试。脚本不补建过去日期。只有配置或手动运行 submit 命令才会提交上传。

## 已验证与未验证

已完成：前端接口阅读、网站密码编码与 WebCrypto 兼容性校验、模拟接口流程、同日去重、超时保守处理、结果保存失败处理、完整打包脚本在无 Node/浏览器依赖环境中的执行测试。

未完成：你的真实账号登录、作者当前后端的响应、你这台 iPhone 16 的锁屏执行。没有向服务器发送真实账号信息或创建测试记录。你在手机完成首次登录和锁屏测试后，才能确认部署成功。

依据：
- 项目前端：https://github.com/5dbwat4/NeverRun-fe
- Scriptable 参数：https://docs.scriptable.app/args/
- Scriptable 请求：https://docs.scriptable.app/request/
- Scriptable 钥匙串：https://docs.scriptable.app/keychain/
- Apple 自动化：https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios
