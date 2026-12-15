/* ---------- synthetic street scene, drawn with OpenCV so it runs identically in tests ---------- */
const SW=480,SH=270;
const CARS=[
  {lane:0,v:90,off:0,c:[214,40,52],name:'紅車'},
  {lane:0,v:90,off:340,c:[236,236,232],name:'白車'},
  {lane:1,v:110,off:100,c:[40,92,210],name:'藍車'},
  {lane:1,v:110,off:440,c:[240,192,40],name:'黃車'}];
function carX(k,t){const p=((k.off+k.v*t)%680+680)%680;return k.lane===0?p-100:SW+100-p}
function carBox(k,t){const x=carX(k,t),y=k.lane===0?107:161,x1=Math.max(0,Math.round(x-38)),x2=Math.min(SW,Math.round(x+38));return {x:x1,y:y-18,width:Math.max(0,x2-x1),height:36}}
function defaultRoi(t){for(const i of[0,2,3]){const b=carBox(CARS[i],t);if(b.width>=50)return Object.assign(b,{name:CARS[i].name})}return {x:200,y:100,width:80,height:60,name:'畫面中央'}}
function drawScene(cv,m,t){
  const S=(r,g,b)=>new cv.Scalar(r,g,b,255),P=(x,y)=>new cv.Point(Math.round(x),Math.round(y));
  const R=(x1,y1,x2,y2,c)=>cv.rectangle(m,P(x1,y1),P(x2,y2),c,-1);
  m.setTo(S(92,140,78));
  // buildings
  R(0,0,480,58,S(120,126,136));
  [[0,96,S(150,156,166)],[100,210,S(104,112,128)],[214,330,S(162,166,172)],[334,480,S(128,136,150)]].forEach(([a,b,c],i)=>{R(a+2,2,b-2,54,c);R(a+14,12,a+34,26,S(90,96,104));R(b-40,30,b-18,46,S(200,204,208))});
  // sidewalks and road
  R(0,58,480,82,S(201,196,184));R(0,188,480,210,S(201,196,184));
  for(let x=0;x<480;x+=24){cv.line(m,P(x,58),P(x,82),S(176,170,158),1);cv.line(m,P(x,188),P(x,210),S(176,170,158),1)}
  R(0,82,480,188,S(61,64,70));
  for(let x=0;x<480;x+=40)R(x,134,x+22,136,S(232,196,60));
  for(let y=86;y<186;y+=12)R(300,y,344,y+6,S(226,226,226));
  // park trees, swaying a little (background motion MOG2 must learn to ignore)
  [[40,240],[120,250],[205,236],[390,246],[455,232]].forEach(([x,y],i)=>{const s=Math.sin(t*2+i)*2;
    cv.circle(m,P(x+4,y+4),22,S(48,84,46),-1);cv.circle(m,P(x+s,y),22,S(54,110,58),-1);cv.circle(m,P(x+s-6,y-6),11,S(84,150,82),-1)});
  // cars: shadow, body, windows
  CARS.forEach(k=>{const x=carX(k,t),y=k.lane===0?107:161,d=k.lane===0?1:-1;
    R(x-36,y-14,x+42,y+22,S(40,42,46));
    R(x-38,y-18,x+38,y+18,S(...k.c));
    R(x+d*12-9,y-14,x+d*12+9,y+14,S(30,33,38));
    R(x-d*26-5,y-13,x-d*26+5,y+13,S(30,33,38));
    R(x-d*4-10,y-15,x-d*4+8,y+15,S(...k.c.map(v=>Math.min(255,v+18))))});
  // pedestrians on the crosswalk and the lower sidewalk
  const tri=(u)=>{u=((u%1)+1)%1;return u<.5?u*2:2-u*2};
  [[312,0,S(60,160,96)],[334,.5,S(132,84,184)]].forEach(([x,ph,c])=>{const y=66+tri(t/7+ph)*132;
    cv.ellipse(m,P(x,y),new cv.Size(9,5),0,0,360,c,-1);cv.circle(m,P(x,y),4,S(70,50,40),-1)});
  {const x=((t*28)%560)-40;cv.ellipse(m,P(x,199),new cv.Size(5,9),0,0,360,S(250,170,60),-1);cv.circle(m,P(x,199),4,S(60,44,36),-1)}
  // sensor noise and a slow change in light
  const d=Math.round(8*Math.sin(t*.4)),nz=new cv.Mat(SH,SW,cv.CV_8UC4),off=new cv.Mat(SH,SW,cv.CV_8UC4,new cv.Scalar(10-d,10-d,10-d,0));
  const mu=cv.matFromArray(4,1,cv.CV_64F,[10,10,10,0]),sd=cv.matFromArray(4,1,cv.CV_64F,[3,3,3,0]);
  cv.randn(nz,mu,sd);cv.add(m,nz,m);cv.subtract(m,off,m);[nz,off,mu,sd].forEach(x=>x.delete());
}

