# 中文地址拆分清洗器

`yuan-address-parser` 是 Yuan Tools 的中国大陆中文地址拆分小工具，面向需要把表格中的地址清洗成省、市、区县、详细地址和邮编字段的办公用户。

## 功能范围

- 粘贴多行中文地址，一行一个地址。
- 本地拆分省、市、区县、详细地址。
- 支持完整省市区、省略省份、直辖市、自治区/自治州、县级市等常见地址。
- 对重名区县输出低可信度提示，提醒补充省市后复核。
- 按行政区显示常用邮编参考值。
- 一键复制 CSV 或下载 CSV，方便粘回 Excel、WPS 或后台系统。

## 数据与限制

- 行政区划数据来自 `province-city-china`，用于中国大陆省市区县识别。
- 邮编数据来自 `@cndiv/source-postal`，为县级粒度的常用参考数据。
- 邮编不是街道、门牌或投递站点级别的官方承诺，提交材料、寄送包裹或录入业务系统前应按目标系统复核。
- v0.1.0 不导入 Excel/xlsx，不接地图 API，不做经纬度解析。
- 工具不解析姓名、手机号、身份证等个人信息字段。

## 技术栈

- Svelte + TypeScript + Vite
- Vitest
- Tauri v2 + Rust

## 目录结构

```text
src/          Web UI 和浏览器安全逻辑
src-tauri/    Windows 桌面壳
tests/        单元测试
release/html  Web 静态发布包
release/win   Windows 发布包
```

## 常用命令

```powershell
npm install
npm run test
npm run build
npm run release:web
npm run release:win
```

标准流水线验证：

```powershell
$env:PYTHONUTF8='1'; python D:\dev\yuan-tools\scripts\yuan_pipeline.py validate-tool --project yuan-address-parser --slug address-parser --name 中文地址拆分清洗器
```

## 发布说明

`README.md` 只保留在项目根目录，不复制到发布目录。`工具使用说明.md` 会复制到 Web 和 Windows 发布目录。Web 版构建使用相对资源路径，可嵌入到 `/app-static/address-parser/` 这样的站点子路径。

## 隐私说明

地址拆分、行政区匹配、邮编参考和 CSV 导出均在浏览器或桌面应用本地完成，不上传到服务器。
