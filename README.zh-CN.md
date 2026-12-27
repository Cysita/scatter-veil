# Scatter Veil · 检查散点图里被遮住的记录

**一半记录是橙色的，你能找到它们吗？** 有时把绘制顺序完全颠倒，两张图依然会漏掉同一组数据。Scatter Veil 可以找出这些记录，并估算指定组在不同绘制顺序下最少和最多能露出多少面积。

**[打开橙色示例](https://cysita.github.io/scatter-veil/#demo=hidden-orange)** · **[下载离线包](https://github.com/Cysita/scatter-veil/releases/download/v1.2.0/scatter-veil-v1.2.0-offline.zip)** · [示例 CSV](examples/hidden-orange.csv) · [English](README.md) · [v1.2.0](https://github.com/Cysita/scatter-veil/releases/tag/v1.2.0)

[![同样的 720 行合成数据，橙色在底层时完全不可见，移到顶层后显出上升趋势。](docs/preview.png)](https://cysita.github.io/scatter-veil/#demo=hidden-orange)

## 先找出被挡住的那一行

1. 打开示例，两张图都只看得见蓝点。点 **Find hidden rows**，检查器会定位到第 2 行。它是橙色的，坐标为 (1, 20)。
2. 展开同一位置的五条记录。第 1 和第 5 行是蓝色的，第 2、3、4 行是橙色的。顺着画，最上面是第 5 行。倒着画，最上面是第 1 行。
3. 关闭检查器，点 **Reveal orange**。把橙色组最后画，一条上升趋势就显现出来了。点 **Restore orders** 回到原顺序与反转顺序。

橙色始终占 **360 / 720 行**。用默认 12 像素直径和 4 × 4 网格估算，橙色占标记面积的比例从 **0%** 增至 **51.4%**。即使放在最上层，仍有 240 条橙色记录被其他橙点盖住。面积占比、行数占比和能看见的行数是三个不同的量。

想把这些记录带回原表？在检查器的 **Same position** 页点 **Position CSV**，可一次下载同坐标的五条记录，包括三条内容完全相同的橙色观测。也可以[导出全部记录，在 pandas 里重画](#从遮挡诊断到重新绘图)。

**用 Observable Plot 画图时**，可以试试[一个点，四条观测](https://cysita.github.io/scatter-veil/examples/observable-plot/#row=11&order=file&lang=zh)。在第 15 分钟、22 °C 处，反转顺序会改变顶层记录，两条完全相同的观测始终被挡住。展开示例代码，看看如何把坐标完全相同的点分成一组，让 `Plot.pointer` 在一个提示框里列出组内所有记录。[源码和 CSV](examples/observable-plot/) · [单文件离线版](https://github.com/Cysita/scatter-veil/releases/download/v1.2.0/scatter-veil-v1.2.0-observable-plot.html)

## 用自己的 CSV 检查

直接[在线使用](https://cysita.github.io/scatter-veil/)，或完整解压离线包后双击 `index.html`，保留同目录的配套文件。无需安装、账号或本地服务器。页面顶部的 **中文** 按钮可以随时打开操作指南。

| 想确认的问题 | 怎么操作 |
| --- | --- |
| 原图的绘制顺序有影响吗？ | 点 **Open CSV** 或拖入文件，选择 X、Y 和类别列，核对排除行后点 **Draw charts**。**Compare orders** 对比文件顺序和反转顺序。如果原绘图库按类别分层绘制，先按实际绘制顺序整理 CSV。 |
| 哪一组受遮挡最严重？ | 在 **Visibility by group** 比较各组的行数、可见面积与 **Min · Max**。点某组的最小值和最大值，或选中它后点 **Compare limits**，分别看它在底层和顶层时的图。 |
| 具体是哪条记录？ | 点图上的点，或聚焦图表后用方向键和回车键。**Same position** 列出同坐标记录，**Nearby** 列出与该圆相交的邻点。展开记录可查看所有原始字段。 |
| 怎么逐个找被遮住的点？ | 点表格里 **Hidden** 或 **Partial** 下的数字，分别找完全或部分被盖住的行。**Next match** 跳到下一条，**Show point** 回到图上圈出这个位置。 |
| 缩小点径能解决吗？ | 拖动 **Diameter**。如果坐标完全相同，缩小点径也分不开。可用 **Split groups** 在相同坐标轴上分组查看，组内重复还需标注计数。 |

## 从遮挡诊断到重新绘图

打开[橙色示例](https://cysita.github.io/scatter-veil/#demo=hidden-orange)，依次点 **Reveal orange → Export → CSV**。保留 **All records**，点 **Add X, Y & group**，再点 **Download CSV**。[查看导出界面](docs/row-export.png)

在 Notebook 里，先查第 2 行同坐标的全部记录，再筛出只有把橙色放到顶层才露出的 120 行。

```python
import pandas as pd

r = pd.read_csv("scatter-veil-rows-with-source.csv", na_filter=False)
stack = r[r.position_id == r.loc[r.row == 2, "position_id"].item()]
print(stack[["row", "file_top_row", "reverse_top_row", "last_top_row"]])
revealed = r.query('file_status == "hidden" and reverse_status == "hidden" and last_status != "hidden"')
print(len(revealed))  # 120
```

顶层从第 5 行换到第 1 行，再换到第 4 行。第 2、3 行依然看不到。把导出的 CSV 放到离线包的 `index.html` 旁边，在该目录用装有 pandas 和 Matplotlib 的 Python 运行[示例脚本](examples/redraw.py)。

```sh
python examples/redraw.py scatter-veil-rows-with-source.csv
```

脚本会先和原始示例逐行核对，再打印这五条记录，并在 CSV 旁生成 PNG。下排分组绘图，同组同坐标的观测用圆面积表示次数。橙色组的 360 条记录落在 120 个位置上。

[![上排对比绘图顺序，下排分组并用圆面积表示同坐标记录数。](docs/redraw.png)](examples/redraw.py)

## 五个可以直接复做的例子

| 示例 | 可以自己核对的结论 |
| --- | --- |
| [中间层被遮住](https://cysita.github.io/scatter-veil/#demo=hidden-middle) | A、B、A 共用一个位置。两张图都只显示 A，**Overlap map** 却显示全部面积都有多组覆盖。B 只能占 0% 或 100%，任何顺序都得不到 50%。 |
| [坐标不同也会重叠](https://cysita.github.io/scatter-veil/#demo=near-misses) | 两个圆心相距 6 个绘图像素，直径 12 像素时约 10.7% 的标记面积会换色。缩到 2 像素就降为零。 |
| [四行手算](https://cysita.github.io/scatter-veil/#demo=four-rows) | [四行 CSV](examples/four-rows.csv) 中 A、B 各两行，只有三个不同位置。A 按文件顺序占一个圆，反转后占两个圆。 |
| [互不重叠](https://cysita.github.io/scatter-veil/#demo=no-overlap) | 两组各占一半面积，任意调整顺序都不变。 |
| [两队共用路线](https://cysita.github.io/scatter-veil/#demo=shared-trail) | [两队各 480 行](examples/shared-trail.csv)，只反转顺序，North 的可见面积占比就从 16.2% 变为 82.6%。默认网格估计有 66.4% 的标记面积换组。 |

[![两队路线在文件顺序和反转顺序下的实际界面](docs/compare.png)](https://cysita.github.io/scatter-veil/#demo=shared-trail)

六组示例均由 [examples.js](examples.js) 在本地生成。点 **Example CSV** 下载当前合成示例。[英文说明](README.md#five-more-cases-to-try) 还提供了一段可直接放进 Matplotlib 笔记本的绘图代码。

## 为什么有最小值和最大值

分母是所有圆覆盖的总面积，重叠部分只算一次。假设选中 A 组。

- **先画 A**。只有 A 覆盖的地方总能看到 A。其他组也覆盖的地方会把 A 挡住。这个最小值等于 A 独占的面积除以总面积。
- **最后画 A**。凡是 A 覆盖的地方都能看到 A。这个最大值等于 A 覆盖的全部面积除以总面积。

预览只移动选中的组，组内和其余记录各自保持原顺序。两个端点在指定网格上都能达到，**中间值未必可达，互相覆盖的组也不能同时达到各自上限**。表格里的变化量按百分点显示，普通对比为反转减原顺序，端点预览为最后画减先画。分组视图的表格仍显示原顺序和反转顺序。

**适用范围**　圆心按线性坐标映射到 480 × 250 绘图像素。圆点等大、不透明、无描边，直径可选 2–24 像素。每个像素按 4 × 4 或 8 × 8 网格采样，细小边缘可能漏检。**Hidden** 表示该行没有采样点露出，**Partial** 表示部分露出，**Clear** 表示全部露出。同组记录也会互相遮挡。换用对数轴、透明度、描边、不同点径或画幅后，实际图形可能不同。

## 文件、分享与导出

**Export → CSV** 每条输入记录占一行，保留被排除的行。**Repeated positions CSV** 只保留重复位置的全部有效记录。**Position CSV** 导出当前坐标的所有页，排除附近的其他圆心。

- `row` 是表头后从 1 开始的逻辑记录号。排序、过滤前先用同一份原表的稳定编号或字段核对，再按 `row` 关联。只看行数相等可能错配。表格可先筛选 `file_status = hidden`，记下 `position_id`，取消筛选后在整表查这个位置。
- `same_xy_count` 统计同坐标的有效行。每个顺序给出 `*_status`、`*_visible_samples`、同坐标顶层行号 `*_top_row` 和从下到上的绘制次序 `*_rank`。顶层也可能被邻点盖住。分组视图保留原顺序和反转顺序，端点预览额外提供 `first_*` 和 `last_*`。子集沿用全图测量结果。排除行标为 `excluded`，原因见 `excluded_reason`。[字段说明](README.md#export-and-privacy)
- 默认不导出原始列名和内容，编号和重复关系仍可能透露信息。勾选的列会随文件导出，文件名增加 `-with-source`，全表模式下也包括排除行的原值。重新打开或切换范围时会清空勾选。
- 按 UTF-8、逗号分隔导入。原始表头以 `source_N:` 开头，所有原值都加 `text:`，降低公式误执行和前导零丢失的风险。百分号、引号、分隔符、换行及末尾空白会转义。用 Python 的 `from urllib.parse import unquote`，对这些列的列名或值执行一次 `unquote(cell.split(":", 1)[1])` 可还原原文。表格中保留前缀，切勿把解码后的不可信内容直接粘回单元格。超长字段请用程序读原始下载文件。
- 在 R 中可用 `read.csv("scatter-veil-rows-with-source.csv", check.names = FALSE, fileEncoding = "UTF-8-BOM")` 保留导出的列名。

### 输入与其他格式

- 使用带表头的 UTF-8 逗号分隔文件，表头至少三列，名称非空且唯一。上限为 5 MiB、12,000 条记录、80 列、400,000 个数据单元格、8 个类别。行号从表头后的第一条记录起算，空白物理行忽略。
- 无效坐标和空类别会在预览中提示，并列入 JSON 排除清单。类别去掉首尾空白，区分大小写。坐标使用双精度，绝对值超过 9,007,199,254,740,991、不同十进制值被舍入为同一数值或范围过窄时会提示。纳秒时间戳应先用整数减去起点。
- 在线版从 GitHub Pages 加载程序，离线包无需联网。CSV 在浏览器内存中处理。切换到示例后仍可回到刚才的文件，刷新或关闭页面可清除本次数据。应用不使用统计追踪和持久化存储。
- **Copy demo link** 只分享内置示例的固定入口，打开时使用默认设置。使用本地文件时不显示分享按钮。文件名、观测值、分组、列映射和图形设置不会写入链接。
- **Export** 可保存当前图的 SVG 或两倍分辨率 PNG。JSON 沿用 `scatter-veil/1` 的原顺序和反转结果，增加各组面积上下限及 `view` 中的当前预览。SVG 可能包含被盖住的点，JSON 含坐标和行号，分享前请检查文件。

数值定义、JSON 字段、测试命令与参考资料见[英文说明](README.md#how-it-counts)。

[MIT 许可](LICENSE) © Cysita
