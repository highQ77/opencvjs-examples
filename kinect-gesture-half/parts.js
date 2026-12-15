/* ---------- sample video: a player seated about 1.1 m from a laptop camera, drawn with OpenCV (the steps only ever see the pixels) ---------- */
const SW=480,SH=360,FOC=353,CX0=240,CY0=180,Z0=1.1;
const V=(x,y,z)=>({x,y,z}),add=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z),sub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z),mul=(a,k)=>V(a.x*k,a.y*k,a.z*k),
  dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,len=a=>Math.sqrt(dot(a,a)),nrm=a=>{const l=len(a)||1;return mul(a,1/l)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=u=>u*u*(3-2*u),lerpV=(a,b,u)=>add(a,mul(sub(b,a),u));
function ik(S,T,a,b,pole){
  const d=sub(T,S),dist=clamp(len(d),Math.abs(a-b)+1e-3,a+b-1e-3),n=nrm(d),T2=add(S,mul(n,dist));
  const c=(a*a+dist*dist-b*b)/(2*a*dist),s=Math.sqrt(Math.max(0,1-c*c));
  let m=sub(pole,mul(n,dot(pole,n)));m=len(m)<1e-6?V(0,0,-1):nrm(m);
  return [add(S,add(mul(n,a*c),mul(m,a*s))),T2];
}
/* seated upper body: the hips sit on the chair below the frame; leaning swings shoulders and head sideways, ducking lowers them */
function pose(p){
  const ox=p.ox||0,lx=p.lean||0,dy=p.dy||0,J={};
  J.neck=V(ox+lx*.85,-.07+dy,Z0);J.head=V(ox+lx*1.15,.13+dy,Z0-.02);
  [['R',1,p.rh],['L',-1,p.lh]].forEach(([s,sg,rel])=>{
    const S=V(ox+lx*.75+sg*.19,-.12+dy,Z0),T=add(S,rel),k=clamp((T.y-S.y+.3)/.5,0,1);
    const [E,H]=ik(S,T,.29,.28,add(S,V(sg*(.08+.92*k),-1+.7*k,.3)));
    J['sh'+s]=S;J['el'+s]=E;J['ha'+s]=H;J['hp'+s]=V(ox+sg*.17,-.62,Z0);
  });
  return J;
}
const proj=p=>({x:CX0+FOC*p.x/p.z,y:CY0-FOC*p.y/p.z});
/* hand target that lands on pixel (u, v) at depth z, relative to the right or left shoulder (sitting upright in the middle) */
const toRel=(u,v,z,sg)=>V((u-CX0)*z/FOC-sg*.19,(CY0-v)*z/FOC+.12,z-Z0);
const REST_R=V(.02,-.4,-.3),REST_L=V(-.02,-.4,-.3),UP_R=V(.04,.5,-.05),UP_L=V(-.04,.5,-.05),OPEN_R=V(.5,.02,0),OPEN_L=V(-.5,.02,0);
const WAVE_R=toRel(405,58,1.0,1),WAVE_L=toRel(75,58,1.0,-1),START=toRel(370,120,.95,1),NEXT=toRel(405,215,.95,1),
  SW_A=V(.3,.08,-.3),SW_B=V(-.32,.08,-.3),BUB_R=toRel(385,48,1.0,1),BUB_L=toRel(95,48,1.0,-1);
const KEYS={
  ox:[[0,-1],[1.5,-1],[3,0],[27,0],[28.5,-1],[30,-1]],
  rh:[[0,REST_R],[4,REST_R],[4.5,UP_R],[6.8,UP_R],[7.2,REST_R],[11.4,REST_R],[11.8,OPEN_R],[12.4,OPEN_R],[12.9,WAVE_R],[14.4,WAVE_R],[14.9,REST_R],
      [17.2,REST_R],[17.6,SW_A],[18.0,SW_B],[18.5,REST_R],[19.0,START],[20.6,START],[21.2,NEXT],[22.6,NEXT],[23.1,REST_R],
      [23.6,BUB_R],[24.3,BUB_R],[24.8,REST_R],[25.9,REST_R],[26.3,OPEN_R],[26.7,OPEN_R],[27.1,REST_R],[30,REST_R]],
  lh:[[0,REST_L],[5.2,REST_L],[5.6,UP_L],[6.8,UP_L],[7.2,REST_L],[11.4,REST_L],[11.8,OPEN_L],[12.4,OPEN_L],[12.9,REST_L],
      [15.0,REST_L],[15.5,WAVE_L],[16.8,WAVE_L],[17.2,REST_L],[24.8,REST_L],[25.2,BUB_L],[25.8,BUB_L],[25.9,BUB_L],[26.3,OPEN_L],[26.7,OPEN_L],[27.1,REST_L],[30,REST_L]],
  lean:[[0,0],[7.2,0],[7.8,.13],[8.4,.13],[9.2,-.13],[9.6,-.13],[10.0,0],[30,0]],
  dy:[[0,0],[10.0,0],[10.3,-.2],[11.0,-.2],[11.3,0],[30,0]]};
const LABELS=[[0,'空位（背景學習）'],[1.5,'坐進畫面'],[3,'坐好'],[4,'舉左手'],[5.6,'舉雙手'],[7.2,'向左傾'],[8.6,'向右傾'],[10,'低頭閃躲'],
  [11.4,'張開雙臂'],[12.6,'在右上按鈕揮手'],[15,'在左上按鈕揮手'],[17.2,'向左滑動'],[18.8,'左手停在「開始」'],[21,'左手停在「下一頁」'],
  [23.2,'碰泡泡'],[27.1,'離開座位'],[28.5,'空位']];
const LOOP=30;
function track(keys,t,vec){let i=keys.length-1;while(i>0&&keys[i][0]>t)i--;const a=keys[i],b=keys[Math.min(i+1,keys.length-1)];
  const u=b[0]>a[0]?smooth(clamp((t-a[0])/(b[0]-a[0]),0,1)):0;return vec?lerpV(a[1],b[1],u):a[1]+(b[1]-a[1])*u}
function scriptAt(T){
  const t=((T%LOOP)+LOOP)%LOOP,rh=track(KEYS.rh,t,true),lh=track(KEYS.lh,t,true);
  if(t>=12.9&&t<14.4)rh.x+=.1*Math.sin(2*Math.PI*2*(t-12.9));
  if(t>=15.5&&t<16.8)lh.x+=.1*Math.sin(2*Math.PI*2*(t-15.5));
  let label='';for(const [k,l] of LABELS)if(t>=k)label=l;
  return {J:pose({ox:track(KEYS.ox,t,false),rh,lh,lean:track(KEYS.lean,t,false),dy:track(KEYS.dy,t,false)}),label};
}
function drawRoom(cv,m){
  const S=(r,g,b)=>new cv.Scalar(r,g,b,255),P=(x,y)=>new cv.Point(Math.round(x),Math.round(y)),R=(a,b,c,d,col)=>cv.rectangle(m,P(a,b),P(c,d),col,-1);
  m.setTo(S(214,222,226));
  // 左邊的木頭書櫃（顏色剛好在膚色範圍裡）
  R(0,30,92,360,S(176,128,88));
  for(let y=30;y<360;y+=72){R(6,y+6,86,y+64,S(118,84,58));
    for(let x=10,i=0;x<80;x+=11,i++)R(x,y+18+(i%3)*6,x+8,y+64,[S(196,72,64),S(64,110,170),S(230,196,90),S(90,150,96)][i%4])}
  // 右邊的海報與窗戶
  R(388,22,456,110,S(60,60,72));R(394,28,450,104,S(240,120,96));cv.circle(m,P(422,58),14,S(250,226,120),-1);
  R(360,168,472,300,S(250,250,248));R(366,174,466,294,S(170,206,236));cv.line(m,P(416,174),P(416,294),S(250,250,248),4);
  // 椅背（在玩家後面，空位時看得到）
  R(172,158,308,360,S(56,58,66));R(186,170,294,360,S(72,74,84));
}
function drawPerson(cv,m,J){
  const S=(r,g,b)=>new cv.Scalar(r,g,b,255),P=p=>{const q=proj(p);return new cv.Point(Math.round(q.x),Math.round(q.y))},w=(m_,z)=>Math.max(1,Math.round(FOC*m_/z));
  const limb=(a,b,width,col)=>cv.line(m,P(a),P(b),col,w(width,(a.z+b.z)/2),cv.LINE_AA);
  const skin=S(226,172,140),shirt=S(28,132,140),hair=S(48,36,30);
  const pts=[P(add(J.shL,V(-.04,.03,0))),P(add(J.shR,V(.04,.03,0))),P(add(J.hpR,V(.05,0,0))),P(add(J.hpL,V(-.05,0,0)))];
  const mv=cv.matFromArray(4,1,cv.CV_32SC2,pts.flatMap(p=>[p.x,p.y])),vv=new cv.MatVector();vv.push_back(mv);cv.fillPoly(m,vv,shirt);mv.delete();vv.delete();
  limb(J.neck,add(J.head,V(0,-.1,0)),.1,skin);
  cv.circle(m,P(J.head),w(.11,J.head.z),skin,-1,cv.LINE_AA);
  cv.ellipse(m,P(add(J.head,V(0,.04,0))),new cv.Size(w(.115,J.head.z),w(.08,J.head.z)),0,180,360,hair,-1,cv.LINE_AA);
  for(const s of ['L','R']){limb(J['sh'+s],J['el'+s],.11,shirt);limb(J['el'+s],J['ha'+s],.085,skin);cv.circle(m,P(J['ha'+s]),w(.055,J['ha'+s].z),skin,-1,cv.LINE_AA)}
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
A:['坐著也能用的剪影','A 部分','坐在電腦前、離攝影機約 1 公尺時，畫面只拍得到腰部以上：剪影一定碰到畫面底邊，看不到腳，也量不出身高。全身版靠「身高、腳底」的規則都不能用，改成以<b>頭</b>為基準：坐好時記下頭頂、頭的位置和肩寬，之後的一切都和這三個數字比較。'],
B:['從半身剪影辨識動作','B 部分','手舉過頭、雙手張開、身體左右傾、低頭閃躲，都看得出來；跳和蹲看不到腳，半身時不做。揮手和滑動只看前後兩格的變化，和全身無關，人離得近、手比較大，反而更容易。'],
C:['虛擬按鈕','C 部分','半身時手又大又清楚，兩種按鈕都很好用：畫面角落揮手就按的「動作感應按鈕」，以及用膚色找出手當游標、停留觸發的按鈕。按鈕要放在手搆得到、頭碰不到的地方：頭頂兩側、肩膀外側。'],
D:['小遊戲：坐著碰泡泡','D 部分','把前面的東西組起來：泡泡排在玩家上半身周圍，舉手、張開雙臂去碰。判斷碰到的方法和全身版一樣，看剪影和泡泡的重疊比例；坐著玩只要把泡泡的位置換到手搆得到的地方。']};

const BODY_SRC=`// 半身偵測器：剪影 → 最大的區塊 → 碰到底邊就是坐著的人 → 頭頂、頭的位置、左右兩側最高點；坐好時記下基準
function createUpperBody(cv) {
  const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
  const mask = new cv.Mat(), hier = new cv.Mat();
  let body = null;   // 只有最大區塊的遮罩
  const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
  let frames = 0, base = null, stable = 0, prev = null, missing = 0, hx = 0, lastTop = -1;

  // 這一格沒有坐著的人；連續 15 格沒有就清掉基準（換下一個人重新校正）
  function lost() {
    let left = false;
    if (++missing > 15 && (base || prev)) { left = !!base; base = null; prev = null; stable = 0; lastTop = -1; }
    return { found: false, mask, base, left };
  }

  function update(src) {
    // 1. 剪影（和全身版相同：學 40 格背景後凍結）
    fgbg.apply(src, mask, frames++ < 40 ? -1 : 0);
    cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);
    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);
    cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k15);
    if (frames <= 40) return { learning: true, found: false, mask };

    // 2. 面積最大的區塊，只留下它（其他雜點不算）
    const cs = new cv.MatVector();
    cv.findContours(mask, cs, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    let best = -1, area = 3000;
    for (let i = 0; i < cs.size(); i++) {
      const c = cs.get(i), a = cv.contourArea(c);
      if (a > area) { area = a; best = i; }
      c.delete();
    }
    if (best < 0) { cs.delete(); return lost(); }
    const c = cs.get(best), box = cv.boundingRect(c);
    c.delete();
    if (!body) body = new cv.Mat(mask.rows, mask.cols, cv.CV_8U);
    body.setTo(new cv.Scalar(0));
    cv.drawContours(body, cs, best, new cv.Scalar(255), -1);
    cs.delete();

    // 3. 半身：腰以下在畫面外，剪影一定碰到底邊（沒碰到 = 有人走過、站著，不算）
    const W = body.cols, H = body.rows, d = body.data;
    if (box.y + box.height < H - 2) return lost();
    missing = 0;

    // 4. 頭頂：只看上一格頭的正中央（左右各 0.12 個肩寬）最高的剪影點，舉起的手在頭旁邊，不會被當成頭頂。
    //    一格之內往上跳很多 = 手伸到頭的正上方，這一格沿用上一格的頭頂。
    //    還沒校正時（人剛坐進來、手放著），頭就是整個剪影的最高點
    const S = base ? base.w : box.width;
    const half = Math.round(0.3 * S), core = Math.round(0.12 * S);
    const topIn = (a, b) => {
      a = Math.max(0, Math.round(a)); b = Math.min(W - 1, Math.round(b));
      for (let y = box.y; y < H; y++) for (let x = a; x <= b; x++) if (d[y * W + x]) return y;
      return H;
    };
    if (!base) {
      for (let y = box.y, found = false; y < H && !found; y++) for (let x = box.x; x < box.x + box.width; x++) if (d[y * W + x]) { hx = x; found = true; break; }
    }
    let top = topIn(hx - core, hx + core);
    if (base && lastTop >= 0 && top < lastTop - 0.12 * S) top = lastTop;
    lastTop = top;
    // 頭的中心：頭頂往下 0.25 個肩寬、左右各 0.3 個肩寬內的剪影像素平均（傾斜時跟著頭移動）
    const x0 = Math.max(0, Math.round(hx - half)), x1 = Math.min(W - 1, Math.round(hx + half));
    let sx = 0, n = 0;
    for (let y = top; y < Math.min(H, top + 0.25 * S); y++) for (let x = x0; x <= x1; x++) if (d[y * W + x]) { sx += x; n++; }
    if (n) hx = sx / n;

    // 5. 頭以外，左右兩側的最高點：舉起的手
    let leftTop = H, rightTop = H;
    for (let y = box.y; y < H && (leftTop === H || rightTop === H); y++) {
      for (let x = box.x; x < box.x + box.width; x++) {
        if (!d[y * W + x]) continue;
        if (x < hx - half && leftTop === H) leftTop = y;
        if (x > hx + half && rightTop === H) rightTop = y;
      }
    }

    // 6. 校正：沒碰到左右邊、外框和頭頂連續 15 格幾乎不變，就記下坐好時的頭頂、頭的位置、肩寬
    let calibrated = false;
    if (!base) {
      const inside = box.x > 2 && box.x + box.width < W - 2;
      stable = inside && prev && Math.abs(box.width - prev.w) < 6 && Math.abs(top - prev.top) < 4 ? stable + 1 : 0;
      prev = { w: box.width, top };
      if (stable >= 15) { base = { top, hx, w: box.width }; calibrated = true; }
    }
    return { found: true, mask: body, box, top, hx, half, leftTop, rightTop, base, calibrated };
  }

  return {
    update,
    delete() { [fgbg, mask, body, hier, k3, k15].forEach(m => m && m.delete()); }
  };
}`;

const HAND_SRC=`// 半身的手部偵測器：剪影 ∩ 膚色 → 認出臉 → 推算畫面右側的肩膀 → 離肩膀最遠的膚色點就是游標手
function createHandTracker(cv) {
  const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
  const sil = new cv.Mat(), raw = new cv.Mat(), rgb = new cv.Mat(), ycc = new cv.Mat(), skin = new cv.Mat(), hier = new cv.Mat();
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
    // 1. 剪影（學 40 格背景後凍結）
    fgbg.apply(src, sil, frames++ < 40 ? -1 : 0);
    cv.threshold(sil, sil, 200, 255, cv.THRESH_BINARY);
    cv.morphologyEx(sil, sil, cv.MORPH_OPEN, k3);
    sil.copyTo(raw);
    cv.morphologyEx(sil, sil, cv.MORPH_CLOSE, k15);
    if (frames <= 40) return { learning: true };

    // 2. 膚色，而且只保留剪影裡面的：左邊木頭書櫃的顏色剛好在膚色範圍裡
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

    // 3. 臉：夠大、接近圓形的膚色區塊；有上一格的臉就選最近的，沒有就選最上面的
    const round = list.filter(b => b.area > 400 && b.r.width / b.r.height > 0.55 && b.r.width / b.r.height < 1.8);
    const dist2 = b => face ? Math.hypot(b.x - face.x, b.y - face.y) : b.y;
    let f = round.length ? round.reduce((a, b) => dist2(b) < dist2(a) ? b : a) : null;
    if (f && face && Math.hypot(f.x - face.x, f.y - face.y) > 3 * (faceW || 60)) f = null;
    if (f) {
      faceW = faceW ? faceW * 0.9 + f.r.width * 0.1 : f.r.width;
      face = { x: f.x, y: f.y, misses: 0 };
    } else if (face && ++face.misses < 15) {
      // 這一格沒看到圓形的臉（手擋到臉、和臉黏在一起），沿用上一格的位置
    } else { face = null; return { found: false }; }
    const fw = faceW;

    // 4. 推算畫面右側的肩膀（鏡像的攝影機畫面裡是你的右肩；範例影片的人面對鏡頭，是他的左肩）
    const shoulder = { x: face.x + 0.85 * fw, y: face.y + 0.95 * fw };

    // 5. 其他膚色區塊中，離肩膀最遠、且不在畫面左半身的點就是游標手
    let best = null, bestD = 0;
    for (const b of list) {
      if (b === f || Math.hypot(b.x - face.x, b.y - face.y) < 0.3 * fw || b.x < face.x - 0.3 * fw) continue;
      for (let i = 0; i < b.pts.length; i += 2) {
        const d = Math.hypot(b.pts[i] - shoulder.x, b.pts[i + 1] - shoulder.y);
        if (d > bestD) { bestD = d; best = { x: b.pts[i], y: b.pts[i + 1], blob: b }; }
      }
    }
    if (!best) return { found: false, face, fw, shoulder, skin };

    // 6. 手心：最遠點附近 0.5 個臉寬內的輪廓點平均，比單一點穩定
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < best.blob.pts.length; i += 2) {
      const x = best.blob.pts[i], y = best.blob.pts[i + 1];
      if (Math.hypot(x - best.x, y - best.y) < 0.5 * fw) { sx += x; sy += y; n++; }
    }
    const hx = sx / n, hy = sy / n;
    return {
      found: true, x: hx, y: hy, face, fw, shoulder, skin,
      // 坐著時手放在桌上，前臂會出現在畫面底部：手舉到肩膀附近以上才啟用游標
      active: hy < shoulder.y + 0.8 * fw
    };
  }

  return {
    update,
    delete() { [fgbg, sil, raw, rgb, ycc, skin, hier, k3, k15, low, high].forEach(m => m && m.delete()); }
  };
}`;

const STEPS=[
{id:'silhouette',part:'A',t:'坐著時的剪影',p:'和全身版一樣用 MOG2 背景相減：前 40 格學會「空椅子」的樣子，之後把學習率設成 0 凍結背景。坐在電腦前最常遇到的問題是<b>學背景時人還坐在椅子上</b>：開始的 2 秒請先離開座位，或把椅子往旁邊推開再回來。半身的剪影有一個明顯的特徵：一定<b>碰到畫面底邊</b>（腰以下在畫面外），用最下面幾列有沒有剪影就能判斷是坐著的人，還是有人從後面走過。',
api:[['fgbg.apply(frame, mask, rate)','rate：-1 自動、0 不更新'],['mask.roi(rect)','只看最下面 4 列'],['cv.countNonZero','剪影像素數'],['cv.MORPH_CLOSE','補洞']],
hint:'把學習率 <b>0</b> 改成 <b>0.0005</b>：坐著不動是半身遊戲的常態，人很快就會被學進背景裡消失；把 <b>40</b> 改成 <b>200</b>，玩家坐下時背景還在學習，會發生什麼事？',
code:`const fgbg = new cv.BackgroundSubtractorMOG2(500, 25, true);
const mask = new cv.Mat(), dst = new cv.Mat();
const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
const k15 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15));
let frames = 0;
onStop(() => [fgbg, mask, dst, k3, k15].forEach(m => m.delete()));

onFrame(() => {
  const src = cv.imread(input);
  // 前 40 格學背景（空椅子），之後凍結背景模型（rate = 0）
  fgbg.apply(src, mask, frames < 40 ? -1 : 0);
  frames++;
  cv.threshold(mask, mask, 200, 255, cv.THRESH_BINARY);   // 去掉陰影（127）
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k3);    // 去雜點
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k15);  // 補破洞

  // 半身：剪影碰到畫面底邊（最下面 4 列有剪影）
  const bottom = mask.roi(new cv.Rect(0, mask.rows - 4, mask.cols, 4));
  const seated = cv.countNonZero(bottom) > 40;
  bottom.delete();

  src.convertTo(dst, -1, 0.3, 0);   // 剪影以外變暗
  src.copyTo(dst, mask);
  if (seated) cv.line(dst, new cv.Point(0, dst.rows - 2), new cv.Point(dst.cols, dst.rows - 2), new cv.Scalar(255, 210, 63, 255), 4);
  cv.imshow(output, dst);
  stat(frames < 40 ? '學習背景中… ' + frames + ' / 40' :
       '剪影像素：' + cv.countNonZero(mask) + (seated ? '，碰到底邊：坐著的人（半身）' : ''));
  src.delete();
});`},
{id:'measure',part:'A',t:'以頭為基準：頭頂、頭的位置、肩寬',p:'半身沒有腳底，外框的高度沒有意義，改用頭。只留下面積最大的區塊，然後直接讀遮罩的像素（<code>body.data</code>）：在上一格的頭附近找最高的剪影點就是<b>頭頂</b>，頭頂往下一小段的像素平均就是<b>頭的位置</b>（身體傾斜時跟著移動）；頭以外，左右兩側的最高點是舉起的手。玩家坐好不動 15 格後，記下頭頂、頭的位置，以及雙手放下時的外框寬度（<b>肩寬</b>）。之後所有門檻都用「幾個肩寬」表示，坐得遠近不同也不用改。下面的偵測器整理成 <code>createUpperBody(cv)</code>，第 3 步直接使用。',
api:[['body.data','直接讀遮罩像素（Uint8Array）'],['cv.drawContours(…, -1)','只畫出最大的區塊'],['base','坐好時的 { top, hx, w }'],['half','頭附近的範圍 = 0.3 × 肩寬']],
hint:'把頭附近的範圍 <b>0.3 * S</b> 改成 <b>0.6 * S</b>：舉起的手被當成頭的一部分，會發生什麼事？把校正的 <b>15</b> 改成 <b>60</b>，要坐得更久才開始辨識。',
code:BODY_SRC+`

// ---- 以下是這一步的畫面：剪影、頭的範圍、頭頂、左右兩側最高點、坐好時的基準 ----
const tracker = createUpperBody(cv);
const layer = new cv.Mat();
onStop(() => { tracker.delete(); layer.delete(); });

onFrame(() => {
  const src = cv.imread(input);
  const b = tracker.update(src);
  if (b.found) {   // 剪影塗成藍綠色
    src.copyTo(layer);
    layer.setTo(new cv.Scalar(63, 210, 255, 255), b.mask);
    cv.addWeighted(layer, 0.35, src, 0.65, 0, src);
    const y2 = Math.min(src.rows - 1, b.top + b.half);
    cv.rectangle(src, new cv.Point(b.hx - b.half, b.top), new cv.Point(b.hx + b.half, y2), new cv.Scalar(255, 210, 63, 255), 2);
    cv.circle(src, new cv.Point(b.hx, b.top), 5, new cv.Scalar(255, 61, 127, 255), -1);
    if (b.leftTop < src.rows) cv.line(src, new cv.Point(0, b.leftTop), new cv.Point(b.hx - b.half, b.leftTop), new cv.Scalar(0, 255, 140, 255), 2);
    if (b.rightTop < src.rows) cv.line(src, new cv.Point(b.hx + b.half, b.rightTop), new cv.Point(src.cols, b.rightTop), new cv.Scalar(0, 255, 140, 255), 2);
  }
  if (b.base) {   // 坐好時的頭頂線、頭的位置
    cv.line(src, new cv.Point(0, b.base.top), new cv.Point(src.cols, b.base.top), new cv.Scalar(255, 255, 255, 255), 1);
    cv.line(src, new cv.Point(b.base.hx, 0), new cv.Point(b.base.hx, src.rows), new cv.Scalar(255, 255, 255, 255), 1);
  }
  if (b.calibrated) log('已校正：頭頂 y = ' + b.base.top + '，頭在 x = ' + Math.round(b.base.hx) + '，肩寬 ' + b.base.w + ' px');
  if (b.left) log('人離開了，清除基準');
  cv.imshow(output, src);
  stat(b.learning ? '學習背景中…' : !b.found ? '沒有坐著的人' : !b.base ? '請坐好不動…（校正中）' :
       '頭頂 ' + (b.top - b.base.top) + ' px，頭的位置 ' + Math.round(b.hx - b.base.hx) + ' px（和坐好時比較），左側最高 y = ' + b.leftTop + '，右側 y = ' + b.rightTop);
  src.delete();
});`},
{id:'posture',part:'B',t:'姿勢：舉手、張開雙臂、傾斜、低頭閃躲',p:'有了基準，每個姿勢都是一條簡單的規則，門檻都用肩寬 <code>S</code> 表示：外框寬度超過 1.8 個肩寬 → <b>張開雙臂</b>（人離得近時手會伸出畫面，外框直接碰到左右邊）；頭旁邊的最高點比頭頂高 0.15 個肩寬 → <b>舉手</b>，兩邊都有是<b>舉雙手</b>；頭頂比基準低 0.3 個肩寬 → <b>低頭閃躲</b>；頭的位置左右移動超過 0.22 個肩寬 → <b>傾斜</b>。左右以玩家自己為準：用自己的攝影機時畫面是鏡像的（<code>mirrored</code> 為 true），畫面右邊是你的右手；範例影片裡的人面對鏡頭，畫面右邊是他的<b>左手</b>。和全身版一樣，要連續 <code>HOLD</code> 格才確認，避免轉換途中閃過別的姿勢。',
api:[['createUpperBody(cv)','第 2 步的偵測器'],['S = base.w','肩寬：所有門檻的單位'],['HOLD','連續幾格才確認'],['mirrored','鏡像畫面：畫面右邊 = 右手']],
hint:'把傾斜門檻 <b>0.22</b> 改成 <b>0.08</b>，坐著稍微晃一下就算傾斜；把 <b>0.15</b> 改成 <b>-0.3</b>，手舉到耳朵旁邊就算舉手。中文標籤要在 <b>cv.imshow</b> 之後用 canvas 的 <b>fillText</b> 寫。',
code:`const tracker = createUpperBody(cv);   // 第 2 步的偵測器
onStop(() => tracker.delete());
const HOLD = 6;
let candidate = '', count = 0, confirmed = '';

function classify(b) {
  const S = b.base.w;
  const side = screenRight => screenRight === mirrored ? '右' : '左';   // 畫面右邊是哪一手
  const upL = b.leftTop < b.top - 0.15 * S, upR = b.rightTop < b.top - 0.15 * S;
  const shift = b.hx - b.base.hx;
  if (b.box.width > 1.8 * S) return '張開雙臂';
  if (upL && upR) return '舉雙手';
  if (upL || upR) return '舉' + side(upR) + '手';
  if (b.top - b.base.top > 0.3 * S) return '低頭閃躲';
  if (Math.abs(shift) > 0.22 * S) return '向' + side(shift > 0) + '傾';
  return '坐好';
}

onFrame(() => {
  const src = cv.imread(input);
  const b = tracker.update(src);
  if (b.left) { confirmed = ''; log('人離開了，清除基準'); }
  if (b.calibrated) log('已校正：肩寬 ' + b.base.w + ' px');
  if (b.found && b.base) {
    const now = classify(b);
    if (now === candidate) count++; else { candidate = now; count = 1; }
    if (count === HOLD && now !== confirmed) { confirmed = now; log('姿勢：' + now); }
    const r = b.box;
    cv.rectangle(src, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height), new cv.Scalar(0, 200, 120, 255), 2);
    cv.circle(src, new cv.Point(b.hx, b.top), 6, new cv.Scalar(0, 160, 255, 255), -1);
    // 基準：坐好時的頭頂與頭的位置
    cv.line(src, new cv.Point(0, b.base.top), new cv.Point(src.cols, b.base.top), new cv.Scalar(255, 210, 63, 255), 1);
    cv.line(src, new cv.Point(b.base.hx, b.base.top - 20), new cv.Point(b.base.hx, b.base.top + 40), new cv.Scalar(255, 210, 63, 255), 1);
  }
  cv.imshow(output, src);
  const ctx = output.getContext('2d');
  ctx.font = 'bold 26px sans-serif';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'; ctx.fillStyle = '#ffffff';
  const label = b.base ? confirmed : b.found ? '校正中…' : '';
  ctx.strokeText(label, 12, 36); ctx.fillText(label, 12, 36);
  stat(b.learning ? '學習背景中…' : !b.found ? '沒有坐著的人' : !b.base ? '請坐好不動…' : '目前：' + (confirmed || '…'));
  src.delete();
});`},
{id:'swipe',part:'B',t:'揮手與滑動',p:'和全身版同樣的做法：前後兩格相減，追蹤「像一隻手」的變化區域。坐著時手離鏡頭近、看起來比較大，面積範圍要放大（<code>MIN_AREA</code>、<code>MAX_AREA</code>）；但坐著時還有別的東西會左右移動：傾斜時整顆頭左右移動，坐進來、離開座位時整個身體左右移動，都可能被當成滑動。這些情況變化的都是身體或頭的<b>邊緣</b>，上下很長；橫著滑動的手上下很窄。所以除了 0.5 秒內移動超過畫面寬的 18%，還要求變化區域「像一隻手」：用矩的 <code>mu02</code>、<code>mu20</code> 算出上下、左右的分散程度，上下要窄，左右也不能太散（兩手同時張開時重心在中間，左右很散）。手在畫面上方 40%（頭頂附近）左右穿越 4 次以上才算揮手。',
api:[['cv.absdiff','前後兩格相減'],['cv.moments(mask, true)','重心、面積與分散程度（mu02、mu20）'],['MIN_AREA / MAX_AREA','半身時手比較大'],['handLike','上下窄、左右不散：像一隻手']],
hint:'把 <b>&amp;&amp; handLike</b> 刪掉，坐進畫面、左右傾斜、離開座位時都會被當成滑動；把 <b>MAX_AREA</b> 改成 <b>3000</b>（全身版的大小），近距離的手就不算了。',
code:`const gray = new cv.Mat(), prev = new cv.Mat(), diff = new cv.Mat();
const k5 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
onStop(() => [gray, prev, diff, k5].forEach(m => m.delete()));
const MIN_AREA = 300, MAX_AREA = 9000, WINDOW = 1.5;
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
  // 只看上面 70%：坐著時手放在桌上，前臂會在畫面底部動來動去
  const upper = diff.roi(new cv.Rect(0, 0, diff.cols, Math.round(diff.rows * 0.7)));
  const M = cv.moments(upper, true);
  upper.delete();

  const W = src.cols;
  if (M.m00 > MIN_AREA && M.m00 < MAX_AREA) {
    const x = M.m10 / M.m00, y = M.m01 / M.m00;
    const prevP = track[track.length - 1];
    if (prevP && Math.hypot(x - prevP.x, y - prevP.y) > 0.12 * W) track.length = 0;   // 換成另一個東西在動
    // 變化區域的分散程度（標準差）：手橫著移動時上下很窄；整個人移動、頭傾斜時是身體的邊緣在變，上下很長
    const sy = Math.sqrt(M.mu02 / M.m00), sx = Math.sqrt(M.mu20 / M.m00);
    track.push({ t, x, y, sy, sx, high: y < src.rows * 0.4 });
    cv.circle(src, new cv.Point(x, y), 10, new cv.Scalar(255, 61, 127, 255), 3);
  }
  while (track.length && track[0].t < t - WINDOW) track.shift();

  if (t > cool && track.length > 5) {
    const recent = track.filter(p => p.t > t - 0.5);
    const dx = recent.length > 2 ? recent[recent.length - 1].x - recent[0].x : 0;
    const dy = recent.length > 2 ? Math.abs(recent[recent.length - 1].y - recent[0].y) : 0;
    let same = 0;
    for (let i = 1; i < recent.length; i++) if ((recent[i].x - recent[i - 1].x) * dx > 0) same++;
    const steady = recent.length > 3 && same >= 0.8 * (recent.length - 1);
    // 像一隻手：平均上下分散 < 畫面高的 8%，左右分散 < 畫面寬的 15%（兩隻手同時動，重心在中間、左右分散很大）
    const avg = k => recent.reduce((a, p) => a + p[k], 0) / Math.max(1, recent.length);
    const handLike = avg('sy') < 0.08 * src.rows && avg('sx') < 0.15 * W;
    const mid = track.reduce((a, p) => a + p.x, 0) / track.length;
    let side = 0, crossings = 0;
    for (const p of track) {
      if (!p.high) { side = 0; crossings = 0; continue; }   // 揮手要一直在頭頂附近
      const now = p.x > mid + 8 ? 1 : p.x < mid - 8 ? -1 : side;
      if (side && now !== side) crossings++;
      side = now;
    }
    let ev = '';
    if (Math.abs(dx) > 0.18 * W && dy < 0.08 * src.rows && steady && handLike) ev = dx < 0 ? '向左滑動' : '向右滑動';
    else if (crossings >= 4) ev = '揮手';
    if (ev) { last = ev; cool = t + 1; track.length = 0; log(t.toFixed(1) + ' 秒：' + ev); }
  }

  for (let i = 1; i < track.length; i++) {
    cv.line(src, new cv.Point(track[i - 1].x, 24), new cv.Point(track[i].x, 24), new cv.Scalar(255, 210, 63, 255), 4);
  }
  cv.line(src, new cv.Point(0, Math.round(src.rows * 0.4)), new cv.Point(W, Math.round(src.rows * 0.4)), new cv.Scalar(120, 120, 120, 255), 1);
  cv.imshow(output, src);
  if (t < cool) {
    const ctx = output.getContext('2d');
    ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = '#ff3d7f';
    ctx.fillText(last, 12, 76);
  }
  stat(t < cool ? '偵測到：' + last : '變化面積 ' + Math.round(M.m00) + ' px');
  src.delete();
});`},
{id:'motionbtn',part:'C',t:'頭頂兩側的動作感應按鈕',p:'按鈕放在畫面左上、右上角：坐著時頭碰不到，舉手就搆得到。計算每個按鈕範圍內的變化像素比例，做「能量累積」<code>energy = energy × 0.8 + 比例</code>，在按鈕上揮手，能量很快超過門檻；手只是舉起來經過，能量來不及累積。半身時手比較大，同樣的揮動在按鈕裡的變化像素更多，門檻可以比全身版高一點，比較不容易誤觸。觸發後冷卻 1.5 秒。',
api:[['mask.roi(rect)','只看按鈕範圍'],['energy','有衰減的累積量'],['TRIGGER','觸發門檻']],
hint:'把按鈕往下移到肩膀高度（<b>y</b> 改成 <b>200</b>）：傾斜和低頭時頭會進到按鈕裡，看看會不會誤觸；把 <b>DECAY</b> 改成 <b>0.95</b>。',
code:`const BUTTONS = [
  { label: 'LEFT',  rect: new cv.Rect(14, 12, 124, 92),  energy: 0, until: 0 },
  { label: 'RIGHT', rect: new cv.Rect(342, 12, 124, 92), energy: 0, until: 0 }
];
const TRIGGER = 0.6, DECAY = 0.8;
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
  cv.dilate(diff, diff, k7);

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
    const lit = t < b.until - 1.0;
    const r = b.rect, color = lit ? new cv.Scalar(255, 61, 127, 255) : new cv.Scalar(0, 168, 98, 255);
    cv.rectangle(layer, new cv.Point(r.x, r.y), new cv.Point(r.x + r.width, r.y + r.height), color, -1);
    const e = Math.min(1, b.energy / TRIGGER);
    cv.rectangle(src, new cv.Point(r.x, r.y + r.height + 4), new cv.Point(r.x + r.width * e, r.y + r.height + 10), new cv.Scalar(255, 210, 63, 255), -1);
  }
  cv.addWeighted(layer, 0.45, src, 0.55, 0, src);
  for (const b of BUTTONS) cv.putText(src, b.label, new cv.Point(b.rect.x + 16, b.rect.y + 56), cv.FONT_HERSHEY_SIMPLEX, 0.8, new cv.Scalar(255, 255, 255, 255), 2);
  cv.imshow(output, src);
  stat(BUTTONS.map(b => b.label + ' ' + b.energy.toFixed(2)).join('，'));
  src.delete();
});`},
{id:'dwell',part:'C',t:'空手游標與停留觸發',p:'半身是空手游標最好用的情況：臉和手都又大又清楚。做法和全身版一樣：只在剪影裡面找膚色（左邊的木頭書櫃顏色就在膚色範圍裡，靠剪影排除），認出臉、由臉推算畫面右側的肩膀，離肩膀最遠的膚色點就是游標手。和全身版不同的是：坐著時手放在桌上，前臂會出現在畫面底部，所以手要舉到<b>肩膀附近以上</b>才啟用游標。手停在按鈕上 1.2 秒觸發，觸發後要移開再進來才能再按。',
api:[['createHandTracker(cv)','半身的手部偵測器（程式在上面）'],['h.active','手舉到肩膀附近以上'],['DWELL','停留秒數']],
hint:'把 <b>cv.bitwise_and(skin, raw, skin)</b> 那一行註解掉，看書櫃會不會被當成手；把 <b>0.8 * fw</b> 改成 <b>3 * fw</b>，放在桌上的手也會啟用游標。',
code:HAND_SRC+`

// ---- 以下是這一步的畫面：手的游標與兩個停留按鈕 ----
const BUTTONS = [
  { label: 'START', x: 370, y: 120, r: 34 },
  { label: 'NEXT',  x: 405, y: 215, r: 34 }
];
const DWELL = 1.2, SMOOTH = 0.5;
const tracker = createHandTracker(cv);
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

  if (h.face) cv.circle(src, new cv.Point(h.shoulder.x, h.shoulder.y), 5, new cv.Scalar(90, 200, 255, 255), -1);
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
       (hover ? '停在 ' + hover.label + (armed ? ' ' + Math.round(progress * 100) + '%' : '（已觸發，移開後才能再按）') : h.active ? '游標啟用' : '手放在桌上，游標停用'));
  src.delete();
});`},
{id:'game',part:'D',t:'碰泡泡：坐著玩',p:'四個泡泡排在上半身周圍，都在手搆得到、頭碰不到的地方：兩個在頭頂斜上方（舉手碰），兩個在肩膀外側（張開雙臂碰）。每一格把剪影和泡泡的圓形遮罩做 AND，重疊超過泡泡面積的 20% 就破掉、加一分，2 秒後重新出現。傾斜和低頭時頭的移動範圍約 0.3 個肩寬，泡泡放在那之外，坐著晃動不會誤觸。',
api:[['circle mask','每個泡泡預先畫好的圓形遮罩'],['cv.bitwise_and(sil, circle, hit)','剪影 ∩ 泡泡'],['TOUCH','重疊比例門檻'],['RESPAWN','破掉後幾秒重新出現']],
hint:'在 <b>BUBBLES</b> 加一個 <b>{ x: 240, y: 40, r: 26 }</b>（正上方），要怎麼碰到它？把它改到 <b>y: 120</b>，低頭閃躲時頭就會碰到。',
code:`const BUBBLES = [
  { x: 95, y: 48, r: 28 }, { x: 385, y: 48, r: 28 },     // 頭頂斜上方：舉手碰
  { x: 34, y: 205, r: 26 }, { x: 446, y: 205, r: 26 }    // 肩膀外側：張開雙臂碰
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
    if (!b.mask) {
      b.mask = cv.Mat.zeros(sil.rows, sil.cols, cv.CV_8U);
      cv.circle(b.mask, new cv.Point(b.x, b.y), b.r, new cv.Scalar(255), -1);
      b.area = cv.countNonZero(b.mask);
      b.back = 0;
    }
    if (t < b.back) continue;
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
  for (const b of BUBBLES) {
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
if(typeof module!=='undefined')module.exports={STEPS,PARTS,renderFrame,scriptAt,SW,SH,LOOP,BODY_SRC,HAND_SRC};