/* ---------- steps ---------- */
const PARTS={A:['移動偵測：誰在動？','A 部分','攝影機固定時，背景幾乎不變，變化的地方就是移動物體。從最簡單的「前後兩格相減」，到會自己學習背景的 MOG2，再把前景遮罩變成偵測框和越線計數。'],
B:['光流：每個點往哪裡移動','B 部分','光流估計相鄰兩格之間像素的位移。稀疏光流只追蹤少數角點，快而且能畫出軌跡；稠密光流計算每個像素的速度向量，用顏色表示方向、亮度表示速度。'],
C:['物體追蹤：一直跟著同一個目標','C 部分','追蹤不需要每格重新偵測：記住目標的顏色分布，每一格在附近找最像的位置。CamShift 還會自動調整框的大小與角度。']};
const STEPS=[
{id:'diff',part:'A',t:'影格差分',p:'把目前影格與上一格的灰階圖相減取絕對值，差異大於閾值的像素就是「有變化」。做法最簡單、反應最快，但只看得到物體的前後緣，停下來的物體會消失，畫面抖動或光線變化也會造成誤判。',
api:[['cv.absdiff(a, b, dst)','逐像素差的絕對值'],['cv.threshold','差異 → 二值遮罩'],['mat.copyTo(prev)','保存這一格給下一次用']],
hint:'把閾值 <b>25</b> 降到 <b>8</b>，雜訊和樹葉晃動都會冒出來；拿掉 <b>GaussianBlur</b> 那一行比較看看。',
code:`// 設定區：只執行一次
const gray = new cv.Mat(), diff = new cv.Mat();
let prev = null;
onStop(() => { gray.delete(); diff.delete(); if (prev) prev.delete(); });

// 每一格執行一次
onFrame(() => {
  const src = cv.imread(input);
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);   // 先模糊，壓低雜訊

  if (prev) {
    cv.absdiff(gray, prev, diff);
    cv.threshold(diff, diff, 25, 255, cv.THRESH_BINARY);
    cv.imshow(output, diff);
    stat('變化像素：' + cv.countNonZero(diff));
  } else {
    prev = new cv.Mat();
  }
  gray.copyTo(prev);
  src.delete();
});`},
{id:'mog2',part:'A',t:'背景相減 MOG2',p:'MOG2 為每個像素維護好幾個高斯分布來描述「背景長什麼樣子」，會慢慢學習，所以能容忍緩慢的光線變化和反覆晃動的樹葉。輸出遮罩中 255 是前景、127 是偵測到的陰影、0 是背景。開始的前幾秒還在學習，畫面會比較髒。',
api:[['new cv.BackgroundSubtractorMOG2(history, varThreshold, detectShadows)','建立背景模型'],['fgbg.apply(frame, mask, rate)','更新並輸出前景遮罩'],['rate','學習率，-1 為自動']],
hint:'把 <b>detectShadows</b> 改成 <b>false</b>，車子下方的灰色陰影會變成白色前景；把學習率改成 <b>0.05</b>，停下的物體會更快被當成背景。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(300, 16, true);
const mask = new cv.Mat();
let frames = 0;
onStop(() => { fgbg.delete(); mask.delete(); });

onFrame(() => {
  const src = cv.imread(input);
  fgbg.apply(src, mask, -1);   // -1：依 history 自動決定學習率
  frames++;

  cv.imshow(output, mask);     // 白：前景，灰：陰影，黑：背景
  stat('第 ' + frames + ' 格，前景像素：' + cv.countNonZero(mask));
  src.delete();
});`},
{id:'boxes',part:'A',t:'清理遮罩並框出移動物體',p:'原始遮罩有雜點、陰影和破洞。先用閾值去掉陰影（127），開運算去雜點、膨脹把同一台車的碎片連起來，再找輪廓並過濾太小的區塊，就得到每個移動物體的外框。',
api:[['cv.threshold(mask, mask, 200, 255, …)','去掉陰影'],['cv.morphologyEx / cv.dilate','清理與連接'],['cv.findContours + cv.boundingRect','輪廓 → 外框']],
hint:'把 <b>minArea</b> 改成 <b>60</b> 也框出行人；把膨脹核心改成 <b>3</b>，一台車可能被切成好幾塊。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(300, 16, true);
const mask = new cv.Mat(), hier = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k9 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9));
const minArea = 400;
onStop(() => [fgbg, mask, hier, k3, k9].forEach(m => m.delete()));

onFrame(() => {
  const src = cv.imread(input);
  fgbg.apply(src, mask, -1);
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);   // 陰影 127 → 0
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);
  cv.dilate(mask, mask, k9);

  const contours = new cv.MatVector();
  cv.findContours(mask, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  let n = 0;
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    if (cv.contourArea(c) > minArea) {
      const r = cv.boundingRect(c);
      cv.rectangle(src, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height),
                   new cv.Scalar(0, 255, 140, 255), 2);
      n++;
    }
    c.delete();
  }
  contours.delete();
  cv.imshow(output, src);
  stat('移動物體：' + n + ' 個');
  src.delete();
});`},
{id:'count',part:'A',t:'編號追蹤與越線計數',p:'偵測框每一格都是新的，要知道「哪個框是上一格的哪台車」，最簡單的方法是比對中心點：每個新偵測配給距離最近、而且夠近的舊目標，配不到就給新編號，太久沒出現就刪除。目標中心跨過計數線時記一次方向。',
api:[['tracks','{ id, x, y, miss } 目標清單'],['最近鄰配對','距離 < maxDist 才算同一個'],['越線','上一格在線左、這一格在線右 → 往右 +1，每個編號只算一次']],
hint:'把計數線 <b>LINE_X</b> 移到 <b>120</b>；把 <b>maxDist</b> 降到 <b>10</b>，編號會頻繁跳號。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(300, 16, true);
const mask = new cv.Mat(), hier = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k9 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9));
onStop(() => [fgbg, mask, hier, k3, k9].forEach(m => m.delete()));

