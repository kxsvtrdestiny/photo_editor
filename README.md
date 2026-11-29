# Pixel Studio

Pixel Studio 是一个轻量级在线图片编辑器。图片在当前浏览器里读取、预览和处理，可以保留原始分辨率并导出 PNG。应用使用原生 HTML、CSS、JavaScript ES Modules 和 Canvas 2D，无需安装运行依赖或启动后端。

## 本地运行

在项目根目录执行以下命令，然后在浏览器访问 `http://127.0.0.1:8000`。

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

ES Modules 需要通过 HTTP 加载。部署时可将项目作为静态站点托管，建议使用支持 Canvas 2D 滤镜的新版 Chromium 浏览器。

## 编辑功能

- 选择或拖入 JPG、JPEG、PNG、WebP 图片。成功更换图片后，编辑状态恢复默认，旧图片的 Blob URL 会释放。无效文件会提示错误，并保留当前图片。
- 亮度与饱和度支持 0–200%，默认 100%。反相与灰度支持 0–100%，默认 0%。每个滤镜保留自己的数值，拖动滑块时实时预览。
- 左转或右转 90°，叠加水平与垂直翻转。点击「重置」会保留当前图片，恢复所有参数并选中亮度。
- 点击「保存图片」下载 `pixel-studio-edited.png`。处理期间显示进度状态并防止重复保存，导出失败时会显示错误。
- 桌面布局左侧为工具，右侧为预览。手机布局将预览放在工具上方。棋盘格用于观察透明区域。

## 目录结构

```text
photo_editor/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── main.js          # 上传、状态、交互与预览
│   ├── filters.js       # 滤镜定义与共享表达式
│   ├── transform.js     # 旋转、翻转与目标尺寸
│   └── export.js        # Canvas 绘制及下载
├── assets/
│   └── icons/           # 页面图标与 favicon
├── tests/
│   └── acceptance.py   # 浏览器验收脚本
└── docs/               # 验收结果与运行截图
```

## Canvas 导出

预览和导出共用滤镜表达式，按亮度、饱和度、反相、灰度的顺序处理。预览使用 CSS `rotate(...) scale(...)`，按旋转后的边界等比缩放并居中。导出以原图像素尺寸创建 Canvas，旋转 90° 或 270° 时交换宽高。绘制时将坐标原点移到画布中心，依次调用 `rotate()` 与 `scale()`，再把原图中心绘制在原点。预览与导出的变换均在原图坐标系内应用翻转，再旋转。

Canvas 透明底保留原图的透明区域。导出通过 `toBlob(callback, "image/png")` 生成 PNG，再用临时 Blob URL 下载。浏览器缺少 Canvas 滤镜支持时，带滤镜的导出会提示错误。尺寸超出浏览器 Canvas 限制时也可能无法生成 PNG。功能验收覆盖静态图片。

## 验收与截图

[功能验收结果](docs/acceptance.md) · [桌面上传界面](docs/desktop-empty.png) · [桌面编辑](docs/desktop-editing.png) · [移动端编辑](docs/mobile-editing.png)

测试依赖只用于浏览器验收。启动上面的静态服务后，在另一终端运行以下命令。可用 `CHROMIUM_PATH` 指定 Chromium 路径，默认是 `/usr/bin/chromium`。

```bash
python3 -m pip install playwright pillow
python3 tests/acceptance.py
```
