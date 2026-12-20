# Qwen Studio Beautify

> 为 [原神WIKI (BWIKI)](https://wiki.biligame.com/ys/首页) 注入 Liquid Glass 液态玻璃视觉：玻璃顶栏、折叠表格卡片、自定义壁纸、明暗主题，手机 Via 完美支持。

<p align="center">
<a href="https://hxtx-hi.github.io/Genshin-Wiki-Beautify/">
<img src="https://img.shields.io/badge/前往官网-一键安装-6366f1?style=for-the-badge&logo=googlechrome&logoColor=white" alt="前往官网一键安装" />
</a>
</p>

---

## 功能特性

- **液态玻璃视觉** — 顶栏、卡片、表格、弹窗全面玻璃化，backdrop-filter 毛玻璃质感
- **自定义壁纸** — 支持本地图片或在线视频作为页面壁纸，明暗模式可分别配置
- **主题色调** — 通过色相/饱和度/明度三轴色盘自由调节全局主题色
- **表格折叠卡片** — wikitable 与 H2 分区重整为「标题条 + 点击展开」的折叠卡，宽表默认收起
- **移动端适配** — 手机 UA 自动适配顶栏与布局，Via 浏览器完美支持
- **暗色模式** — 所有效果在暗色模式下均有独立适配

---

## 安装教程

本脚本通过 **Tampermonkey（油猴）** 运行。请根据你使用的浏览器选择对应的安装方式。

### Edge 浏览器

1. 打开 Edge，访问 [Edge 扩展商店 — Tampermonkey](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)，点击「获取」安装扩展
2. 安装完成后，确认浏览器右上角出现 Tampermonkey 图标且已启用
3. 点击 [立即安装脚本](https://raw.githubusercontent.com/hxtx-hi/Genshin-Wiki-Beautify/main/genshin-wiki-liquid-glass.user.js)
4. Tampermonkey 会自动弹出安装确认页面，点击「安装」
5. 打开 [wiki.biligame.com/ys](https://wiki.biligame.com/ys/)，页面右下角出现 `[+]` 悬浮球即为安装成功

### Chrome 浏览器

> Chrome 推荐从 Tampermonkey 官网下载安装，不依赖应用商店。

1. 访问 [Tampermonkey 官网](https://www.tampermonkey.net/)，点击页面中的「Download」
2. 在下载页面找到 Chrome 区域，下载 `.crx` 安装包
   - 备选：如果官网下载缓慢，可前往 [GitHub Releases](https://github.com/Tampermonkey/tampermonkey/releases) 下载最新版 `.crx` 文件
3. 在 Chrome 地址栏输入 `chrome://extensions/` 并回车，打开扩展管理页
4. 打开页面右上角的「开发者模式」开关
5. 将下载好的 `.crx` 文件直接拖拽到 Chrome 扩展管理页面中
6. 弹出确认对话框，点击「添加扩展程序」完成安装
7. 点击 [立即安装脚本](https://raw.githubusercontent.com/hxtx-hi/Genshin-Wiki-Beautify/main/genshin-wiki-liquid-glass.user.js)
8. Tampermonkey 会自动弹出安装确认页面，点击「安装」
9. 打开 [wiki.biligame.com/ys](https://wiki.biligame.com/ys/)，页面右下角出现 `[+]` 悬浮球即为安装成功

### 手机端 — Via 浏览器（安卓 / iOS）

Via 浏览器原生支持油猴脚本，无需额外安装扩展。

1. 在 Via 浏览器中点击 [立即安装脚本](https://raw.githubusercontent.com/hxtx-hi/Genshin-Wiki-Beautify/main/genshin-wiki-liquid-glass.user.js)
2. Via 会自动识别为油猴脚本，弹出安装提示
3. 点击「确定」，脚本即刻生效
4. 打开 [wiki.biligame.com/ys](https://wiki.biligame.com/ys/)，页面右下角出现 `[+]` 悬浮球即为安装成功

> 如果没有自动弹出提示，可手动导入：Via 菜单 → 设置 → 脚本 → 添加脚本 → 将脚本内容粘贴进去 → 保存

---

## 使用说明

安装成功后，打开 [wiki.biligame.com/ys](https://wiki.biligame.com/ys/)，页面右下角会出现一个**可拖动的悬浮球 `[+]`**。点击它即可打开设置面板。

| 功能 | 说明 |
|------|------|
| 壁纸 | 点击「选择图片」上传本地图片，或粘贴视频 URL 使用视频壁纸；明暗模式可分别配置 |
| 透明度 | 拖动滑块调节壁纸透明度（0% ~ 100%），推荐 30% ~ 60% |
| 玻璃效果 | 开关毛玻璃效果，开启后卡片、顶栏、表格显示半透明模糊背景 |
| 主题色 | 通过 HSV 色盘（H/S/V 三轴）实时调整全局主题色调 |
| 明暗模式 | 支持浅色/深色手动切换，两种模式均有独立适配 |
| 自动折叠表格 | 开关后 wikitable 与 H2 分区自动折叠成卡片，可随时还原 |

**悬浮球操作：** 点击打开/关闭设置面板；长按可拖动到屏幕任意位置，松手后自动固定。所有设置自动保存到本地，刷新页面后依然生效。

---

## 常见问题

<details>
<summary><strong>安装后没有看到悬浮球？</strong></summary>

请确认：① Tampermonkey 扩展已启用（浏览器右上角图标应为亮色）；② 脚本已在 Tampermonkey 管理面板中显示为「已启用」状态；③ 当前访问的网址是 `wiki.biligame.com/ys`。如果仍不显示，尝试硬刷新页面。
</details>

<details>
<summary><strong>Chrome 拖入 .crx 文件提示「无法安装」？</strong></summary>

这是 Chrome 的安全策略限制。解决方法：① 确保已开启「开发者模式」；② 尝试将 `.crx` 文件后缀改为 `.zip` 并解压，然后在扩展管理页点击「加载已解压的扩展程序」选择解压后的文件夹。
</details>

<details>
<summary><strong>毛玻璃效果卡顿或不显示？</strong></summary>

毛玻璃效果（backdrop-filter）依赖 GPU 加速。如果卡顿：① 关闭其他占用 GPU 的标签页；② 在浏览器设置中确认「硬件加速」已开启；③ 如果仍卡顿，可在面板中关闭玻璃效果，仅保留透明背景。
</details>

<details>
<summary><strong>表格折叠后想看原始表格怎么办？</strong></summary>

打开悬浮球面板，关闭「自动折叠表格」开关，页面会立即还原为原始表格结构；重新开启即可再次折叠。
</details>

<details>
<summary><strong>脚本更新后如何升级？</strong></summary>

Tampermonkey 默认会自动检查脚本更新。也可手动更新：打开 Tampermonkey 管理面板 → 找到本脚本 → 点击编辑旁的更新图标。或直接重新点击安装链接覆盖安装。
</details>

<details>
<summary><strong>如何卸载？</strong></summary>

打开 Tampermonkey 管理面板，找到「Genshin Wiki Beautify」，点击删除图标即可。
</details>

---

## 更新日志

### v2.4.2
- 移除对话选项💬图标，选中态改为实色主题渐变 + 白字，对比更明显

### v2.4.1
- 任务剧情对话分支选择框（plotBox / plotOptions）玻璃化

### v2.4.0
- 新增 H2 分区折叠卡（任务相关、任务剧情等长分区默认收起）
- H3/H4 小节标题玻璃化，去除米黄背景图
- 立绘样式选项卡玻璃化

### v2.3.0
- 面板新增「自动折叠表格」开关（关闭即整体还原）
- 导航盒（角色导航等）支持折叠并玻璃化
- 左侧竖线折叠框玻璃化；清理米黄残留（poke-bg / body 纹理 / H2 横幅）
- 保留词条阅读量 / 更新时间 / 最新编辑信息条

### v2.2.0
- wikitable 重整为折叠卡片：标题条 + 点击展开，宽表默认收起

### v2.1.0
- 新增自定义壁纸（静态图片 / 动态视频），明暗独立壁纸与透明度调节

### v2.0.0
- Liquid Glass 液态玻璃全面重构：自定义顶栏、展开式搜索栏、悬浮球控制面板

---

## 相关链接

- **官网：** https://hxtx-hi.github.io/Genshin-Wiki-Beautify/
- **GitHub：** https://github.com/hxtx-hi/Genshin-Wiki-Beautify
- **作者主页：** https://hxtx-hi.github.io/

## License

MIT