const LINE_X = 240, maxDist = 40;
let tracks = [], nextId = 1, toRight = 0, toLeft = 0;

onFrame(() => {
  const src = cv.imread(input);
  fgbg.apply(src, mask, -1);
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);
  cv.dilate(mask, mask, k9);
  const contours = new cv.MatVector();
  cv.findContours(mask, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  // 1. 這一格的偵測中心點
  const dets = [];
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    if (cv.contourArea(c) > 400) {
      const r = cv.boundingRect(c);
      dets.push({ x: r.x + r.width / 2, y: r.y + r.height / 2, r });
    }
    c.delete();
  }
  contours.delete();

  // 2. 最近鄰配對
  tracks.forEach(t => t.miss++);
  for (const d of dets) {
    let best = null, bestD = maxDist;
    for (const t of tracks) {
      const dd = Math.hypot(t.x - d.x, t.y - d.y);
      if (t.miss > 0 && dd < bestD) { best = t; bestD = dd; }
    }
    if (!best) { best = { id: nextId++, x: d.x, y: d.y, miss: 0 }; tracks.push(best); }
    // 3. 越線判斷
    if (!best.counted && best.x < LINE_X && d.x >= LINE_X) { toRight++; best.counted = true; log('#' + best.id + ' 往右通過'); }
    if (!best.counted && best.x >= LINE_X && d.x < LINE_X) { toLeft++; best.counted = true; log('#' + best.id + ' 往左通過'); }
    Object.assign(best, { x: d.x, y: d.y, miss: 0 });
    const r = d.r;
    cv.rectangle(src, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height),
                 new cv.Scalar(0, 255, 140, 255), 2);
    cv.putText(src, '#' + best.id, new cv.Point(r.x, r.y - 4), cv.FONT_HERSHEY_SIMPLEX, 0.5,
               new cv.Scalar(255, 255, 255, 255), 1);
  }
  tracks = tracks.filter(t => t.miss < 10);   // 10 格沒出現就刪除

  cv.line(src, new cv.Point(LINE_X, 0), new cv.Point(LINE_X, src.rows), new cv.Scalar(255, 210, 63, 255), 2);
  cv.imshow(output, src);
  stat('往右 ' + toRight + '，往左 ' + toLeft + '，目前追蹤 ' + tracks.length + ' 個');
  src.delete();
});`},
{id:'lk',part:'B',t:'稀疏光流 Lucas-Kanade',p:'先用 <code>goodFeaturesToTrack</code> 挑出容易追蹤的角點，再用 <code>calcOpticalFlowPyrLK</code> 在下一格找出它們的新位置。金字塔（pyramid）讓它能處理較大的位移。只在移動區域挑角點，軌跡就只會出現在車和行人身上；每隔一段時間重新挑點，補上離開畫面的點。',
api:[['cv.goodFeaturesToTrack(gray, pts, max, quality, minDist, mask)','挑角點'],['cv.calcOpticalFlowPyrLK(prev, next, p0, p1, st, err, win, level, crit)','追蹤點'],['st.data[i]','1 表示追蹤成功']],
hint:'把 <b>useMotionMask</b> 改成 <b>false</b>，靜止的建築角點也會被追蹤（沒有軌跡）；把軌跡淡出 <b>0.92</b> 改成 <b>0.99</b> 留下更長的尾巴。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(300, 16, false);
const gray = new cv.Mat(), prevGray = new cv.Mat(), fg = new cv.Mat();
const trails = new cv.Mat(input.height, input.width, cv.CV_8UC4, new cv.Scalar(0, 0, 0, 0));
const winSize = new cv.Size(15, 15);
const crit = new cv.TermCriteria(cv.TERM_CRITERIA_EPS | cv.TERM_CRITERIA_COUNT, 10, 0.03);
const useMotionMask = true;
let p0 = null, frame = 0;
onStop(() => { [fgbg, gray, prevGray, fg, trails].forEach(m => m.delete()); if (p0) p0.delete(); });

onFrame(() => {
  const src = cv.imread(input);
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  fgbg.apply(src, fg, -1);
  frame++;

  // 每 15 格（或點太少時）重新挑角點
  if (frame > 20 && (!p0 || p0.rows < 15 || frame % 15 === 0)) {
    if (p0) p0.delete();
    p0 = new cv.Mat();
    cv.goodFeaturesToTrack(gray, p0, 120, 0.05, 6, useMotionMask ? fg : new cv.Mat(), 5);
  }

  if (p0 && p0.rows > 0 && !prevGray.empty()) {
    const p1 = new cv.Mat(), st = new cv.Mat(), err = new cv.Mat();
    cv.calcOpticalFlowPyrLK(prevGray, gray, p0, p1, st, err, winSize, 2, crit);
    const keep = [];
    for (let i = 0; i < st.rows; i++) {
      if (st.data[i] !== 1) continue;
      const a = new cv.Point(p0.data32F[i * 2], p0.data32F[i * 2 + 1]);
      const b = new cv.Point(p1.data32F[i * 2], p1.data32F[i * 2 + 1]);
      cv.line(trails, a, b, new cv.Scalar(255, 210, 63, 255), 2);
      cv.circle(src, b, 3, new cv.Scalar(255, 61, 127, 255), -1);
      keep.push(b.x, b.y);
    }
    p0.delete();
    p0 = cv.matFromArray(keep.length / 2, 1, cv.CV_32FC2, keep);
    [p1, st, err].forEach(m => m.delete());
  }

  trails.convertTo(trails, -1, 0.92, 0);   // 軌跡逐漸淡出
  cv.add(src, trails, src);
  cv.imshow(output, src);
  stat('追蹤中的點：' + (p0 ? p0.rows : 0));
  gray.copyTo(prevGray);
  src.delete();
});`},
{id:'farneback',part:'B',t:'稠密光流 Farnebäck',p:'Farnebäck 為每個像素估計一個位移向量 (dx, dy)。轉成極座標後，方向對應到色相、速度對應到亮度：往右的車和往左的車會是相反的顏色。運算量大，這裡先縮小一半再計算。',
api:[['cv.calcOpticalFlowFarneback(prev, next, flow, 0.5, 3, 15, 3, 5, 1.2, 0)','稠密光流，flow 為 CV_32FC2'],['cv.cartToPolar(fx, fy, mag, ang, true)','向量 → 長度與角度'],['cv.COLOR_HSV2RGB','色相 = 方向']],
hint:'把視窗大小 <b>15</b> 改成 <b>5</b>，結果更細但更雜；把 <b>scale</b> 改成 <b>1</b> 以全解析度計算，觀察變慢多少。',
code:`const scale = 0.5;
const small = new cv.Mat(), gray = new cv.Mat(), prev = new cv.Mat(), flow = new cv.Mat();
const mag = new cv.Mat(), ang = new cv.Mat(), hsv = new cv.Mat(), rgb = new cv.Mat();
onStop(() => [small, gray, prev, flow, mag, ang, hsv, rgb].forEach(m => m.delete()));

onFrame(() => {
  const src = cv.imread(input);
  cv.resize(src, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
  cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
  if (prev.empty()) { gray.copyTo(prev); src.delete(); return; }

  const t0 = performance.now();
  cv.calcOpticalFlowFarneback(prev, gray, flow, 0.5, 3, 15, 3, 5, 1.2, 0);
  const ms = performance.now() - t0;

  // 拆成 dx、dy，轉成長度與角度（度）
  const xy = new cv.MatVector();
  cv.split(flow, xy);
  const fx = xy.get(0), fy = xy.get(1);
  cv.cartToPolar(fx, fy, mag, ang, true);

  // H = 角度 / 2，S = 255，V = 速度（放大後截斷）
  const h = new cv.Mat(), s = new cv.Mat(gray.rows, gray.cols, cv.CV_8U, new cv.Scalar(255)), v = new cv.Mat();
  ang.convertTo(h, cv.CV_8U, 0.5, 0);
  mag.convertTo(v, cv.CV_8U, 40, 0);
  const ch = new cv.MatVector();
  ch.push_back(h); ch.push_back(s); ch.push_back(v);
  cv.merge(ch, hsv);
  cv.cvtColor(hsv, rgb, cv.COLOR_HSV2RGB);
  cv.resize(rgb, rgb, new cv.Size(src.cols, src.rows), 0, 0, cv.INTER_LINEAR);
  cv.imshow(output, rgb);

  const mm = cv.minMaxLoc(mag);
  stat('光流 ' + ms.toFixed(0) + ' ms，最大速度 ' + (mm.maxVal / scale).toFixed(1) + ' px/格');
  [xy, fx, fy, h, s, v, ch, src].forEach(m => m.delete());
  gray.copyTo(prev);
});`},
{id:'camshift',part:'C',t:'CamShift 顏色追蹤',p:'先在第一格框出目標，算出框內的色相直方圖（只計入夠鮮豔的像素）。之後每一格做「反向投影」：每個像素有多像目標的顏色。MeanShift 把框移向機率最高的地方，CamShift 再調整框的大小與旋轉。目標離開畫面時，反向投影幾乎全黑，這時改成等待，它再出現時從全畫面重新找。',
api:[['cv.calcHist(images, [0], mask, hist, [180], [0, 180])','色相直方圖'],['cv.calcBackProject','逐像素相似度'],['cv.CamShift(prob, window, crit)','回傳 [旋轉框, 新視窗]'],['cv.meanShift','只移動、不縮放']],
hint:'在輸出畫面上<b>拖曳框選</b>別的物體（例如藍車或黃車），重新執行就會改追它；把 <b>cv.CamShift</b> 換成 <b>cv.meanShift</b> 比較差異。',
code:`// roi：在輸出畫面上拖曳框選的區域；沒有框選時，範例街景預設是紅車
let win = new cv.Rect(roi.x, roi.y, roi.width, roi.height);
const crit = new cv.TermCriteria(cv.TERM_CRITERIA_EPS | cv.TERM_CRITERIA_COUNT, 10, 1);
const hsv = new cv.Mat(), mask = new cv.Mat(), hist = new cv.Mat(), prob = new cv.Mat();
let ready = false, lost = 0;
onStop(() => [hsv, mask, hist, prob].forEach(m => m.delete()));

function toHSV(src) {
  const rgb = new cv.Mat();
  cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
  cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
  rgb.delete();
  // 只算夠鮮豔、夠亮的像素：灰色馬路、深色車窗都不列入
  const lo = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 80, 60, 0]);
  const hi = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 255, 255, 0]);
  cv.inRange(hsv, lo, hi, mask);
  lo.delete(); hi.delete();
}

onFrame(() => {
  const src = cv.imread(input);
  toHSV(src);
  if (!ready) {   // 第一格：建立目標的色相直方圖
    const roiHsv = hsv.roi(win), roiMask = mask.roi(win), v = new cv.MatVector();
    v.push_back(roiHsv);
    cv.calcHist(v, [0], roiMask, hist, [180], [0, 180]);
    cv.normalize(hist, hist, 0, 255, cv.NORM_MINMAX);
    [roiHsv, roiMask, v].forEach(m => m.delete());
    ready = true;
    log('已建立目標色相直方圖');
  }
  const hue = new cv.MatVector();
  hue.push_back(hsv);
  cv.calcBackProject(hue, [0], hist, prob, [0, 180], 1);
  hue.delete();
  cv.bitwise_and(prob, mask, prob);
  cv.threshold(prob, prob, 40, 255, cv.THRESH_TOZERO);   // 去掉相似度太低的像素

  // 整個畫面幾乎沒有目標顏色 → 目標不在畫面裡
  if (cv.countNonZero(prob) < 300) {
    if (!lost++) log('目標離開畫面，等待它再出現…');
    win = new cv.Rect(0, 0, src.cols, src.rows);
    stat('找不到目標');
  } else {
    if (lost) { log('重新找到目標'); lost = 0; }
    const [box, next] = cv.CamShift(prob, win, crit);
    win = next.width * next.height < 150 ? new cv.Rect(0, 0, src.cols, src.rows) : next;
    const pts = cv.rotatedRectPoints(box);
    for (let i = 0; i < 4; i++) {
      cv.line(src, pts[i], pts[(i + 1) % 4], new cv.Scalar(0, 255, 140, 255), 3);
    }
    stat('中心 (' + Math.round(box.center.x) + ', ' + Math.round(box.center.y) + ')，框 ' +
         Math.round(box.size.width) + ' × ' + Math.round(box.size.height) + '，角度 ' + box.angle.toFixed(0) + '°');
  }
  cv.imshow(output, src);
  src.delete();
});`}
];
if(typeof module!=='undefined')module.exports={STEPS,PARTS,drawScene,defaultRoi,SW,SH,CARS,carX};
