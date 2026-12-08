# 图页 · PDF Image Studio

在浏览器里将 PDF 的每一页渲染为高清 JPG、PNG 或 BMP。支持本地文件、页面预览、翻页、页码范围、密码输入以及多页 ZIP 下载。处理用户 PDF 时，文件与密码仅在浏览器中使用。运行时所有脚本、字体、字符映射与解码器均由本站提供。

## 直接运行下载包

解压整个项目。如果包中已有 `dist/`，安装 Python 3 后，在 Windows 双击 `Start-Windows.cmd`，或在项目目录运行 `python start.py`（macOS/Linux 可用 `python3 start.py`）。浏览器会自动打开本机地址。关掉命令行窗口即可停止。预构建包支持断网运行。

## 从源代码构建

需要 Node.js 22.13 或更高版本。

```sh
npm ci --omit=optional --ignore-scripts
npm test
npm run build
python start.py
```

也可用任意静态 HTTP 服务器提供 `dist/`，须支持 JS 模块与 WASM 的 MIME 类型。浏览器请使用近期版本的 Edge、Chrome 或 Firefox。

## 使用

1. 选择或拖入 PDF，也可先打开内置的两页矢量示例。
2. 选择格式和 DPI。JPG 支持 60%–100% 质量。PNG 适合工程线稿，BMP 是 24 位无压缩位图。
3. 选择全部、当前页或输入页码范围，如 `1-3, 5, 8`。重复页码会合并，按文档顺序输出。
4. 单页下载图片，多页下载 ZIP。图片名保留原始页码。

分辨率有 150、300、600 DPI 三档。各格式写入相应的像素密度信息。A4 在 300 DPI 时约为 2480 × 3508 像素，实际按页面边界取整。矢量文字和线条可按更高像素密度渲染。扫描页的真实细节取决于原始扫描质量。为控制浏览器内存，每页上限 6400 万像素，任一边不超过 16384 像素，单次 ZIP 的图片总量上限 256 MiB；遇到超限可降低 DPI 或分段导出。

## GitHub Pages

将项目推至公开仓库的 main 分支，在 Settings → Pages → Build and deployment → Source 选择 GitHub Actions，再从 Actions 手动运行 **Test and publish Pages**。工作流安装锁定依赖、运行测试、构建并发布 dist。后续推送 main 自动部署。

## 许可

项目原创代码、界面与示例采用 MIT 许可证。PDF.js、JSZip 及其随附资源适用各自许可证。构建产物在 vendor 目录保留第三方声明。PDF.js 源码见 https://github.com/mozilla/pdf.js ，JSZip 源码见 https://github.com/Stuk/jszip 。
