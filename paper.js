// 从模拟投资扩展抽出，保留排名、账表及十一组对比图。
const h=React.createElement,{useState,useEffect,useRef}=React;
const div=(c,...x)=>h('div',{className:c},...x),span=(c,x)=>h('span',{className:c},x);
const fmt=(x)=>x==null?'—':Number(x).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const delta=x=>x==null?'—':(x>0?'+':'')+fmt(x),pct=x=>x==null?'—':fmt(x)+'%',tone=x=>x>0?'pt-up':x<0?'pt-down':'';
const btn=(label,f,on=false,cls='')=>h('button',{type:'button',className:'pt-btn '+cls+(on?' active':''),onClick:f,'aria-pressed':on},label);
const pick=(x)=>x==='03115'?' 份':' 股';
const status=x=>span('pt-tag '+(x==='待核算'?'pending':x==='成交'?'filled':''),x);
const keyName=(d,k)=>d.names[k]+(k==='J'?' · 理论':'');
const codeName=(d,c)=>d.assets[c]+' '+c;
const tabs=(vals,current,f)=>div('pt-tabs',...vals.map(([v,l])=>btn(l,()=>f(v),v===current)));
const table=(titles,rows,cls='')=>div('pt-scroll',h('table',{className:cls},h('thead',null,h('tr',null,...titles.map(x=>h('th',null,x)))),h('tbody',null,...rows)));
const tr=(cells,key,meta={})=>h('tr',{key,...meta},...cells.map((x,i)=>h('td',{key:i},x)));
const label=(k)=>span('pt-letter pt-'+k,k);
const cashTag=(a,b)=>div('pt-between',span('pt-sub',a),h('b',null,b));
function Rank({d,k,change}){
 const [mode,modeTo]=useState('all');
 const keys=Object.keys(d.groups).filter(id=>mode==='all'||(mode==='ten'?id!=='K':!['J','K'].includes(id)));
 const rows=keys.filter(id=>d.groups[id].nav!=null).sort((a,b)=>d.groups[b].nav-d.groups[a].nav);
 const tie=rows.length>1&&d.groups[rows[0]].nav===d.groups[rows.at(-1)].nav;
 const list=[...rows,...keys.filter(id=>!rows.includes(id))];
 return div('pt-box pt-board',div('pt-head',h('h3',null,'收益排行榜'),tabs([['all','十一组'],['ten','不含 K'],['fund','不含 J/K']],mode,v=>{modeTo(v);if((v==='fund'&&k==='J')||(v!=='all'&&k==='K'))change('A')})),
 table(['名次','组别','净值','净收益率','状态'],list.map(id=>{
  const v=d.groups[id],profit=v.nav==null?null:v.nav-d.principal;
  const rank=v.nav==null?'—':rows.findIndex(x=>d.groups[x].nav===v.nav)+1;
  const state=v.nav==null?'待核实':d.local?'已载入':v.pending?'待核算':id==='K'?d.k.status:id==='J'?(d.exposure?'理论跟踪':'观察'):Object.keys(v.pos).length?'持有':id==='I'?'现金':v.note.includes('观望')?'观望':'空仓';
  return tr([tie&&rank!=='—'?'并列':rank, h('button',{className:'pt-choose',type:'button',onClick:e=>{e.stopPropagation();change(id)},'aria-pressed':id===k},label(id),keyName(d,id)),fmt(v.nav),span(tone(v.returnPct),pct(v.returnPct)),status(state)],id,{className:id===k?'selected':'',onClick:()=>change(id),'data-group':id})
 }),'pt-rank'),div('pt-bottom',rows.length<keys.length?'缺价组未排名，当前结果仅供参考。':tie?'同净值并列，暂未分出领先者。':'同本金按净值排序，同额并列。',span('','点击组别查看详情')));
}
function Ledger({d,k}){
 const [tab,setTab]=useState('balance'),[scope,setScope]=useState('*');
 const keys=Object.keys(d.groups).filter(id=>scope==='*'||scope===id),orders=d.events.filter(x=>keys.includes(x.ev[1]));
 const filled=orders.filter(x=>x.ev[6]==='成交'),pending=orders.filter(x=>x.ev[6]==='待核算'),cancel=orders.filter(x=>x.ev[6]==='作废');
 
 const makeName=id=>div('pt-inline',label(id),d.names[id]);
 let content;
 if(tab==='klog'){
  content=table(['K 组估值日','状态','结算权益','保证金','风险率','退出净值'],[...d.k.log].reverse().map(x=>tr([x.day,x.status,fmt(x.equity),fmt(x.margin),tenMetric(x.risk),fmt(x.nav)],x.day)),'pt-list')
 }else if(tab==='balance'){
  content=table(['组别','当前持仓','账面现金 / 权益','预留 / 保证金','可用现金','累计费用','净盈亏'],keys.map(id=>{
   const a=d.groups[id],gain=a.nav==null?null:a.nav-d.principal;
   return tr([makeName(id),id==='K'?(d.k.quantity?'商品合约 · 空 1 手':d.k.status):id==='J'?'理论敞口 '+fmt(d.exposure):Object.entries(a.pos).map(([c,v])=>codeName(d,c)+' × '+v[0]+' · 市值 '+fmt(v[1])).join(' / ')||'无持仓',fmt(a.cash),fmt(a.reserve),fmt(id==='K'?d.k.available:a.cash-a.reserve),fmt(a.paid),span(tone(gain),delta(gain))],id)
  }),'pt-list')
 }else if(tab==='history'){
  content=table(['估值日',...keys, ...(keys.includes('J')?['季节参照']:[])],[...d.history].reverse().map(x=>tr([x.date+(x.fundingId?" 追加后":""),...keys.map(id=>fmt(x.values[id])),...(keys.includes('J')?[fmt(x.jref)]:[])],x.date,{title:x.source})),'pt-series')
 }else{
  const evs=tab==='waiting'?pending:tab==='fills'?filled:cancel;
  content=evs.length?table(['组别','标的','方向 / 数量',tab==='waiting'?'最早核算日':'市场日期',tab==='waiting'?'预留金额':tab==='void'?'计入金额':'成交收付净额','已计费用','状态','计划编号'],evs.map(({ev:e,issued,source,price})=>tr([makeName(e[1]),codeName(d,e[3]),e[1]==='K'?e[2]+' 1 手 · '+price+' 元/吨':e[2]+' '+e[4]+pick(e[3]),e[5],fmt(e[7]),fmt(e[8]),status(e[6]),span('pt-sub',e[0])],e[0],{title:'登记日 '+issued+' · 来源 '+source})),'pt-list'):
  div('pt-empty',tab==='fills'?'还没有确认成交。待核算的计划不会计入持仓或收益。':tab==='waiting'?'没有待核算计划。':'没有作废的计划。')
 }
 return div('pt-box pt-ledger',div('pt-head',
 tabs([['waiting','待核算 '+pending.length],['balance','持仓与现金'],['fills','成交记录 '+filled.length],['history','每日净值'],['void','作废 '+cancel.length],['klog','K 组结算']],tab,setTab),
 h('select',{'aria-label':'筛选模拟组',value:scope,onChange:e=>setScope(e.target.value)},h('option',{value:'*'},'全部组别'),...Object.keys(d.names).map(id=>h('option',{value:id,key:id},id+' · '+d.names[id])))),
 content)
}
const seriesColors={
 A:['#55baff','#0066c9'],B:['#ffb451','#b35602'],C:['#3fd8aa','#008160'],D:['#b296ff','#6d43d0'],E:['#ff728a','#cb2147'],
 F:['#e4d64b','#897000'],G:['#57dfe9','#008096'],H:['#f599de','#ad3092'],I:['#b1bbcb','#5b6678'],J:['#a9df65','#4e7b11'],K:['#ff8961','#c54108']};
