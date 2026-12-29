# DSA Paper Lab ｜AI 投资策略验证实验室

把 AI 判断、机械规则、长期持有与现金放在一张图上。先记录决定，再观察扣除成本后赚了多少、途中跌了多少。

**独立社区项目** · 仅研究模拟投资 · 不接券商 · 无真实下单入口

[十一组怎么比](RULES.md) · [十年历史实验](RESEARCH.md) · [结果数据](results.json) · [虚构 CSV](example.csv)

![十一组界面，全部为公式生成的虚构样例](preview.png)

### 这里能做什么

- 从 DSA 模拟投资扩展抽出的对比页。可高亮曲线、查看每日净值、波动、回撤和并列排名，演示持仓、成交与结算页。
- 自己的净值只在浏览器内处理。导入后隐藏虚构持仓和交易，刷新即清除。
- 可复跑 AlphaSift 量化筛选、成本后验证、AlphaEvo 策略回测与分段检查。历史汇总独立于十一组。两只基金的实验中，原筛选版 121 期都选了同一只。请先看[为什么](RESEARCH.md)。

仓库不包含 DSA 安装包、个人配置、行情原文、实际账本或定时任务。规则是研究方案，界面不会自动运行十一套策略。没有 AI 账户也能看示例。

### 离线看图

下载 ZIP 并解压，在目录中使用 Python 3.12。选择下列任一路径。输出为新文件 `demo.html`，双击打开即可。已有同名文件时用 `--output other.html`，不会覆盖。

**已有 DSA 的用户**可以复用 Windows v3.37.0 的 React 运行库。将引号内的占位内容换成自己的 assets 目录。脚本会验证运行库摘要，仅读取匹配文件。

```sh
python preview.py --assets "DSA安装目录/resources/backend/stock_analysis/_internal/static/assets"
```

**没有 DSA 的用户**可以在本目录用 npm 准备 React 18，首次安装需要联网。这个备用路径与 DSA 内置运行库独立。

```sh
npm install --no-save --ignore-scripts --no-audit --no-fund react@18.3.1 react-dom@18.3.1
python preview.py
```

构建结果包含本地运行库，留在本机使用。仓库只发布扩展源码。打开页面不需要启动服务器。离线页的内容安全策略禁用网络连接。

### 导入自有数据

用 [example.csv](example.csv) 试一下。A 组从 10500 跌到 9450，最大回撤为 10%，自起点累计为 −5.50%。J 组中途缺值，应显示断线，区间风险指标留空。

- UTF-8，固定表头 `date,A,B,C,D,E,F,G,H,I,J,K`。日期按 YYYY-MM-DD 严格递增。2 至 4000 行，最多 1 MB。
- 首日各列为 10000，后续为已剔除注资影响的等基数净值。正数最多十亿，最低 0.0001。缺价留空。不能处理破产、负权益或强平后的负数，请单独研究。
- 同一日期的组间排名采用净值。选择近 7 或 30 期会调整绘图和区间风险统计，累计收益仍相对起点。明细卡显示全期风险。波动用相邻行收益的样本标准差，按每日各一行准备。
- 只在本机选择 CSV。请勿把自己的账本、配置、截图、凭据、行情缓存或生成的网页提交到仓库。

### 研究与来源

研究程序与看图程序分开运行，见 [实验方法与限制](RESEARCH.md)。界面截图使用内置虚构样例。已在 Windows 的 DSA 运行库路径验证生成和浏览器交互。

本项目与原作者没有官方隶属关系。感谢 ZhuLinsen 的 [Daily Stock Analysis](https://github.com/ZhuLinsen/daily_stock_analysis)、[AlphaSift](https://github.com/ZhuLinsen/alphasift) 和 [AlphaEvo](https://github.com/ZhuLinsen/alphaevo)。详见 [上游版权与依赖说明](NOTICE.md)。
