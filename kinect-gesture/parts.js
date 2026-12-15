/* ---------- sample video: a person in a room, drawn with OpenCV (the steps only ever see the pixels) ---------- */
const SW=480,SH=360,FOC=353,CX0=240,CY0=190;
const V=(x,y,z)=>({x,y,z}),add=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z),sub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z),mul=(a,k)=>V(a.x*k,a.y*k,a.z*k),
  dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,len=a=>Math.sqrt(dot(a,a)),nrm=a=>{const l=len(a)||1;return mul(a,1/l)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=u=>u*u*(3-2*u),lerpV=(a,b,u)=>add(a,mul(sub(b,a),u));
function ik(S,T,a,b,pole){
  const d=sub(T,S),dist=clamp(len(d),Math.abs(a-b)+1e-3,a+b-1e-3),n=nrm(d),T2=add(S,mul(n,dist));
  const c=(a*a+dist*dist-b*b)/(2*a*dist),s=Math.sqrt(Math.max(0,1-c*c));
  let m=sub(pole,mul(n,dot(pole,n)));m=len(m)<1e-6?V(0,0,-1):nrm(m);
  return [add(S,add(mul(n,a*c),mul(m,a*s))),T2];
}
function pose(p){
  const z0=2.2,ox=p.ox||0,dy=p.dy||0,back=dy<0?-dy*.5:0,J={};
  J.hip=V(ox,dy,z0+back);J.chest=V(ox,dy+.5,z0+back);J.head=V(ox,dy+.68,z0+back);
  [['R',1,p.rh],['L',-1,p.lh]].forEach(([s,sg,rel])=>{
    const S=V(ox+sg*.19,dy+.48,z0+back),T=add(S,rel),k=clamp((T.y-S.y+.3)/.5,0,1);
    const [E,H]=ik(S,T,.33,.31,add(S,V(sg*(.3+.7*k),-1+.7*k,.3)));
    J['sh'+s]=S;J['el'+s]=E;J['ha'+s]=H;
    const Hp=V(ox+sg*.1,dy-.02,z0+back),A=V(ox+sg*.13,-.86+(p.lift||0),z0);
    J['hp'+s]=Hp;J['kn'+s]=ik(Hp,A,.44,.43,add(Hp,V(sg*.2,0,-1)))[0];J['an'+s]=A;
  });
  return J;
}
const proj=p=>({x:CX0+FOC*p.x/p.z,y:CY0-FOC*p.y/p.z});
/* hand target that lands on pixel (u, v) at depth z, relative to the right or left shoulder */
const toRel=(u,v,z,sg)=>V((u-CX0)*z/FOC-sg*.19,(CY0-v)*z/FOC-.48,z-2.2);
const REST_R=V(.05,-.55,.03),REST_L=V(-.05,-.55,.03),UP_R=V(-.02,.47,-.02),TR=V(.66,.02,0),TL=V(-.66,.02,0),SQ_R=V(-.02,-.12,-.45),SQ_L=V(.02,-.12,-.45);
const BTN_R=toRel(345,40,2.15,1),BTN_L=toRel(135,40,2.15,-1),GA=toRel(290,75,2.0,1),GB=toRel(345,140,2.0,1);
const KEYS={
  ox:[[0,-1.9],[1.5,-1.9],[3,0],[28,0],[29.5,1.9],[30,1.9]],
  rh:[[0,REST_R],[4,REST_R],[5,UP_R],[6,UP_R],[7,REST_R],[7.8,BTN_R],[9.5,BTN_R],[10.3,REST_R],[14.0,REST_R],[14.6,V(.05,0,-.30)],[15.3,V(.30,0,-.30)],[15.7,V(-.32,0,-.30)],[16.4,REST_R],
      [17.1,GA],[18.8,GA],[19.6,GB],[21.4,GB],[22.2,REST_R],[23,TR],[24,TR],[24.6,REST_R],[25.1,SQ_R],[25.8,SQ_R],[26.4,REST_R],[30,REST_R]],
  lh:[[0,REST_L],[10.5,REST_L],[11.4,BTN_L],[13,BTN_L],[14,REST_L],[22.2,REST_L],[23,TL],[24,TL],[24.6,REST_L],[25.1,SQ_L],[25.8,SQ_L],[26.4,REST_L],[30,REST_L]],
  dy:[[0,0],[24.6,0],[25.4,-.36],[25.8,-.36],[26.4,0],[30,0]]};
const LABELS=[[0,'空房間（背景學習）'],[1.5,'走進畫面'],[3,'站立'],[4,'舉左手'],[7,'在右上按鈕揮手'],[10.3,'在左上按鈕揮手'],[14,'向左滑動'],[16.4,'左手停在「開始」'],[18.8,'左手在「下一頁」往前推'],[22.2,'T 字'],[24.6,'深蹲'],[26.6,'跳兩下'],[28,'走出畫面']];
const LOOP=30;
function track(keys,t,vec){let i=keys.length-1;while(i>0&&keys[i][0]>t)i--;const a=keys[i],b=keys[Math.min(i+1,keys.length-1)];
  const u=b[0]>a[0]?smooth(clamp((t-a[0])/(b[0]-a[0]),0,1)):0;return vec?lerpV(a[1],b[1],u):a[1]+(b[1]-a[1])*u}
const bump=(t,a,b)=>t>=a&&t<=b?Math.sin(Math.PI*(t-a)/(b-a)):0;
function scriptAt(T){
  const t=((T%LOOP)+LOOP)%LOOP,rh=track(KEYS.rh,t,true),lh=track(KEYS.lh,t,true);
  if(t>=7.8&&t<9.5)rh.x+=.13*Math.sin(2*Math.PI*2*(t-7.8));
  if(t>=11.4&&t<13)lh.x+=.13*Math.sin(2*Math.PI*2*(t-11.4));
  rh.z-=.42*bump(t,20,20.7);
  const j=.2*(bump(t,26.6,27.2)+bump(t,27.4,28));
  let label='';for(const [k,l] of LABELS)if(t>=k)label=l;
  return {J:pose({ox:track(KEYS.ox,t,false),rh,lh,dy:track(KEYS.dy,t,false)+j,lift:j}),label};
}
let seed=99;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function drawRoom(cv,m){
  const S=(r,g,b)=>new cv.Scalar(r,g,b,255),P=(x,y)=>new cv.Point(Math.round(x),Math.round(y)),R=(a,b,c,d,col)=>cv.rectangle(m,P(a,b),P(c,d),col,-1);
  m.setTo(S(222,214,198));
  R(0,262,480,360,S(150,112,82));for(let y=272;y<360;y+=18)cv.line(m,P(0,y),P(480,y),S(128,94,68),2);
  for(let x=30;x<480;x+=90)cv.line(m,P(x,262),P(x-30,360),S(136,100,72),1);
  R(0,254,480,262,S(244,240,232));
  R(24,40,124,170,S(250,250,248));R(30,46,118,164,S(170,206,236));cv.line(m,P(74,46),P(74,164),S(250,250,248),4);cv.line(m,P(30,105),P(118,105),S(250,250,248),4);
  R(368,120,452,186,S(90,70,60));R(374,126,446,180,S(236,204,150));cv.circle(m,P(410,153),16,S(214,120,72),-1);
  R(380,206,470,254,S(120,96,80));R(386,212,464,226,S(140,114,96));
}
function drawPerson(cv,m,J){
  const S=(r,g,b)=>new cv.Scalar(r,g,b,255),P=p=>{const q=proj(p);return new cv.Point(Math.round(q.x),Math.round(q.y))},w=(m_,z)=>Math.max(1,Math.round(FOC*m_/z));
  const limb=(a,b,width,col)=>cv.line(m,P(a),P(b),col,w(width,(a.z+b.z)/2),cv.LINE_AA);
  const skin=S(226,172,140),shirt=S(46,92,196),pants=S(52,60,78),shoe=S(30,30,34);
  const fz=(J.anL.z+J.anR.z)/2,fy=Math.min(J.anL.y,J.anR.y);
  cv.ellipse(m,P(V(J.hip.x,-.9,fz)),new cv.Size(w(.36,fz),w(.06,fz)),0,0,360,S(120,88,62),-1);
  for(const s of ['L','R']){limb(J['hp'+s],J['kn'+s],.17,pants);limb(J['kn'+s],J['an'+s],.14,pants);limb(J['an'+s],add(J['an'+s],V(0,-.04,-.1)),.11,shoe)}
  const pts=[P(add(J.shL,V(-.03,.02,0))),P(add(J.shR,V(.03,.02,0))),P(add(J.hpR,V(.06,0,0))),P(add(J.hpL,V(-.06,0,0)))];
  const mv=cv.matFromArray(4,1,cv.CV_32SC2,pts.flatMap(p=>[p.x,p.y])),vv=new cv.MatVector();vv.push_back(mv);cv.fillPoly(m,vv,shirt);mv.delete();vv.delete();
  limb(J.chest,add(J.head,V(0,-.12,0)),.12,skin);
  for(const s of ['L','R']){limb(J['sh'+s],J['el'+s],.12,shirt);limb(J['el'+s],J['ha'+s],.09,skin)}
  cv.circle(m,P(J.haL),w(.06,J.haL.z),skin,-1,cv.LINE_AA);
  cv.circle(m,P(J.haR),w(.065,J.haR.z),skin,-1,cv.LINE_AA);
  cv.circle(m,P(J.head),w(.11,J.head.z),skin,-1,cv.LINE_AA);
  cv.ellipse(m,P(add(J.head,V(0,.04,0))),new cv.Size(w(.115,J.head.z),w(.08,J.head.z)),0,180,360,S(48,36,30),-1,cv.LINE_AA);
}
function renderFrame(cv,m,T){
  drawRoom(cv,m);const s=scriptAt(T);drawPerson(cv,m,s.J);
  const d=Math.round(5*Math.sin(T*.5)),nz=new cv.Mat(SH,SW,cv.CV_8UC4),off=new cv.Mat(SH,SW,cv.CV_8UC4,new cv.Scalar(10-d,10-d,10-d,0)),
    mu=cv.matFromArray(4,1,cv.CV_64F,[10,10,10,0]),sd=cv.matFromArray(4,1,cv.CV_64F,[3,3,3,0]);
  cv.randn(nz,mu,sd);cv.add(m,nz,m);cv.subtract(m,off,m);[nz,off,mu,sd].forEach(x=>x.delete());
  return s.label;
}

/* ---------- steps ---------- */
const PARTS={
A:['取得人體剪影','A 部分','Kinect 用深度感測器把人和背景分開；只有一般攝影機時，最直接的替代品是背景相減：先學會「沒有人的房間」長什麼樣子，之後和背景不同的地方就是人。所有後續辨識都建立在這張剪影上。'],
B:['從剪影辨識身體動作','B 部分','沒有骨架，就用剪影的幾何量：外接框的高度、寬度、最高點、底邊和重心。先在使用者站好時記下基準值，之後跟基準比較，就能判斷舉手、T 字、蹲下、跳躍；再用影格差分追蹤手的移動，辨識揮手與滑動。'],
D:['小遊戲：用身體碰觸泡泡','D 部分','把前面的東西組起來，就是體感遊戲最常見的玩法：介面上有幾個目標，玩家用手、頭或身體任何部位去碰。判斷「碰到」的方法是看剪影和按鈕的重疊比例，比只看有沒有動作更接近真正的觸碰。'],
C:['虛擬按鈕觸發','C 部分','兩種在一般攝影機上很實用的虛擬按鈕：一種只看「這個區域裡有沒有動作」，像體感遊戲在畫面角落揮手就能按；另一種不需要任何標記：從剪影和膚色找出手當游標，用停留或往前推來按下。']};
const HAND_SRC=`// 空手的手部偵測器：剪影 ∩ 膚色 → 認出臉 → 推算畫面右側的肩膀 → 離肩膀最遠的膚色點就是游標手
function createHandTracker(cv) {
  const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
  const sil = new cv.Mat(), raw = new cv.Mat(), rgb = new cv.Mat(), ycc = new cv.Mat(), skin = new cv.Mat();
  const hier = new cv.Mat(), dist = new cv.Mat(), roiMask = new cv.Mat();
  const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
  let low = null, high = null, frames = 0, face = null, faceW = 0;

  // 找出遮罩中的區塊：面積、重心、外框與輪廓點
  function blobs(mask, minArea) {
    const cs = new cv.MatVector(), out = [];
    cv.findContours(mask, cs, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);
    for (let i = 0; i < cs.size(); i++) {
      const c = cs.get(i), area = cv.contourArea(c);
      if (area >= minArea) {
        const M = cv.moments(c), r = cv.boundingRect(c);
        out.push({ area, x: M.m10 / M.m00, y: M.m01 / M.m00, r, pts: Array.from(c.data32S) });
      }
      c.delete();
    }
    cs.delete();
    return out;
  }

  function update(src) {
    // 1. 剪影（和第 1 步相同：學 40 格背景後凍結）
    fgbg.apply(src, sil, frames++ < 40 ? -1 : 0);
    cv.threshold(sil, sil, 200, 255, cv.THRESH_BINARY);
    cv.morphologyEx(sil, sil, cv.MORPH_OPEN, k3);
    sil.copyTo(raw);   // 補洞前的剪影：雙腳之間的地板不會被補進來
    cv.morphologyEx(sil, sil, cv.MORPH_CLOSE, k15);
    if (frames <= 40) return { learning: true };

    // 2. 膚色，而且只保留剪影裡面的：背景的木頭、米色牆不會被當成皮膚
    //    用補洞前的剪影，否則雙腳之間的木地板會被補進剪影、又剛好是膚色
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, ycc, cv.COLOR_RGB2YCrCb);
    if (!low) {
      low = new cv.Mat(ycc.rows, ycc.cols, ycc.type(), [0, 133, 77, 0]);
      high = new cv.Mat(ycc.rows, ycc.cols, ycc.type(), [255, 173, 127, 0]);
    }
    cv.inRange(ycc, low, high, skin);
    cv.bitwise_and(skin, raw, skin);
    cv.morphologyEx(skin, skin, cv.MORPH_OPEN, k3);
    const list = blobs(skin, 30);
    if (!list.length) { face = null; return { found: false }; }

    // 3. 臉：夠大、接近圓形的膚色區塊（舉起的前臂、水平的手臂都是細長的，不會被當成臉）
    //    有上一格的臉就選最近的，沒有就選最上面的
    const round = list.filter(b => b.area > 200 && b.r.width / b.r.height > 0.55 && b.r.width / b.r.height < 1.8);
    const dist2 = b => face ? Math.hypot(b.x - face.x, b.y - face.y) : b.y;
    let f = round.length ? round.reduce((a, b) => dist2(b) < dist2(a) ? b : a) : null;
    if (f && face && Math.hypot(f.x - face.x, f.y - face.y) > 3 * (faceW || 30)) f = null;
    if (f) {
      faceW = faceW ? faceW * 0.9 + f.r.width * 0.1 : f.r.width;
      face = { x: f.x, y: f.y, misses: 0 };
    } else if (face && ++face.misses < 15) {
      // 這一格沒看到圓形的臉（例如手擋到臉、和臉黏在一起），沿用上一格的位置
    } else { face = null; return { found: false }; }
    const fw = faceW;

    // 4. 推算畫面右側的肩膀（鏡像的攝影機畫面裡是你的右肩；範例影片的人面對鏡頭，是他的左肩）
    const shoulder = { x: face.x + 0.85 * fw, y: face.y + 0.95 * fw };

    // 5. 其他膚色區塊中，離肩膀最遠、且不在畫面左半身的點就是游標手
    //    腰部以下不算（手不會在那裡當游標；也排除穿短褲時的腿）
    const waist = shoulder.y + 3.5 * fw;
    let best = null, bestD = 0;
    for (const b of list) {
      if (b === f || Math.hypot(b.x - face.x, b.y - face.y) < 0.3 * fw || b.x < face.x - 0.3 * fw || b.y > waist) continue;
      for (let i = 0; i < b.pts.length; i += 2) {
        if (b.pts[i + 1] > waist) continue;
        const d = Math.hypot(b.pts[i] - shoulder.x, b.pts[i + 1] - shoulder.y);
        if (d > bestD) { bestD = d; best = { x: b.pts[i], y: b.pts[i + 1], blob: b }; }
      }
    }
    let source = '膚色';
    if (!best) {
      // 備援：剪影上離肩膀最遠的點（手伸出身體外側時有效）
      const sb = blobs(sil, 3000);
      for (const b of sb) for (let i = 0; i < b.pts.length; i += 2) {
        const x = b.pts[i], y = b.pts[i + 1], d = Math.hypot(x - shoulder.x, y - shoulder.y);
        if (x > shoulder.x && y < shoulder.y + 2 * fw && d > bestD) { bestD = d; best = { x, y }; }
      }
      source = '剪影';
      if (!best) return { found: false, face, fw, shoulder, sil, skin };
    }

    // 6. 手心：最遠點附近 0.6 個臉寬內的輪廓點平均，比單一點穩定
    let hx = best.x, hy = best.y;
    if (best.blob) {
      let sx = 0, sy = 0, n = 0;
      const pts = best.blob.pts;
      for (let i = 0; i < pts.length; i += 2) {
        if (Math.hypot(pts[i] - best.x, pts[i + 1] - best.y) < 0.6 * fw) { sx += pts[i]; sy += pts[i + 1]; n++; }
      }
      hx = sx / n; hy = sy / n;
    }

    // 7. 手掌大小：手附近的膚色區域做距離轉換，最大值 = 手掌內切圓半徑（往前推時會變大）
    const R = Math.round(fw * 0.9);
    const rx = Math.max(0, Math.round(hx - R)), ry = Math.max(0, Math.round(hy - R));
    const rect = new cv.Rect(rx, ry, Math.min(2 * R, skin.cols - rx), Math.min(2 * R, skin.rows - ry));
    const part = skin.roi(rect);
    part.copyTo(roiMask);
    part.delete();
    cv.distanceTransform(roiMask, dist, cv.DIST_L2, 5);
    const palm = cv.minMaxLoc(dist).maxVal;

    return {
      found: true, x: hx, y: hy, palm, source, face, fw, shoulder, sil, skin,
      active: hy < shoulder.y + 1.6 * fw   // 手舉到胸口以上才啟用游標，垂手站著不會誤觸
    };
  }

  return {
    update,
    delete() { [fgbg, sil, raw, rgb, ycc, skin, hier, dist, roiMask, k3, k15, low, high].forEach(m => m && m.delete()); }
  };
}`;

const HAND_STEPS=[
{id:'hand',part:'C',t:'空手的手部游標',p:'不戴任何標記也能找到手，關鍵是把兩種方法合起來。<b>膚色</b>能在手放在身體前面時找到手，但很怕木頭家具和米色牆；<b>剪影</b>不會被背景騙，但手和身體重疊時就分不開。所以只在剪影裡面找膚色。接著認出臉（夠大、接近圓形的膚色區塊，並逐格追蹤），由臉的位置和大小推算畫面右側的肩膀，離肩膀最遠的膚色點就是游標手。用自己的攝影機（鏡像畫面）時這是你的右手；範例影片裡的人面對鏡頭，畫面右側是他的<b>左手</b>。找不到膚色時，退回用剪影上的最遠點。',
api:[['cv.bitwise_and(skin, raw, skin)','膚色 ∩ 剪影'],['臉','接近圓形的大膚色區塊，逐格追蹤'],['肩膀','臉 + (0.85, 0.95) × 臉寬'],['cv.distanceTransform','手掌內切圓半徑，第 8 步用']],
hint:'把 <b>cv.bitwise_and(skin, raw, skin)</b> 那一行註解掉，木地板的顏色剛好在膚色範圍裡，看看會發生什麼事；把 <b>0.85</b> 改成 <b>0</b>，肩膀估在臉正下方，會發生什麼事？',
code:HAND_SRC+`

// ---- 以下是這一步的畫面：膚色（黃）、臉、肩膀、手 ----
const tracker = createHandTracker(cv);
const tint = new cv.Mat();
onStop(() => { tracker.delete(); tint.delete(); });
let cur = null;

onFrame(() => {
  const src = cv.imread(input);
  const h = tracker.update(src);
  if (h.skin) {   // 膚色像素塗成黃色
    src.copyTo(tint);
    tint.setTo(new cv.Scalar(255, 210, 63, 255), h.skin);
    cv.addWeighted(tint, 0.5, src, 0.5, 0, src);
  }
  if (h.face) {
    cv.circle(src, new cv.Point(h.face.x, h.face.y), Math.round(h.fw * 0.6), new cv.Scalar(90, 200, 255, 255), 2);
    cv.circle(src, new cv.Point(h.shoulder.x, h.shoulder.y), 5, new cv.Scalar(90, 200, 255, 255), -1);
  }
  if (h.found) {
    cur = cur ? { x: cur.x + (h.x - cur.x) * 0.5, y: cur.y + (h.y - cur.y) * 0.5 } : { x: h.x, y: h.y };
    cv.line(src, new cv.Point(h.shoulder.x, h.shoulder.y), new cv.Point(cur.x, cur.y), new cv.Scalar(255, 255, 255, 255), 1);
    cv.circle(src, new cv.Point(cur.x, cur.y), 14, h.active ? new cv.Scalar(0, 255, 140, 255) : new cv.Scalar(120, 120, 120, 255), 3);
  }
  cv.imshow(output, src);
  stat(h.learning ? '學習背景中…' : h.found
    ? '手 (' + Math.round(cur.x) + ', ' + Math.round(cur.y) + ')，來源：' + h.source + '，手掌半徑 ' + h.palm.toFixed(1) + ' px，' + (h.active ? '游標啟用' : '手放下，停用')
    : '找不到手');
  src.delete();
});`},
{id:'dwell',part:'C',t:'空手停留觸發',p:'有了手的位置，停留觸發就和一般游標一樣：手停在按鈕上，圓環慢慢填滿，滿 1.2 秒觸發；觸發後要移開再進入才能再按。<code>createHandTracker</code> 就是第 6 步的偵測器，本頁直接提供給這一步使用。手放下（低於胸口）時游標停用，避免垂手站著時誤觸。',
api:[['createHandTracker(cv)','第 6 步的偵測器'],['h.active','手舉到胸口以上'],['DWELL','停留秒數']],
hint:'把 <b>DWELL</b> 改成 <b>0.5</b>；把按鈕半徑 <b>34</b> 改成 <b>20</b>，看看需要多準。',
code:`const BUTTONS = [
  { label: 'START', x: 290, y: 75, r: 34 },
  { label: 'NEXT',  x: 345, y: 140, r: 34 }
];
const DWELL = 1.2, SMOOTH = 0.5;
const tracker = createHandTracker(cv);   // 第 6 步的偵測器
onStop(() => tracker.delete());
let cur = null, hover = null, since = 0, armed = true, flash = { b: null, t: -9 };

onFrame((t) => {
  const src = cv.imread(input);
  const h = tracker.update(src);
  if (h.found) cur = cur ? { x: cur.x + (h.x - cur.x) * SMOOTH, y: cur.y + (h.y - cur.y) * SMOOTH } : { x: h.x, y: h.y };

  const on = h.found && h.active ? BUTTONS.find(b => Math.hypot(cur.x - b.x, cur.y - b.y) < b.r) : null;
  if (on !== hover) { hover = on; since = t; armed = true; }
  const progress = hover && armed ? Math.min(1, (t - since) / DWELL) : 0;
  if (hover && armed && progress >= 1) { armed = false; flash = { b: hover, t }; log(t.toFixed(1) + ' 秒：停留觸發 ' + hover.label); }

  for (const b of BUTTONS) {
    const lit = flash.b === b && t - flash.t < 0.6;
    cv.circle(src, new cv.Point(b.x, b.y), b.r, lit ? new cv.Scalar(255, 61, 127, 255) : new cv.Scalar(4, 19, 11, 255), -1);
    if (b === hover && progress > 0) {
      cv.ellipse(src, new cv.Point(b.x, b.y), new cv.Size(b.r + 5, b.r + 5), -90, 0, 360 * progress, new cv.Scalar(255, 210, 63, 255), 5);
    }
    cv.putText(src, b.label, new cv.Point(b.x - 26, b.y + 6), cv.FONT_HERSHEY_SIMPLEX, 0.5, new cv.Scalar(255, 255, 255, 255), 1);
  }
  if (h.found) cv.circle(src, new cv.Point(cur.x, cur.y), 14, h.active ? new cv.Scalar(0, 255, 140, 255) : new cv.Scalar(120, 120, 120, 255), 3);
  cv.imshow(output, src);
  stat(h.learning ? '學習背景中…' : !h.found ? '找不到手' :
       (hover ? '停在 ' + hover.label + (armed ? ' ' + Math.round(progress * 100) + '%' : '（已觸發，移開後才能再按）') : h.active ? '游標啟用' : '手放下，游標停用'));
  src.delete();
});`},
{id:'push',part:'C',t:'空手往前推',p:'一般攝影機沒有深度，但手越靠近鏡頭看起來越大。直接看膚色面積不可靠：往前推時前臂在畫面上會變短，面積反而可能變小。改用手掌的<b>內切圓半徑</b>（距離轉換的最大值）：它只跟手掌本身的大小有關。拿目前半徑和最近 0.6 秒的最小值比較，放大超過 1.2 倍就是推；推的過程中鎖住游標，避免手往前時游標跟著偏移。',
api:[['h.palm','手掌內切圓半徑（px）'],['PUSH_RATIO','放大倍數門檻'],['lock','推的過程中凍結游標']],
hint:'把 <b>PUSH_RATIO</b> 改成 <b>1.1</b>（更敏感，手轉個角度也可能誤觸）；把 <b>lockUntil</b> 那一行刪掉，看推的時候游標漂移。',
code:`const BUTTONS = [
  { label: 'START', x: 290, y: 75, r: 34 },
  { label: 'NEXT',  x: 345, y: 140, r: 34 }
];
const PUSH_RATIO = 1.2, SMOOTH = 0.5;
const tracker = createHandTracker(cv);   // 第 6 步的偵測器
onStop(() => tracker.delete());
const palms = [];
let cur = null, lockUntil = 0, cool = 0, flash = { b: null, t: -9 }, ratio = 1;

onFrame((t) => {
  const src = cv.imread(input);
  const h = tracker.update(src);
  if (h.found && h.active) {
    palms.push({ t, r: h.palm });
    while (palms[0].t < t - 0.6) palms.shift();
    ratio = h.palm / Math.min(...palms.map(p => p.r));
    if (ratio > 1.08) lockUntil = t + 0.4;   // 開始變大 → 鎖住游標
    if (t > lockUntil || !cur) cur = cur ? { x: cur.x + (h.x - cur.x) * SMOOTH, y: cur.y + (h.y - cur.y) * SMOOTH } : { x: h.x, y: h.y };
    const on = BUTTONS.find(b => Math.hypot(cur.x - b.x, cur.y - b.y) < b.r);
    if (on && ratio > PUSH_RATIO && t > cool) {
      cool = t + 1; flash = { b: on, t };
      log(t.toFixed(1) + ' 秒：推 ' + on.label + '（手掌放大 ' + ratio.toFixed(2) + ' 倍）');
    }
  } else { palms.length = 0; ratio = 1; }

  for (const b of BUTTONS) {
    const lit = flash.b === b && t - flash.t < 0.6;
    cv.circle(src, new cv.Point(b.x, b.y), lit ? b.r - 4 : b.r, lit ? new cv.Scalar(255, 61, 127, 255) : new cv.Scalar(4, 19, 11, 255), -1);
    cv.putText(src, b.label, new cv.Point(b.x - 26, b.y + 6), cv.FONT_HERSHEY_SIMPLEX, 0.5, new cv.Scalar(255, 255, 255, 255), 1);
  }
  // 放大倍數量表
  cv.rectangle(src, new cv.Point(16, src.rows - 30), new cv.Point(216, src.rows - 18), new cv.Scalar(4, 19, 11, 255), -1);
  cv.rectangle(src, new cv.Point(16, src.rows - 30), new cv.Point(16 + 200 * Math.min(1, (ratio - 1) / 0.5), src.rows - 18),
               ratio > PUSH_RATIO ? new cv.Scalar(255, 61, 127, 255) : new cv.Scalar(255, 210, 63, 255), -1);
  if (h.found && cur) cv.circle(src, new cv.Point(cur.x, cur.y), Math.max(6, Math.round(h.palm * 1.5)), new cv.Scalar(0, 255, 140, 255), 2);
  cv.imshow(output, src);
  stat(h.learning ? '學習背景中…' : h.found ? '手掌半徑 ' + h.palm.toFixed(1) + ' px，放大 ' + ratio.toFixed(2) + ' 倍' + (t < lockUntil ? '，游標鎖定' : '') : '找不到手');
  src.delete();
});`}
];

const STEPS=[
{id:'silhouette',part:'A',t:'背景相減取得剪影',p:'MOG2 前 40 格用自動學習率記住空房間，之後把學習率設成 0，完全凍結背景：即使學習率只有 0.0005，站著不動的人大約 7 秒後也會被當成背景而消失。代價是光線一變就會誤判，這時按「重新執行」重新學習背景。開啟陰影偵測後，腳下的影子會被標成 127，用閾值去掉，否則跳起來時影子還連在腳上。再用閉運算補起衣服顏色接近背景造成的破洞。使用攝影機或自己的影片時，開頭 2 秒請讓畫面裡沒有人。',
api:[['fgbg.apply(frame, mask, rate)','rate：-1 自動、0 不更新'],['detectShadows = true','陰影 = 127'],['cv.MORPH_CLOSE','補洞'],['cv.bitwise_and','用剪影挖出人']],
hint:'把學習率 <b>0</b> 改成 <b>0.0005</b>，人站著不動約 7 秒後就會消失；把閉運算核心 <b>15</b> 改成 <b>3</b> 看破洞。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
const mask = new cv.Mat(), dst = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
let frames = 0;
onStop(() => [fgbg, mask, dst, k3, k15].forEach(m => m.delete()));

onFrame(() => {
  const src = cv.imread(input);
  // 前 40 格學背景，之後凍結背景模型（rate = 0）
  const rate = frames < 40 ? -1 : 0;
  fgbg.apply(src, mask, rate);
  frames++;
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);   // 去掉陰影（127）
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);    // 去雜點
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k15);  // 補破洞

  // 剪影以外變暗，看得出切得準不準
  src.convertTo(dst, -1, 0.3, 0);
  src.copyTo(dst, mask);
  cv.imshow(output, dst);
  stat(frames < 40 ? '學習背景中… ' + frames + ' / 40' : '剪影像素：' + cv.countNonZero(mask));
  src.delete();
});`},
{id:'measure',part:'A',t:'剪影的幾何量',p:'取面積最大的輪廓當作人。外接框給出身高與張開的寬度；矩（moments）給出重心；凸包的最高點通常是頭或舉起的手。這幾個數字就是後面辨識的全部原料。',
api:[['cv.boundingRect(c)','外接框'],['cv.moments(c)','m10 / m00、m01 / m00 = 重心'],['cv.convexHull','凸包'],['最高點','凸包中 y 最小的點']],
hint:'把面積門檻 <b>3000</b> 改成 <b>300000</b>，就永遠找不到人；用 <b>cv.minAreaRect</b> 畫出旋轉外框試試。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
const mask = new cv.Mat(), hier = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
let frames = 0;
onStop(() => [fgbg, mask, hier, k3, k15].forEach(m => m.delete()));

onFrame(() => {
  const src = cv.imread(input);
  fgbg.apply(src, mask, frames++ < 40 ? -1 : 0);
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k15);

  const contours = new cv.MatVector();
  cv.findContours(mask, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  let best = -1, area = 3000;   // 太小的不算人
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i), a = cv.contourArea(c);
    if (a > area) { area = a; best = i; }
    c.delete();
  }
  if (best >= 0) {
    const c = contours.get(best), r = cv.boundingRect(c), M = cv.moments(c);
    const cx = M.m10 / M.m00, cy = M.m01 / M.m00;
    const hull = new cv.Mat(), hulls = new cv.MatVector();
    cv.convexHull(c, hull, false, true);
    hulls.push_back(hull);
    let top = 0;
    for (let i = 1; i < hull.rows; i++) if (hull.data32S[i * 2 + 1] < hull.data32S[top * 2 + 1]) top = i;
    const tx = hull.data32S[top * 2], ty = hull.data32S[top * 2 + 1];

    cv.drawContours(src, hulls, 0, new cv.Scalar(255, 210, 63, 255), 2);
    cv.rectangle(src, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height), new cv.Scalar(0, 200, 120, 255), 2);
    cv.circle(src, new cv.Point(cx, cy), 6, new cv.Scalar(255, 61, 127, 255), -1);
    cv.circle(src, new cv.Point(tx, ty), 6, new cv.Scalar(0, 160, 255, 255), -1);
    stat('高 ' + r.height + '，寬 ' + r.width + '，寬高比 ' + (r.width / r.height).toFixed(2) +
         '，重心 (' + Math.round(cx) + ', ' + Math.round(cy) + ')，最高點 (' + tx + ', ' + ty + ')');
    [c, hull, hulls].forEach(m => m.delete());
  } else stat('畫面中沒有人');
  contours.delete();
  cv.imshow(output, src);
  src.delete();
});`},
{id:'posture',part:'B',t:'姿勢：舉手、T 字、蹲下、跳躍',p:'人走進來、外框穩定 15 格後記下基準。之後：頭頂和腳底都比基準高 → <b>跳躍</b>（只有頭頂變高是舉手）；高度少於 80% → <b>蹲下</b>；寬度超過基準 2.2 倍 → <b>T 字</b>；最高點比頭頂基準高出 10% → <b>舉手</b>，最高點在重心哪一邊決定是哪隻手：用自己的攝影機時畫面是鏡像的（<code>mirrored</code> 為 true），畫面右邊是你的右手；範例影片裡的人面對鏡頭，畫面右邊是他的<b>左手</b>。人離開畫面就清掉基準，下一個人重新校正。',
api:[['base','站穩時的 { top, bottom, h, w }'],['HOLD','連續幾格才確認'],['mirrored','鏡像畫面：畫面右邊 = 右手；否則畫面右邊 = 左手']],
hint:'把 T 字門檻 <b>2.2</b> 改成 <b>1.3</b>，舉起單手也會被誤判；把 <b>HOLD</b> 改成 <b>1</b>。注意 <b>cv.putText</b> 只支援英文（Hershey 字型），中文標籤要在 <b>cv.imshow</b> 之後用 canvas 的 <b>fillText</b> 寫。',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
const mask = new cv.Mat(), hier = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
onStop(() => [fgbg, mask, hier, k3, k15].forEach(m => m.delete()));
const HOLD = 6;
let frames = 0, base = null, stable = 0, prev = null, missing = 0;
let candidate = '', count = 0, confirmed = '';

function biggest() {
  const cs = new cv.MatVector();
  cv.findContours(mask, cs, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  let best = null, area = 3000;
  for (let i = 0; i < cs.size(); i++) {
    const c = cs.get(i), a = cv.contourArea(c);
    if (a > area) {
      area = a;
      const r = cv.boundingRect(c), M = cv.moments(c);
      let tx = 0, ty = 1e9;   // 輪廓最高點
      for (let k = 0; k < c.rows; k++) if (c.data32S[k * 2 + 1] < ty) { ty = c.data32S[k * 2 + 1]; tx = c.data32S[k * 2]; }
      best = { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.y + r.height, cx: M.m10 / M.m00, tx, ty };
    }
    c.delete();
  }
  cs.delete();
  return best;
}

function classify(b) {
  if (b.bottom < base.bottom - 0.02 * base.h && b.y < base.top - 0.05 * base.h) return '跳躍';
  if (b.h < 0.8 * base.h) return '蹲下';
  if (b.w > 2.2 * base.w) return 'T 字';
  if (b.ty < base.top - 0.10 * base.h) {
    const screenRight = b.tx > b.cx;   // 舉起的手在畫面右邊
    return screenRight === mirrored ? '舉右手' : '舉左手';
  }
  return '站立';
}

onFrame(() => {
  const src = cv.imread(input);
  fgbg.apply(src, mask, frames++ < 40 ? -1 : 0);
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k15);
  const b = frames > 40 ? biggest() : null;
  const inside = b && b.x > 2 && b.x + b.w < src.cols - 2;   // 整個人都在畫面內

  if (!inside) { if (++missing > 15 && base) { base = null; log('人離開了，清除基準'); } }
  else {
    missing = 0;
    if (!base) {   // 校正：外框連續 20 格幾乎不變
      stable = prev && Math.abs(b.h - prev.h) < 6 && Math.abs(b.w - prev.w) < 10 ? stable + 1 : 0;
      if (stable >= 15) { base = { top: b.y, bottom: b.bottom, h: b.h, w: b.w }; log('已校正：身高 ' + b.h + ' px，寬 ' + b.w + ' px'); }
    } else {
      const now = classify(b);
      if (now === candidate) count++; else { candidate = now; count = 1; }
      if (count === HOLD && now !== confirmed) { confirmed = now; log('姿勢：' + now); }
    }
    prev = b;
    cv.rectangle(src, new cv.Point(b.x, b.y), new cv.Point(b.x + b.w, b.bottom), new cv.Scalar(0, 200, 120, 255), 2);
    cv.circle(src, new cv.Point(b.tx, b.ty), 6, new cv.Scalar(0, 160, 255, 255), -1);
  }
  if (base) {   // 基準頭頂線和地面線
    cv.line(src, new cv.Point(0, base.top), new cv.Point(src.cols, base.top), new cv.Scalar(255, 210, 63, 255), 1);
    cv.line(src, new cv.Point(0, base.bottom), new cv.Point(src.cols, base.bottom), new cv.Scalar(255, 210, 63, 255), 1);
  }
  cv.imshow(output, src);
  // cv.putText 只有英文字型，中文要在 imshow 之後用 canvas 的 fillText 寫
  const ctx = output.getContext('2d');
  ctx.font = 'bold 26px sans-serif';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'; ctx.fillStyle = '#ffffff';
  const label = base ? confirmed : '校正中…';
  ctx.strokeText(label, 12, 36); ctx.fillText(label, 12, 36);
  stat(base ? '目前：' + (confirmed || '…') : (frames <= 40 ? '學習背景中…' : '等待使用者站穩以校正…'));
  src.delete();
});`},
{id:'swipe',part:'B',t:'揮手與滑動：追蹤移動的手',p:'這一步不需要剪影：前後兩格相減，只看上半身高度（畫面上方 55%）的變化像素。變化的面積要「像一隻手」：太小是雜訊，太大是整個人在走動或跳躍。追蹤變化區域的重心 x：0.5 秒內水平移動超過畫面寬度 18%、垂直變化小於 6%、而且一路朝同一個方向，才是<b>滑動</b>（舉起或放下手臂時也有水平移動，靠這兩個條件排除）；手在肩膀以上（畫面上方 35%）、1.5 秒內在平均位置左右穿越 4 次以上是<b>揮手</b>。',
api:[['cv.absdiff','前後兩格相減'],['cv.moments(mask, true)','變化區域的重心與面積'],['MIN_AREA / MAX_AREA','「像一隻手」的面積範圍']],
hint:'把 <b>MAX_AREA</b> 改成 <b>100000</b>，人走進畫面時也會被當成滑動；把揮手的高度限制 <b>0.35</b> 改成 <b>0.55</b>，手在胸前移動也可能被當成揮手。',
code:`const gray = new cv.Mat(), prev = new cv.Mat(), diff = new cv.Mat();
const k5 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
onStop(() => [gray, prev, diff, k5].forEach(m => m.delete()));
const MIN_AREA = 150, MAX_AREA = 4000, WINDOW = 1.5;
const track = [];
let cool = 0, last = '';

onFrame((t) => {
  const src = cv.imread(input);
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
  if (prev.empty()) { gray.copyTo(prev); src.delete(); return; }
  cv.absdiff(gray, prev, diff);
  gray.copyTo(prev);
  cv.threshold(diff, diff, 25, 255, cv.THRESH_BINARY);
  cv.dilate(diff, diff, k5);
  const upper = diff.roi(new cv.Rect(0, 0, diff.cols, Math.round(diff.rows * 0.55)));
  const M = cv.moments(upper, true);   // m00 = 變化像素數
  upper.delete();

  const W = src.cols;
  if (M.m00 > MIN_AREA && M.m00 < MAX_AREA) {
    const x = M.m10 / M.m00, y = M.m01 / M.m00;
    // 一格跳太遠 = 換成另一個東西在動（例如左手停下、右手剛開始動），重新開始記錄
    const prevP = track[track.length - 1];
    if (prevP && Math.hypot(x - prevP.x, y - prevP.y) > 0.1 * W) track.length = 0;
    track.push({ t, x, y, high: y < src.rows * 0.35 });
    cv.circle(src, new cv.Point(x, y), 10, new cv.Scalar(255, 61, 127, 255), 3);
  }
  while (track.length && track[0].t < t - WINDOW) track.shift();

  if (t > cool && track.length > 5) {
    const recent = track.filter(p => p.t > t - 0.5);
    const dx = recent.length > 2 ? recent[recent.length - 1].x - recent[0].x : 0;
    const dy = recent.length > 2 ? Math.abs(recent[recent.length - 1].y - recent[0].y) : 0;
    // 真正的滑動是一路往同一個方向：至少 80% 的相鄰兩格都朝 dx 的方向移動
    let same = 0;
    for (let i = 1; i < recent.length; i++) if ((recent[i].x - recent[i - 1].x) * dx > 0) same++;
    const steady = recent.length > 3 && same >= 0.8 * (recent.length - 1);
    const mid = track.reduce((a, p) => a + p.x, 0) / track.length;
    let side = 0, crossings = 0;
    for (const p of track) {
      if (!p.high) { side = 0; crossings = 0; continue; }   // 揮手要一直在肩膀以上
      const now = p.x > mid + 8 ? 1 : p.x < mid - 8 ? -1 : side;
      if (side && now !== side) crossings++;
      side = now;
    }
    // 滑動方向用畫面上的方向（像手機滑頁）
    let ev = '';
    if (Math.abs(dx) > 0.18 * W && dy < 0.06 * src.rows && steady) ev = dx < 0 ? '向左滑動' : '向右滑動';
    else if (crossings >= 4) ev = '揮手';
    if (ev) { last = ev; cool = t + 1; track.length = 0; log(t.toFixed(1) + ' 秒：' + ev); }
  }

  for (let i = 1; i < track.length; i++) {
    cv.line(src, new cv.Point(track[i - 1].x, 24), new cv.Point(track[i].x, 24), new cv.Scalar(255, 210, 63, 255), 4);
  }
  cv.line(src, new cv.Point(0, Math.round(src.rows * 0.55)), new cv.Point(W, Math.round(src.rows * 0.55)), new cv.Scalar(120, 120, 120, 255), 1);
  cv.imshow(output, src);
  if (t < cool) {   // 中文用 canvas 寫（cv.putText 不支援中文）
    const ctx = output.getContext('2d');
    ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = '#ff3d7f';
    ctx.fillText(last, 12, 76);
  }
  stat(t < cool ? '偵測到：' + last : '變化面積 ' + Math.round(M.m00) + ' px');
  src.delete();
});`},
{id:'motionbtn',part:'C',t:'動作感應按鈕',p:'在畫面上方、比頭頂更高的位置放兩個按鈕（站著或走過時頭碰不到，要舉手才碰得到），計算每個按鈕範圍內的變化像素比例，再做「能量累積」：<code>energy = energy × 0.8 + 比例</code>。在按鈕上持續揮手，能量很快超過門檻；頭或身體只是經過，能量來不及累積。觸發後冷卻 1.5 秒。',
api:[['mask.roi(rect)','只看按鈕範圍'],['energy','有衰減的累積量'],['cv.addWeighted','半透明的按鈕']],
hint:'把衰減 <b>0.8</b> 改成 <b>0.95</b>（能量留得久，經過也會觸發）；把 <b>TRIGGER</b> 改成 <b>0.3</b>。皮膚和米色牆的亮度很接近，變化量比鮮豔的衣服小，所以門檻不能設太高。',
code:`const BUTTONS = [
  { label: 'LEFT',  rect: new cv.Rect(80, 6, 110, 50),  energy: 0, until: 0 },
  { label: 'RIGHT', rect: new cv.Rect(290, 6, 110, 50), energy: 0, until: 0 }
];
const TRIGGER = 0.45, DECAY = 0.8;
const gray = new cv.Mat(), prev = new cv.Mat(), diff = new cv.Mat(), layer = new cv.Mat();
const k7 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7));
onStop(() => [gray, prev, diff, layer, k7].forEach(m => m.delete()));

