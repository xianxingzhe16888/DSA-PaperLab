"""离线对照。只读本地日线文件，结果写到标准输出。"""
from datetime import datetime, timezone
from pathlib import Path
from dataclasses import replace
import argparse
import json
import numpy as np
import pandas as pd
import alphasift
from alphasift.strategy import load_strategy
from alphasift.filter import apply_hard_filters
from alphasift.scorer import compute_screen_scores
from alphasift.evaluate import evaluate_result_against_snapshot
from alphasift.models import Pick, ScreenResult
from alphaevo.backtest import BacktestEngine
from alphaevo.models.execution import SampleBatch
from alphaevo.strategy.dsl.parser import StrategyParser
from alphaevo.evaluator.metrics import Evaluator

CODES = ('SPY', 'QQQ')
WINDOWS = (5, 10, 20)
CUTOFF = 2023
SLIP = 0.001
COMMISSION = 0.0003


def check(ok, message):
    if not ok:
        raise ValueError(message)


def quotes(path, code):
    z = json.loads(path.read_text(encoding='utf-8-sig'))['chart']['result'][0]
    check(z['meta']['symbol'] == code, '文件与代码不符')
    x = pd.DataFrame(z['indicators']['quote'][0])
    x['date'] = [datetime.fromtimestamp(t, timezone.utc).date() for t in z['timestamp']]
    x['adj'] = z['indicators']['adjclose'][0]['adjclose']
    x = x[x.date.map(lambda d: 2016 <= d.year <= 2025)].reset_index(drop=True)
    counts = x.groupby(x.date.map(lambda d: d.year)).size().to_dict()
    check(counts == dict(enumerate([252,251,251,252,253,252,251,250,252,250],2016)), '年度行数异常')
    check(x.date.is_unique and x.date.is_monotonic_increasing, '日期乱序或重复')
    v = x[['open','high','low','close','adj','volume']].to_numpy()
    check(np.isfinite(v).all() and (v > 0).all(), '数据缺失或不合法')
    check(((x.high >= x[['open','close']].max(axis=1)-0.01) &
           (x.low <= x[['open','close']].min(axis=1)+0.01)).all(), '开收盘超出高低价')
    x['price'] = x.close
    x['amount'] = x.price * x.volume
    ratio = x.adj / x.close
    for col in ('open','close','high','low'):
        x[col] *= ratio
    x['prev_close'] = x.close.shift()
    x['code'] = code
    x['change_pct'] = x.close.pct_change()*100
    x['change_60d'] = x.close.pct_change(60)*100
    x['volume_ratio'] = x.volume / x.volume.shift().rolling(20).mean()
    return x


def screen(frames, no_liquidity=False):
    # 仅对两只基金的当日横截面打分。去掉公司市值门槛和估值权重。
    path = Path(alphasift.__file__).parent/'strategies/us_momentum_quality.yaml'
    base = load_strategy(path).screening
    weights = {k:v for k,v in base.factor_weights.items() if k != 'value'}
    if no_liquidity:
        weights.pop('liquidity')
    cfg = replace(base, hard_filters=replace(base.hard_filters, market_cap_min=None),
                  factor_weights=weights)
    scores = {}
    for i in range(60, len(frames['SPY'])-20, 20):
        snap = pd.DataFrame([x.iloc[i].to_dict() for x in frames.values()])
        passed = apply_hard_filters(snap, cfg.hard_filters)
        if passed.empty:
            scores[i] = None
            continue
        ranked = compute_screen_scores(passed, cfg).sort_values(
            ['screen_score','code'], ascending=[False,True])
        scores[i] = str(ranked.iloc[0].code)
    return scores


def forward(x, i, n):
    # 信号日收盘后才能决定，下一交易日开盘模拟入场，第 n 个交易日收盘退出。
    entry = x.open.iat[i+1]*(1+SLIP)*(1+COMMISSION)
    exit_price = x.close.iat[i+n]*(1-SLIP)*(1-COMMISSION)
    code = x.code.iat[i]
    item = Pick(rank=1, code=code, name=code, price=float(entry), final_score=0, screen_score=0)
    run = ScreenResult(strategy='paper',market='us',picks=[item],created_at=str(x.date.iat[i]))
    end = pd.DataFrame([dict(code=code,price=float(exit_price))])
    ret = evaluate_result_against_snapshot(run,end).picks[0].return_pct
    check(abs(ret - 100*(exit_price/entry-1)) < 0.01, '收益交叉核验失败')
    return float(ret)