const seriesDash={G:'9 4',H:'6 4',I:'3 4',J:'10 3 2 3',K:'12 3'};
const linePaint=id=>({ '--ten-dark':seriesColors[id][0],'--ten-light':seriesColors[id][1] });
function tenStats(rows,id){
 const vals=rows.map(r=>r.adjusted[id]);
 let top=0,dd=0,changes=[];
 for(let i=0;i<vals.length;i++){
  const n=vals[i];if(n==null)continue;
  top=Math.max(top,n);if(top>0)dd=Math.max(dd,100*(1-n/top));
  if(i&&vals[i-1]>0)changes.push((n/vals[i-1]-1)*100);
 }
 const avg=changes.reduce((a,b)=>a+b,0)/Math.max(1,changes.length);
 const gap=vals.some(x=>x==null);
 const vol=gap||changes.length<2?null:Math.sqrt(changes.reduce((a,b)=>a+(b-avg)**2,0)/(changes.length-1));
 return {id,values:vals.map(n=>n==null?null:(n-10000)/100),vol,dd:gap||vals.length<2?null:dd,gap};
}
const tenMetric=x=>x==null?'—':fmt(x)+'%';
function Compare({d,select}){
 const [len,range]=useState(0),[pin,pickLine]=useState(''),[hot,mark]=useState(''),[cursor,seek]=useState(null);
 const frame=useRef(null),[width,resize]=useState(720);
 useEffect(()=>{const ro=new ResizeObserver(([entry])=>resize(Math.max(260,Math.floor(entry.contentRect.width))));ro.observe(frame.current);return()=>ro.disconnect()},[]);
 const rows=len?d.history.slice(-len):d.history,last=rows.length-1;
 const traces=React.useMemo(()=>Object.keys(seriesColors).map(id=>tenStats(len?d.history.slice(-len):d.history,id)),[d,len]);
 const active=hot||pin,spot=cursor==null?last:Math.min(last,cursor);
 const vals=traces.flatMap(t=>t.values).filter(x=>x!=null);
 const high=Math.max(0,...vals),low=Math.min(0,...vals);
 const unit=Math.max(.01,(high-low)/5),mag=10**Math.floor(Math.log10(unit));
 const step=high===low?0:([1,2,2.5,5,10].find(x=>x*mag>=unit)||10)*mag;
 const min=step?Math.floor(low/step):-1,max=step?Math.ceil(high/step):1;
 const ticks=step?Array.from({length:max-min+1},(_,i)=>i+min):[0];
 const left=61,right=width-37,top=25,bot=257;
 const x=i=>left+(right-left)*i/Math.max(last,1);
 const y=v=>bot-(bot-top)*((step?v/step:0)-min)/(max-min);
 const line=t=>t.values.map((v,i)=>v==null?'':((i&&t.values[i-1]!=null?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2))).join(' ');
 const nDates=Math.min(last+1,Math.max(2,Math.floor((right-left)/100)+1));
 const dates=Array.from({length:nDates},(_,i)=>Math.round(i*last/Math.max(1,nDates-1)));
 const sorted=active?[...traces.filter(t=>t.id!==active),...traces.filter(t=>t.id===active)]:traces;
 const color='var(--ten-ink)';
 const focus=id=>{pickLine(pin===id?'':id);select(id)};
 const move=e=>{const r=e.currentTarget.getBoundingClientRect();const p=(e.clientX-r.left)*width/r.width;seek(Math.min(last,Math.max(0,Math.round((p-left)*last/(right-left)))))};
 const point=traces.find(t=>t.id===active);
 const ts=rows[spot].date.slice(5);
 const groupTitle=t=>t.id==='J'?'商品 · 理论':d.names[t.id];
 const hasGaps=traces.some(t=>t.gap);
 const visible=traces.filter(t=>t.values[spot]!=null);
 const same=visible.length&&visible.every(t=>t.values[spot]===visible[0].values[spot]);
 const title=active?active+' · '+d.names[active]+'　'+ts+'　'+pct(point.values[spot]):last===0?'共同起点　0.00%':rows[0].date.slice(5)+' 至 '+rows[last].date.slice(5)+'　·　'+rows.length+' 个估值日';
 const label=(a,b,s,align='middle',cls='')=>h('text',{x:a,y:b,textAnchor:align,className:cls},s);
 return div('pt-box ten-panel',
  div('pt-head',div('ten-title',h('h3',null,'十一组收益对比'),span('pt-sub',title)),
   div('pt-inline',pin?btn('取消高亮',()=>{pickLine('');mark('')}):null,
   tabs([[0,'全部'],[30,'近30期'],[7,'近7期']],len,n=>{range(n);seek(null)}))),
  div('ten-body',
   div('ten-left',h('div',{className:'ten-canvas',ref:frame},
    h('svg',{viewBox:'0 0 '+width+' 296',width:'100%',height:296,role:'img','aria-label':'十一组累计收益率。移动鼠标查看同日数据，方向键切换日期。',tabIndex:0,
     onPointerMove:move,onPointerLeave:()=>{seek(null);mark('')},onBlur:()=>seek(null),
     onKeyDown:e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(Math.max(0,Math.min(last,spot+(e.key==='ArrowLeft'?-1:1))))}if(e.key==='Escape'){seek(null);pickLine('');mark('')}}},
     ...ticks.map(i=>h('g',{key:'tick'+i},h('line',{x1:left,x2:right,y1:y(i*step),y2:y(i*step),className:i?'ten-grid':'ten-base'}),label(left-(last?10:20),y(i*step)+4,(i>0?'+':'')+Number((i*step).toFixed(3))+'%','end'))),
     ...dates.map(i=>h('g',{key:'date'+i},label(x(i),284,rows[i].date.slice(5)))),
     cursor!=null&&last>0?h('line',{x1:x(spot),x2:x(spot),y1:top-8,y2:bot+5,className:'ten-cross'}):null,
     ...sorted.map(t=>h('g',{key:t.id,style:linePaint(t.id),className:'ten-path','data-line':t.id,opacity:active&&active!==t.id ? 0.13 : 1},
       h('path',{d:line(t),stroke:color,fill:'none',strokeWidth:active===t.id?3:2,strokeDasharray:seriesDash[t.id],strokeLinecap:'round',strokeLinejoin:'round'}),
       ...t.values.map((v,i)=>v!=null&&(i===spot||i===last||((!i||t.values[i-1]==null)&&t.values[i+1]==null))?h('circle',{key:i,cx:x(i),cy:y(v),r:active===t.id?4.8:3,fill:color,stroke:'var(--bg-card)',strokeWidth:1}):null),
       h('path',{d:line(t),fill:'none',stroke:'transparent',strokeWidth:9,style:{cursor:'pointer'},onPointerEnter:()=>mark(t.id),onPointerLeave:()=>mark(''),onClick:()=>focus(t.id)}))),
     !last?h('g',null,...traces.map((t,i)=>h('circle',{key:t.id,style:linePaint(t.id),className:'ten-path',cx:left,cy:y(0),r:10,fill:'none',stroke:color,strokeWidth:5,pathLength:100,strokeDasharray:'8 92',strokeDashoffset:-100*i/11}))):null,
     last>0&&cursor!=null?h('g',null,label(x(spot),12,ts,'middle','ten-marker')):null),
    !last?div('ten-start',h('b',null,'十一组从同一点出发'),span('pt-sub','已有 1 个估值日，下一次核算后开始连线。')):null),
    div('ten-hint pt-sub',span('',hasGaps?'缺少估值的日期会断线，所选区间的风险指标留空。':last>0&&same?'当日各组收益相同，曲线会重合。':'移动鼠标看同日收益，点击组名高亮曲线。'),
      span('','收益按单位净值计算，缺价处断开。'))),

   div('ten-side',
    div('ten-row ten-label',span('','组别'),span('',cursor==null?'累计收益':ts+' 收益'),h('span',{title:'所选区间相邻估值日收益率的样本标准差，至少需要三个估值日。'},'日波动'),h('span',{title:'所选区间内从高点跌到低点的最大幅度。'},'最大回撤')),
    ...traces.map(t=>h('button',{key:t.id,type:'button',className:'ten-row ten-path'+(active===t.id?' lit':''),style:linePaint(t.id),'data-key':t.id,'aria-pressed':t.id===pin,
     onPointerEnter:()=>mark(t.id),onPointerLeave:()=>mark(''),onClick:()=>focus(t.id),title:'点击高亮 '+groupTitle(t)+'，再点一次取消'},
     h('span',{className:'ten-name'},h('svg',{width:23,height:12,viewBox:'0 0 23 12'},h('line',{x1:0,y1:6,x2:23,y2:6,stroke:color,strokeWidth:2.6,strokeDasharray:seriesDash[t.id]}),h('circle',{cx:11.5,cy:6,r:3,fill:color})),h('b',null,t.id),groupTitle(t)),
     span(tone(t.values[spot]),pct(t.values[spot])),span('',tenMetric(t.vol)),span('',tenMetric(t.dd)))))),
  div('ten-foot pt-sub',span('','日波动越大，起伏越大。最大回撤表示从高点最多跌了多少。'),span('',last<2?'至少 3 个估值日才能比较日波动。':'波动和回撤按所选区间计算，J 为理论指数，K 为一手模拟。')))
}
// 全部数值由公式产生，与任何实际组合无关。
function demo(){
 const names={A:'对话判断',B:'DSA 原报',C:'月末趋势',D:'趋势复核',E:'进取持有',F:'短线突破',G:'美股持有',H:'港股持有',I:'现金',J:'商品方向',K:'一手合约'};
 const history=[],events=[],groups={}, principal=10000;
 const ids=Object.keys(names),assets={},k={log:[],quantity:0,status:'空仓',available:principal};
 for(let day=0;day<42;day++){
  const date=new Date(Date.UTC(2001,0,1+day+2*Math.floor(day/5))).toISOString().slice(0,10);
  const values={};
  ids.forEach((id,i)=>{
   const code='DEMO'+id;
   const flat='IK'.includes(id), equity=i<8;
   const move=day*(i%4-1)*3+Math.sin(day/(2+i/3))*(38+i*11);
   const nav=flat||!day?principal:Math.round((principal+move-(equity?4:0))*100)/100;
   values[id]=nav;
   if(id==='K')k.log.push({day:date,status:'无合约',equity:nav,nav,margin:0,risk:null});
   if(equity&&day===1){
    assets[code]='示例基金 '+id;
    events.push({ev:['DEMO-'+id,id,'买入',code,10,date,'成交',5002,2],issued:date,source:'虚构样例'});
   }
   const cash=equity?4998:nav;
   groups[id]={cash,nav,reserve:0,paid:equity?2:0,pos:equity?{[code]:[10,nav-cash+2]}:{},
    pending:false,note:'虚构样例',returnPct:100*(nav/principal-1)};
  });
  history.push({date,values,adjusted:{...values},source:'示例',jref:null});
 }
 return {history,names,assets,events,groups,k,principal,exposure:0,date:history.at(-1).date};
}