onFrame((t) => {
  const src = cv.imread(input);
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
  if (prev.empty()) { gray.copyTo(prev); src.delete(); return; }
  cv.absdiff(gray, prev, diff);
  gray.copyTo(prev);
  cv.threshold(diff, diff, 15, 255, cv.THRESH_BINARY);
  cv.dilate(diff, diff, k7);   // 把移動的邊緣加粗成一塊

  src.copyTo(layer);
  for (const b of BUTTONS) {
    const roi = diff.roi(b.rect);
    const ratio = cv.countNonZero(roi) / (b.rect.width * b.rect.height);
    roi.delete();
    b.energy = b.energy * DECAY + ratio;
    if (b.energy > TRIGGER && t > b.until) {
      b.until = t + 1.5;
      log(t.toFixed(1) + ' 秒：觸發 ' + b.label + '（能量 ' + b.energy.toFixed(2) + '）');
    }
    const lit = t < b.until - 1.0;   // 觸發後亮 0.5 秒
    const r = b.rect, color = lit ? new cv.Scalar(255, 61, 127, 255) : new cv.Scalar(0, 168, 98, 255);
    cv.rectangle(layer, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height), color, -1);
    // 能量條
    const e = Math.min(1, b.energy / TRIGGER);
    cv.rectangle(src, new cv.Point(r.x, r.y + r.height + 4), new cv.Point(r.x + r.width * e, r.y + r.height + 10), new cv.Scalar(255, 210, 63, 255), -1);
    cv.putText(src, b.label, new cv.Point(r.x + 14, r.y + 48), cv.FONT_HERSHEY_SIMPLEX, 0.8, new cv.Scalar(255, 255, 255, 255), 2);
  }
  cv.addWeighted(layer, 0.45, src, 0.55, 0, src);
  for (const b of BUTTONS) cv.putText(src, b.label, new cv.Point(b.rect.x + 14, b.rect.y + 48), cv.FONT_HERSHEY_SIMPLEX, 0.8, new cv.Scalar(255, 255, 255, 255), 2);
  cv.imshow(output, src);
  stat(BUTTONS.map(b => b.label + ' ' + b.energy.toFixed(2)).join('，'));
  src.delete();
});`},
...HAND_STEPS,
{id:'game',part:'D',t:'碰泡泡：剪影重疊觸發',p:'四個泡泡排在玩家身體周圍：兩個在頭頂斜上方（舉手碰），兩個在肩膀高度的外側（張開手臂碰）。每一格把剪影和泡泡的圓形遮罩做 AND，重疊超過泡泡面積的 20% 就算碰到：泡泡破掉、加一分，2 秒後在原處重新出現。站著不動不會誤觸，因為泡泡不在身體的位置上。',
api:[['circle mask','每個泡泡預先畫好的圓形遮罩'],['cv.bitwise_and(sil, circle, hit)','剪影 ∩ 泡泡'],['TOUCH','重疊比例門檻'],['respawn','破掉後幾秒重新出現']],
hint:'把 <b>TOUCH</b> 改成 <b>0.05</b>，手指擦過就算；在 <b>BUBBLES</b> 加一個 <b>{ x: 240, y: 330, r: 30 }</b>，讓玩家用腳去踩。',
code:`const BUBBLES = [
  { x: 345, y: 38, r: 28 }, { x: 135, y: 38, r: 28 },   // 頭頂斜上方：舉手碰
  { x: 378, y: 118, r: 28 }, { x: 102, y: 118, r: 28 }   // 肩膀外側：張開手臂碰
];
const TOUCH = 0.2, RESPAWN = 2;
const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
const sil = new cv.Mat(), hit = new cv.Mat(), layer = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
let frames = 0, score = 0;
onStop(() => { [fgbg, sil, hit, layer, k3, k15].forEach(m => m.delete()); BUBBLES.forEach(b => b.mask && b.mask.delete()); });