def evo(code, x):
    strategy = StrategyParser().parse_yaml(Path(__file__).with_name('trend.yaml').read_text('utf-8'))
    batch = SampleBatch(batch_id='offline',strategy_id=strategy.meta.id,symbols=[code],
                        date_range=(x.date.iat[0], x.date.iat[-1]))
    engine = BacktestEngine(slippage=SLIP,commission=COMMISSION,min_data_days=30)
    result = engine.run(strategy,{code:x.copy()},batch)
    ev = Evaluator()
    trades = [t for t in result.signals if t.exit_date is not None]
    for t in trades:
        i = x.index[x.date == t.signal_date][0]
        check(i > 0 and abs(t.entry_price-x.open.iat[i]*(1+SLIP)) < 0.01, '入场价需复核')
        check(x.close.iloc[i-5:i].mean() > x.close.iloc[i-10:i].mean()
              and x.close.iat[i-1] > x.close.iloc[i-20:i].mean(), '入场使用了非信号日数据')
        check(abs(t.exit_price*(1-COMMISSION)/(t.entry_price*(1+COMMISSION))-1-t.return_pct)<1e-6,
              '成本口径需复核')
    folds, protocol = ev.compute_calendar_walk_forward(trades,purge_overlap=True)
    return dict(全部闭合=len(trades),分段=[dict(开始=str(f.test_start_date),结束=str(f.test_end_date),
               样本=f.test_signal_count,胜率=round(100*f.test_win_rate,2)) for f in folds],
               剔除跨界=protocol.total_purged_signals), trades


def study(frames):
    spy = frames['SPY']
    check(spy.date.equals(frames['QQQ'].date), '两标的日期不匹配')
    selected = screen(frames)
    alternate = screen(frames, no_liquidity=True)
    report = dict(起止=[str(spy.date.iat[0]),str(spy.date.iat[-1])],每只行数=len(spy),
                  AlphaEvo={},窗口={},跳过跨年分界=0)
    for code,x in frames.items():
        stats, trades = evo(code,x)
        for period, late in [('前段',False),('后段',True)]:
            subset = [t for t in trades if (t.signal_date.year>=CUTOFF)==late
                      and (t.exit_date.year>=CUTOFF)==late]
            m = Evaluator().compute_metrics(subset)
            stats[period]=dict(笔数=len(subset),胜率=round(m.win_rate*100,2),
                               单笔平均=round(m.avg_return*100,3),
                               最差单笔=round(100*min(t.return_pct for t in subset),3))
        report['AlphaEvo'][code] = stats
    rows = []
    for i, code in selected.items():
        if spy.date.iat[i+1].year < CUTOFF <= spy.date.iat[i+20].year:
            report['跳过跨年分界'] += 1
            continue
        x = frames[code] if code else None
        # 用和回测相同的入场条件做定期过滤。这不是重放该策略的止损或止盈。
        trend = bool(code and x.close.iloc[i-4:i+1].mean()>x.close.iloc[i-9:i+1].mean()
                     and x.close.iat[i]>x.close.iloc[i-19:i+1].mean())
        other = alternate[i]
        for n in WINDOWS:
            returns = {c:forward(y,i,n) for c,y in frames.items()}
            rows.append(dict(区间='后段' if spy.date.iat[i+1].year>=CUTOFF else '前段',
                             信号=str(spy.date.iat[i]),选择=code or '现金',期限=n,
                             筛选=returns.get(code,0),去流动性排名=returns.get(other,0),对照选择=other or "现金",双重过滤=returns[code] if trend else 0,
                             趋势通过=trend,**returns))
    df = pd.DataFrame(rows)
    for (period,n), part in df.groupby(['区间','期限']):
        row = dict(期数=len(part),通过=int(part.趋势通过.sum()),选择=part.选择.value_counts().to_dict())
        row["对照选择"]=part.对照选择.value_counts().to_dict()
        for k in ['筛选','去流动性排名','双重过滤','SPY','QQQ']:
            row[k]=round(float(part[k].mean()),3)
            if n == 20:
                row[k+'最差一期']=round(float(part[k].min()),3)
        row['筛选胜SPY次数']=int((part.筛选>part.SPY).sum())
        report['窗口'][period+str(n)]=row
    return report


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder',type=Path,help='含 SPY.json 和 QQQ.json 的本地目录')
    folder = cli.parse_args().folder
    result = study({c:quotes(folder/(c+'.json'),c) for c in CODES})
    print(json.dumps(result,ensure_ascii=False,indent=2,allow_nan=False))
