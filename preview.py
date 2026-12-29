"""从原版 DSA 的本地 React 运行库或本地 npm 依赖构建离线演示，不修改源文件。"""
import argparse
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPECTED = '7096c795a4880216df198eaf226cd35999db453765ff0288b39915e0ac93291b'


def runtime(assets):
    if assets is None:
        packages = HERE/'node_modules'
        files = [packages/name/'umd'/(name+'.production.min.js') for name in ('react','react-dom')]
        if not all(p.is_file() for p in files):
            raise SystemExit('请提供 DSA 的 --assets 目录，或按说明准备 React 18 本地依赖')
        return '\n'.join(p.read_text('utf8') for p in files)
    for p in assets.glob('vendor-react-*.js'):
        raw = p.read_bytes()
        if sha256(raw).hexdigest() == EXPECTED:
            body, marker, _ = raw.decode('utf8').rpartition('export{')
            if marker:
                return '(function(){'+body+';window.React=Mm;window.ReactDOM=md;})();'
    raise SystemExit('未找到匹配的 DSA 运行库，请检查版本或使用 npm 方式')


def build(assets, target):
    css = (HERE/'paper.css').read_text('utf8')
    js = (HERE/'paper.js').read_text('utf8')
    engine = runtime(assets)
    if '</script' in (engine+js).lower():
        raise ValueError('脚本边界异常')
    page = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>DSA Paper Lab · 离线净值对比</title>"""
    with target.open('x', encoding='utf8') as out:
        out.write(page+'<style>'+css+'</style><body><main id="lab"></main><script>'+engine+
                  '</script><script>'+js+'</script></body></html>')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets', type=Path)
    parser.add_argument('--output', type=Path, default=Path('demo.html'))
    args = parser.parse_args()
    build(args.assets, args.output)