onFrame((t) => {
  const src = cv.imread(input);
  fgbg.apply(src, sil, frames++ < 40 ? -1 : 0);
  cv.threshold(sil, sil, 200, 255, cv.THRESH_BINARY);
  cv.morphologyEx(sil, sil, cv.MORPH_OPEN, k3);
  cv.morphologyEx(sil, sil, cv.MORPH_CLOSE, k15);

  src.copyTo(layer);
  for (const b of BUBBLES) {
    if (!b.mask) {   // 第一次：畫好這個泡泡的圓形遮罩
      b.mask = cv.Mat.zeros(sil.rows, sil.cols, cv.CV_8U);
      cv.circle(b.mask, new cv.Point(b.x, b.y), b.r, new cv.Scalar(255), -1);
      b.area = cv.countNonZero(b.mask);
      b.back = 0;
    }
    if (t < b.back) continue;   // 已破掉，等待重生
    cv.bitwise_and(sil, b.mask, hit);
    const overlap = frames > 40 ? cv.countNonZero(hit) / b.area : 0;
    if (overlap > TOUCH) {
      score++; b.back = t + RESPAWN; b.popAt = t;
      log(t.toFixed(1) + ' 秒：碰到 (' + b.x + ', ' + b.y + ')，得分 ' + score);
      continue;
    }
    cv.circle(layer, new cv.Point(b.x, b.y), b.r, new cv.Scalar(90, 200, 255, 255), -1);
    cv.circle(src, new cv.Point(b.x, b.y), b.r, new cv.Scalar(255, 255, 255, 255), 2);
    if (overlap > 0) cv.circle(src, new cv.Point(b.x, b.y), b.r + 4, new cv.Scalar(255, 210, 63, 255), 2);
  }
  cv.addWeighted(layer, 0.5, src, 0.5, 0, src);
  for (const b of BUBBLES) {   // 破掉的瞬間畫一圈擴散的波紋
    if (b.popAt && t - b.popAt < 0.4) {
      cv.circle(src, new cv.Point(b.x, b.y), Math.round(b.r * (1 + (t - b.popAt) * 3)), new cv.Scalar(255, 61, 127, 255), 3);
    }
  }
  cv.putText(src, 'SCORE ' + score, new cv.Point(180, 30), cv.FONT_HERSHEY_SIMPLEX, 0.9, new cv.Scalar(255, 255, 255, 255), 2);
  cv.imshow(output, src);
  stat(frames <= 40 ? '學習背景中…' : '得分 ' + score);
  src.delete();
});`}
];
if(typeof module!=='undefined')module.exports={STEPS,PARTS,renderFrame,scriptAt,SW,SH,LOOP};
