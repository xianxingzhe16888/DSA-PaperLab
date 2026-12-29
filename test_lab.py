"""纯模拟输入的回归测试，无需网络。"""
import unittest
from datetime import date, timedelta
from pathlib import Path
import pandas as pd
import research as lab


def fixture(code):
    rows = []
    for i in range(180):
        p = 100 + i * 0.25
        rows.append(dict(code=code, date=date(2020,1,1)+timedelta(days=i),
                         open=p, high=p+0.3, low=p-0.2, close=p+0.1,
                         prev_close=p-0.15, price=p+0.1, volume=1000000,
                         amount=1e8 if code=='SPY' else 5e7, change_pct=0.2,
                         change_60d=5, volume_ratio=1.1))
    return pd.DataFrame(rows)


class Checks(unittest.TestCase):
    def test_next_open(self):
        x = fixture('QQQ')
        result = lab.forward(x, 61, 5)
        expected = (x.close.iat[66]*0.999*0.9997/(x.open.iat[62]*1.001*1.0003)-1)*100
        self.assertAlmostEqual(result, expected, delta=0.01)

    def test_dates(self):
        x = {c:fixture(c) for c in lab.CODES}
        x['QQQ'].loc[8,'date'] = date(2019,1,1)
        with self.assertRaisesRegex(ValueError, '日期不匹配'):
            lab.study(x)

    def test_later_data(self):
        x = {c:fixture(c) for c in lab.CODES}
        before = lab.screen(x)[60]
        x['QQQ'].loc[61:,'amount'] = 9e10
        self.assertEqual(lab.screen(x)[60], before)

    def test_engine(self):
        stats, trades = lab.evo('SPY',fixture('SPY'))
        self.assertGreater(len(trades),0)
        self.assertEqual(stats['全部闭合'],len(trades))

    def test_wrong_symbol(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'input.json'
            path.write_text('{"chart":{"result":[{"meta":{"symbol":"OTHER"}}]}}',encoding='utf8')
            with self.assertRaisesRegex(ValueError,'代码不符'):
                lab.quotes(path,'QQQ')
