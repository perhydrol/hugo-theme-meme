# Gitalk 移除与凭据处置指南

MemE 已停止内置 Gitalk 初始化代码、脚本、样式和 `#gitalk-container` 空容器。原因是原模板会把 `gitalkClientSecret` 直接写入浏览器可读的静态页面，静态站点无法保护该值。移除模板只能停止继续输出，**不能让已经公开过的密钥失效**。

## 1. 当前行为与影响

- 在配置中保留 `enableGitalk = true` 时，生产与开发构建会跳过 Gitalk，并输出一次不包含任何配置值的迁移警告。
- 评论容器、Gitalk 资源请求和初始化代码均不再生成；Giscus、Utterances、Disqus、Valine、Remark42、页面正文和其他功能继续工作。
- `data/dependencies.toml` 不再包含 `gitalk` 包。自定义模板如果直接调用 `utils/lib.html` 的 `gitalk` 或 `gitalk_css` 资源类型，构建会以“unknown resource type”失败，需要迁移到保留的评论服务或显式自托管资源。
- 旧配置中的 `gitalkClientID`、`gitalkClientSecret`、`gitalkRepo`、`gitalkOwner`、`gitalkAdmin`、`gitalkProxy` 等字段不再被读取，建议从配置中删除。三语示例已移除 Gitalk 配置段与密钥填写项。

## 2. 处置曾公开的真实密钥

1. **撤销或轮换凭据**：登录 GitHub OAuth App 设置，立即重置客户端密钥；不再使用 Gitalk 的站点直接删除该 OAuth App。检查 GitHub 账号的授权记录与 OAuth App 访问日志，撤销不再信任的授权。
2. **清理历史产物**：删除或覆盖所有包含旧密钥的构建产物、CDN/对象存储缓存、反向代理缓存、Service Worker 运行时缓存、CI 产物和日志副本。仅重新运行一次构建而不清缓存不够。
3. **重新部署干净产物**：用当前主题重新构建并部署；确认站点 HTML、JS、JSON 索引、源映射和构建日志中不再出现旧密钥。至少对一个生产样站使用唯一假密钥进行测试构建，并扫描 HTML、JS、索引、源映射与日志确认无匹配。
4. **浏览器验证无 Gitalk 请求**：打开文章页、滚动评论区并切换暗色主题，确认没有 Gitalk 脚本/样式请求、没有 `#gitalk-container`，且其他评论服务、导航和页面阅读正常。
5. **保留并核对旧 Issues**：不要删除 Gitalk 在原仓库创建的 Issues。新评论系统需要重新核对文章标识与目标讨论区的映射，不能假设旧 Issue 会自动出现在新系统；无法迁移时按 [Valine 迁移指南](valine-migration.md) 的只读存档思路保留访问控制。

## 3. 后续迁移建议

- 使用 Giscus 或 Utterances 时，先确认文章路径、稳定标识和旧 Issue 的映射规则，再配置对应仓库与分类/标签。
- 使用自托管 Remark42 时，先验证导入数据与备份恢复，再移除旧 Gitalk 配置。
- 本章节所述步骤必须在任何回退操作前完成；回退主题版本不得重新输出密钥、复用已撤销凭据或覆盖评论备份。