function Board({data:d}){
 const [k,select]=useState('A');
 const g=d.groups[k], t=tenStats(d.history,k);
 return div('pt-page',div('pt-wrap',
  div('pt-head pt-title',div('',h('h1',null,'DSA Paper Lab',span('pt-paper',d.local?'本地净值':'虚构样例')),
    div('pt-sub',d.local?'已载入本地净值，基数 10000。未导入持仓、现金和交易记录。':'离线演示 · 仅用于测试界面与统计，所有折线均由公式生成，未执行对应策略。')),
    span('pt-sub',d.local?d.history.length+' 个估值日 · 标准化': '42 个示例估值日 · HKD')),
  h(Compare,{d,select}),
  div('pt-grid',h(Rank,{d,k,change:select}),
   div('pt-box pt-detail',h('h3',null,k+' · '+d.names[k]),
    div('pt-num',fmt(g.nav)),cashTag('累计收益',pct(g.returnPct)),cashTag('最大回撤',tenMetric(t.dd)),
    cashTag('日波动',tenMetric(t.vol)),d.local?null:cashTag('已计费用',fmt(g.paid)),
    d.local?null:h('p',null,'下方可查示例持仓、成交与净值。J 只演示理论曲线，K 演示空仓。'),
    h('h3',null,'阅读提示'),h('p',null,'最大回撤表示从高点跌到低点的幅度。波动越大，持有过程通常越难熬。'),
    h('p',null,'真实历史研究使用独立样本，结果见仓库的实验说明。'))),
  d.local?null:h(Ledger,{d,k}),div('pt-foot','独立社区扩展 · 无登录、下单、联网或自动记账功能。')));
}
// 只接收已经剔除出入金影响的等基数净值序列，不接收交易记录。
function parseSeries(text){
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 const d=demo(),ids=Object.keys(d.names);
 if(lines.shift()!=='date,'+ids.join(',')||lines.length<2||lines.length>4000)
  throw Error('请使用 date,A,B,C,D,E,F,G,H,I,J,K 表头及 2 至 4000 行数据。');
 let prev='';
 d.history=lines.map((line,index)=>{
  const [date,...fields]=line.split(',');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<=prev||!Number.isFinite(Date.parse(date))||
     new Date(date).toISOString().slice(0,10)!==date||fields.length!==11)
   throw Error('日期或列数异常，请检查第 '+(index+2)+' 行。');
  prev=date;
  const values={};
  fields.forEach((v,i)=>{
   if(v===''&&index>0){values[ids[i]]=null;return}
   if(!/^\d+(\.\d+)?$/.test(v)||+v<0.0001||+v>1e9||(!index&&+v!==10000))
    throw Error('起点须为 10000，后续只接受正净值或留空。请检查第 '+(index+2)+' 行。');
   values[ids[i]]=+v;
  });
  return {date,values,adjusted:values};
 });
 d.date=prev;
 d.groups={};
 for(const id of ids){
  const nav=d.history.at(-1).values[id];
  d.groups[id]={nav,returnPct:nav==null?null:nav/100-100};
 }
 d.local=true;
 return d;
}

function Lab(){
 const [d,set]=useState(demo),[msg,warn]=useState('');
 async function open(e){
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  try{
   if(file.size>1000000)throw Error('文件上限 1 MB。');
   set(parseSeries(await file.text()));warn('');
  }catch(err){warn('未载入。'+err.message)}
 }
 return div('',div('lab-controls',h('label',null,'本地净值 CSV　',h('input',{type:'file',accept:'.csv',onChange:open})),
   btn('恢复虚构样例',()=>{set(demo());warn('')}),span('',msg||'仅在当前页面内计算，刷新后清除。')),
   h(Board,{data:d,key:d.local?'csv':'demo'}));
}
ReactDOM.createRoot(document.getElementById('lab')).render(h(Lab));
