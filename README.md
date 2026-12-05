# Portfolio · Pages + R2 单视频测试

这是独立的公开测试页，完整作品集继续保留在本地。

- 页面：GitHub Pages，main 分支根目录发布，无需构建命令。
- 视频：Cloudflare R2，先测试 `edit-american-english.mp4`（60,170,004 字节）。
- 在 `config.js` 中填写 R2 对象的公开 HTTPS 地址后，播放器才会启用。当前未填写视频地址，不代表 R2 已连接。
- 只有点击播放后才请求视频；支持原生进度条及 25% / 50% / 75% 跳转按钮。
- 范围请求检查需要在 R2 配置 CORS，允许 `https://lwhhero.github.io` 的 GET / HEAD，暴露 Content-Range、Content-Length、Accept-Ranges、Content-Type 和 ETag。
- 先通过手机 Wi-Fi 和流量实测，再决定是否迁移全部作品。桌面浏览器模拟不能代替手机实际网络速度验证。

测试 URL：`https://lwhhero.github.io/portfolio-playback-test/`

更新方法：修改文件后提交到 main，GitHub Pages 会自动重新发布。视频存放在 R2，不提交到本仓库。

`r2.dev` 为开发测试入口，存在速度限制；正式上线应另行评估自定义域名。
