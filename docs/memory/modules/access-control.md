# 控制台访问控制与演示账号

## 入口、身份和权限来源

- `src/data.js` 暴露 `BaigeData` 导航、工具、知识库目录，并由 `BaigePermissions` 集中判断 `canOpen(route, child)`。平台默认账号使用原型基础权限和 [功能与数据权限申请](function-access.md) 的批准结果。默认基础规则限制百舸问答的智能问数和前沿工具的智研通，批准项按当前平台账号邮件开通具体 route／child。父模块可进入表示至少一个子入口可开，不代表整组授权。
- 控制台个人中心「切换演示账号」可选择 [用户管理](user-administration.md) 的正常账号。切换账号或外网登录均通过 `index.html?iam-account=<用户ID>` 进入，账号存在当前标签页 `sessionStorage` 的 `baige.iam.client-account`，刷新或在同一标签页重新进入可恢复。回默认演示账号或退出外网账号时清除。`?iam-user=<用户ID>` 是优先级更高的权限预览，顶栏可退出预览。账号停用或删除时不可访问。
- 后台「演示身份」确定 `BaigeIamStore.actor()`，客户端账号决定实际路由身份，权限申请「当前人员」只改变普通演示账号的申请视角。外网账号属于正常且带 `registrationId` 的 IAM 账号，须处于非预览的客户端上下文。该账号保留权限申请和快捷入口设置，个人中心不提供演示账号切换，菜单隐藏后台系统。非外网 IAM 客户端账号及权限预览只按角色判断，不接收普通演示按邮箱批准的功能。界面入口见[控制台与后台外壳](console-shell.md)。

## 生效授权与菜单键

- `BaigeIamStore.effectiveMenus(userId)` 读取同浏览器正式 `user.roleIds`，汇总所有正常角色的菜单，去重并过滤预设后台权限。须送审的角色变更与用户角色变更在批准后进入对应字段，零成员角色纯菜单和无角色账号启停可直改。正常账号默认可打开首页。账号停用、删除或角色停用立即减少可访问范围，停用账号连默认首页也关闭。
- 外网账号的其他客户端入口按生效角色与本人获批功能取并集。`canOpen()` 读取 `iam:<用户ID>` 下的精确 `route:child` 功能授权，同组获批的子项不会开放其他子项。配置为模块级申请的 `subnav:false` 路由仍按其模块范围工作。后台权限独立隔离。默认角色开户规则见[外网注册审核与组织归属](registration-administration.md)。
- 菜单键从导航生成，无子菜单用 route，有子菜单用 `<route>:<child>`。`subnav:false` 路由在菜单配置中按模块授权。兼容历史组级键，`tools` 对应智能工具组，旧 `qa` 只覆盖「对话」而不授予「智能问数」。后管系统入口及 `review`、`system` 等后台特权与可配置客户端菜单隔离。`src/iam-menu-catalog.js` 的 `groups` 复用首页功能分类，`expand` 兼容旧权限键，`tree` 和 `grantedGroups` 供编辑器、审批对比与实时菜单列表复用。

## 路由与同步

- `src/app.js` 外壳在处理首次哈希、后退／前进、侧栏、页面消息和深链前校验路由及权限。已打开页面保存在 iframe，切换页面复用其输入和标签。若首次目标无权且首页可用，落回首页并提示；历史路由无权时保留之前页并恢复地址。默认演示账号保留部分未开通子项，外网账号侧栏保留完整客户端入口并标「待申请」或「审核中」，非外网 IAM 及预览只列有权组和子项。外网账号打开无权目标可进入对应申请；发现入口不授予访问。
- `baige:activate` 和 `src/page-bridge.js` 在 iframe 与父外壳传递激活状态。IAM 模式附带账号查询参数，并将当前授予的工具名列表传到智能工具目录、菜单集合传到首页；主页推荐、功能入口搜索和快捷问答由共享权限检查约束。智能工具目录和已打开的工具签在接收权限变化时恢复至可用入口。
- 角色审批或直改触发 `BaigeIamStore` 订阅与存储事件，外网功能审核通过还由 `BaigePermissionStore` 和存储事件更新入口状态。外壳重算许可，移除已撤权的活动和隐藏 iframe，活动页不可用时回到首页，全账号不可用时展示停用或删除提示。智能工具部分撤权会同步目录或清除有失效工具的隐藏页面。`pageshow` 恢复时也刷新权限。

## 代码锚点与边界

- 权限检查源 `src/data.js`、`src/iam-store.js`、`src/iam-menu-catalog.js`。外壳与账号 `index.html`、`src/app.js`、`src/account.js`、`src/page-bridge.js`。入口消费方 `src/home-access.js`、`src/pages/home-dashboard.js`、`src/pages/smart-tools.js`、`src/ai-ball.js`。
- `tests/sidebar-permissions.test.cjs` 覆盖深链拒绝、回退、角色审批授予、切换账号、撤权清理与工具名单同步。`tests/iam-role-menu-picker.test.cjs` 核对旧组键与新叶子键，`tests/feature-tools.test.cjs` 核对目录和已打开工具。角色和路由为浏览器本地演示，没有服务器会话及服务端授权判定。
