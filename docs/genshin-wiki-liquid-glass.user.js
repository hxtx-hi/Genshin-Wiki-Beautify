// ==UserScript==
// @name         原神WIKI · Liquid Glass 现代化美化
// @namespace    https://wiki.biligame.com/ys/
// @version      2.5.1
// @description  为「原神WIKI (BWIKI)」注入 Liquid Glass 液态玻璃视觉。v2.5.1 暗色侧栏logo保持原样、搜索页隐藏原搜索栏仅留筛选、高级筛选文字暗色可见、标题栏与搜索框预填关键词；搜索页精细重构、暗色白幕与侧栏黑底白字、黑幕自动展示开关；角色页自带背景做壁纸；页脚移除、任务剧情/角色页表格默认展开特例；首页底部大区块默认折叠；评论区收起；折叠表格卡片；烤色PNG按钮自动滤镜。自带可拖拽控制面板。
// @author       WorkBuddy
// @match        https://wiki.biligame.com/ys/*
// @match        https://wiki.biligame.com/ys
// @match        https://searchwiki.biligame.com/ys/*
// @match        https://searchwiki.biligame.com/ys
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-end
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  /* =========================================================================
   * 0. 配置与持久化
   * =======================================================================*/
  var NS = 'ys_liquidglass_';
  function getCfg(key, def) {
    try { var v = GM_getValue(NS + key, def); return (v === undefined || v === null) ? def : v; }
    catch (e) { return def; }
  }
  function setCfg(key, val) { try { GM_setValue(NS + key, val); } catch (e) {} }

  // iOS / WebKit 检测：降级处理 backdrop-filter 导致的文字模糊
  var IS_WEBKIT = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  var THEMES = {
    teyvat:   { name: '提瓦特', c1: '#5b8cff', c2: '#a06bff', c3: '#ffd76a' },
    liyue:    { name: '璃月',   c1: '#c8913a', c2: '#8c5a1e', c3: '#ffe6a8' },
    mond:     { name: '蒙德',   c1: '#4fb486', c2: '#2f7d6b', c3: '#c9f5df' },
    inazuma:  { name: '稻妻',   c1: '#a05ce0', c2: '#e05c9c', c3: '#f3ccff' },
    fontaine: { name: '枫丹',   c1: '#3d9be9', c2: '#5ad0d8', c3: '#bfefff' },
    natlan:   { name: '纳塔',   c1: '#e8643c', c2: '#f0a13c', c3: '#ffd9b8' },
    snezhnaya:{ name: '至冬',   c1: '#7f9fc9', c2: '#b9d4ea', c3: '#eaf4ff' }
  };

  var state = {
    enabled: getCfg('enabled', true),
    theme:   getCfg('theme', 'teyvat'),
    blur:    getCfg('blur', IS_WEBKIT ? 10 : 16), // iOS 默认降低模糊
    dark:    getCfg('dark', false),
    fab:     getCfg('fab', true),  // 悬浮球是否显示
    hideapp: getCfg('hideapp', true), // 隐藏顶部下载横幅
    autofold: getCfg('autofold', true), // 自动折叠表格卡片、评论区、首页底部区块
    charbg:  getCfg('charbg', true), // 角色页使用自带背景做壁纸
    heimu:   getCfg('heimu', false), // 自动展示黑幕（剧透遮罩）默认不开
    pos:     getCfg('pos', '')     // 悬浮球位置 "x,y"
  };

  var STYLE_ID = 'ys-liquidglass-style';
  var PANEL_STYLE_ID = 'ys-lg-panel-style';

  // 十六进制转 rgb 分量，避免 color-mix 兼容性问题
  function rgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* =========================================================================
   * 0.5 自定义壁纸（静态图片 / 动态视频）
   *     借鉴 Qwen Studio Beaufity：大文件 Blob 存 IndexedDB，
   *     支持明暗独立壁纸、透明度遮罩，刷新后自动恢复。
   * =======================================================================*/
  var WALL_DB = 'ys_lg_wallpaper', WALL_STORE = 'bg', WALL_VER = 1;

  function openWallDB() {
    return new Promise(function (resolve, reject) {
      try {
        var req = indexedDB.open(WALL_DB, WALL_VER);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(WALL_STORE)) db.createObjectStore(WALL_STORE);
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }
  function idbPut(key, val) {
    return openWallDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WALL_STORE, 'readwrite');
        tx.objectStore(WALL_STORE).put(val, key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    }).catch(function (e) { console.warn('[原神美化] 壁纸保存失败', e); });
  }
  function idbGet(key) {
    return openWallDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WALL_STORE, 'readonly');
        var req = tx.objectStore(WALL_STORE).get(key);
        req.onsuccess = function () { db.close(); resolve(req.result || null); };
        req.onerror = function () { db.close(); reject(req.error); };
      });
    }).catch(function () { return null; });
  }
  function idbDelete(key) {
    return openWallDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WALL_STORE, 'readwrite');
        tx.objectStore(WALL_STORE).delete(key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    }).catch(function () {});
  }

  // 壁纸配置（类型/透明度/明暗独立），存 GM
  function getWallDual() { var v = getCfg('bgdual', false); return v === true || v === 'true' || v === 1 || v === '1'; }
  function setWallDual(v) { setCfg('bgdual', v ? '1' : '0'); }
  function getWallOpacity() { var v = parseFloat(getCfg('bgopacity', 1)); return isNaN(v) ? 1 : v; }
  function setWallOpacity(v) { setCfg('bgopacity', v); }
  function isDarkActive() { return document.documentElement.classList.contains('ys-lg-dark'); }
  // 面板中「自动展示黑幕/白幕」文案随明暗模式切换
  function syncHeimuLabel() {
    var sw = document.getElementById('lg-heimu');
    if (!sw || !sw.parentElement) return;
    var label = sw.parentElement.querySelector('span');
    if (label) label.textContent = isDarkActive() ? '自动展示白幕' : '自动展示黑幕';
  }
  function wallTypeKey() {
    if (getWallDual()) return isDarkActive() ? 'bgtype_dark' : 'bgtype_light';
    return 'bgtype';
  }
  function getWallType() { return getCfg(wallTypeKey(), ''); }
  function setWallType(t) { setCfg(wallTypeKey(), t); }
  function wallIdbKey(base) {
    if (getWallDual()) return base + '_' + (isDarkActive() ? 'dark' : 'light');
    return base;
  }

  var _wallUrl = null;
  var wallActive = false; // 运行时：当前是否显示自定义壁纸
  var WALL_STYLE_ID = 'ys-lg-wallpaper-style';

  /* =========================================================================
   * 0.6 角色页自带背景做壁纸
   *     原站给角色/武器等页面在 body 上铺了主题背景图，默认渐变规则
   *     （html body{background-image:none}）会把它压掉。这里在注入主样式
     *     之前先捕获原背景 URL，开关开启且为角色页时用 ::before 层挂回：
     *     固定封面 + 明暗蒙版，保证玻璃卡可读性。
   * =======================================================================*/
  var charBgUrl = '';      // 原站 body 背景图 URL（注入前捕获）
  var isCharPage = false;  // 是否角色页（含立绘 resp-tabs）
  function captureCharBg() {
    try {
      var cs = getComputedStyle(document.body);
      var bi = cs.backgroundImage || '';
      /* 只认「单层图片」主题背景：带渐变（如首页暗色遮罩+纹理）的排除 */
      if (!bi || bi.indexOf('gradient') !== -1 || bi.indexOf(',') !== -1) return;
      /* 纹理平铺（repeat）与非固定（scroll）也排除，只收 no-repeat+cover+fixed 的大图 */
      if ((cs.backgroundRepeat || '').indexOf('no-repeat') === -1) return;
      if ((cs.backgroundAttachment || '').indexOf('fixed') === -1) return;
      var m = bi.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/);
      if (m) charBgUrl = m[1];
      if (document.querySelector('.resp-tabs')) isCharPage = true;
    } catch (e) {}
  }
  function applyCharBg() {
    var on = state.charbg && isCharPage && charBgUrl;
    if (on) {
      document.documentElement.style.setProperty('--yslg-char-bg', 'url("' + charBgUrl + '")');
      document.documentElement.classList.add('ys-lg-charbg');
    } else {
      document.documentElement.classList.remove('ys-lg-charbg');
    }
  }

  // 壁纸显隐所需的背景透明规则独立注入，确保即使关闭美化也能显示壁纸
  function ensureWallStyle() {
    if (document.getElementById(WALL_STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = WALL_STYLE_ID;
    s.textContent = 'html.ys-lg-wallpaper body::before{background:none!important;}' +
                    'html.ys-lg-wallpaper,html.ys-lg-wallpaper body{background-color:transparent!important;}';
    (document.head || document.documentElement).appendChild(s);
  }
  function updateWallStatus() {
    var el = document.getElementById('lg-wall-status');
    if (!el) return;
    var type = getWallType();
    var dual = getWallDual();
    var prefix = dual ? (isDarkActive() ? '[暗] ' : '[亮] ') : '';
    el.textContent = prefix + (type === 'image' ? '当前：静态图片壁纸' :
                               type === 'video' ? '当前：动态视频壁纸' : '当前：默认渐变');
  }

  function revokeWallUrl() {
    if (_wallUrl) { try { URL.revokeObjectURL(_wallUrl); } catch (e) {} _wallUrl = null; }
  }
  function removeWallImageLayer() {
    var el = document.getElementById('ys-lg-wallpaper');
    if (el) el.remove();
  }
  function removeWallVideoLayer() {
    var v = document.getElementById('ys-lg-wallpaper-video');
    if (v) { try { v.pause(); v.src = ''; } catch (e) {} v.remove(); }
  }
  function removeWallMask() {
    var m = document.getElementById('ys-lg-wallpaper-mask');
    if (m) m.remove();
  }
  function ensureWallMask(opacity) {
    var m = document.getElementById('ys-lg-wallpaper-mask');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ys-lg-wallpaper-mask';
      m.style.cssText = 'position:fixed!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:-1!important;';
      (document.documentElement || document.body).appendChild(m);
    }
    var alpha = 1 - opacity;
    var dark = isDarkActive();
    m.style.setProperty('background', dark ? 'rgba(10,14,28,' + alpha + ')' : 'rgba(255,255,255,' + alpha + ')', 'important');
  }
  function markWallActive(on) {
    wallActive = !!on;
    if (on) {
      document.documentElement.classList.add('ys-lg-wallpaper');
      ensureWallStyle();
    } else {
      document.documentElement.classList.remove('ys-lg-wallpaper');
    }
    // 壁纸显隐影响默认渐变背景，需要重建主样式
    applyStyle();
    updateWallStatus();
  }
  function applyWallImage(url, opacity) {
    removeWallVideoLayer(); revokeWallUrl(); _wallUrl = url;
    var layer = document.getElementById('ys-lg-wallpaper');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'ys-lg-wallpaper';
      layer.style.cssText = 'position:fixed!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:-2!important;';
      (document.documentElement || document.body).appendChild(layer);
    }
    layer.style.setProperty('background-image', 'url("' + url + '")', 'important');
    layer.style.setProperty('background-size', 'cover', 'important');
    layer.style.setProperty('background-position', 'center', 'important');
    layer.style.setProperty('background-repeat', 'no-repeat', 'important');
    ensureWallMask(opacity);
    markWallActive(true);
  }
  function applyWallVideo(url, opacity) {
    removeWallImageLayer(); revokeWallUrl(); _wallUrl = url;
    var v = document.getElementById('ys-lg-wallpaper-video');
    if (!v) {
      v = document.createElement('video');
      v.id = 'ys-lg-wallpaper-video';
      v.setAttribute('autoplay', '');
      v.setAttribute('loop', '');
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.muted = true;
      try { v.disablePictureInPicture = true; } catch (e) {}
      v.style.cssText = 'position:fixed!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;object-fit:cover!important;pointer-events:none!important;z-index:-2!important;';
      (document.documentElement || document.body).appendChild(v);
    }
    v.src = url;
    v.volume = 0;
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    ensureWallMask(opacity);
    markWallActive(true);
  }
  function clearWallpaper() {
    revokeWallUrl();
    removeWallImageLayer();
    removeWallVideoLayer();
    removeWallMask();
    markWallActive(false);
  }
  // 从 IndexedDB 恢复当前壁纸（页面加载 / 明暗切换时调用）
  function restoreWallpaper() {
    var type = getWallType();
    if (type !== 'image' && type !== 'video') {
      clearWallpaper();
      return;
    }
    idbGet(wallIdbKey(type)).then(function (blob) {
      if (!blob) { clearWallpaper(); return; }
      var url = URL.createObjectURL(blob);
      if (type === 'image') applyWallImage(url, getWallOpacity());
      else applyWallVideo(url, getWallOpacity());
    });
  }

  /* =========================================================================
   * 1. 生成 CSS
   *    策略：内容区用「半透明背景模拟玻璃」，保证文字不被 backdrop-filter 模糊；
   *          仅导航栏 / 抽屉 / 悬浮面板等文字少的区域使用真实 backdrop-filter。
   * =======================================================================*/
  function buildCSS() {
    var t = THEMES[state.theme] || THEMES.teyvat;
    var b = state.blur;
    var c1 = t.c1, c2 = t.c2, c3 = t.c3;

    // iOS 上把内容区模糊系数降为 0（仅保留半透明背景），杜绝文字发虚
    var contentBlur = IS_WEBKIT ? 0 : Math.max(4, Math.round(b / 2));

    return `
/* ---------- 主题变量 ---------- */
:root {
  --lg-c1:${c1}; --lg-c2:${c2}; --lg-c3:${c3};
  --lg-blur:${b}px;
  --lg-radius:18px;
  --lg-glass-bg:rgba(255,255,255,0.62);
  --lg-glass-bg-2:rgba(255,255,255,0.78);
  --lg-stroke:rgba(255,255,255,0.75);
  --lg-stroke-soft:rgba(255,255,255,0.55);
  --lg-shadow:0 8px 28px rgba(28,36,72,0.16);
  --lg-inset:inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(0,0,0,0.03);
  --lg-text:#2b3044;
  --lg-text-mute:#5c6377;
  --lg-link:${c1};
  --lg-icon:${c1};
}
html.ys-lg-dark {
  --lg-glass-bg:rgba(20,25,44,0.72);
  --lg-glass-bg-2:rgba(24,30,52,0.86);
  --lg-stroke:rgba(255,255,255,0.16);
  --lg-stroke-soft:rgba(255,255,255,0.10);
  --lg-shadow:0 10px 34px rgba(0,0,0,0.5);
  --lg-inset:inset 0 1px 0 rgba(255,255,255,0.10), inset 0 -1px 0 rgba(0,0,0,0.3);
  --lg-text:#eef1fa;
  --lg-text-mute:#b7bfd4;
  --lg-link:${c3};
  --lg-icon:#f2f5ff;
}

/* ---------- 隐藏顶部「打开哔哩哔哩客户端」下载横幅（可用面板开关恢复） ---------- */
html.ys-lg-hideapp #wikiToapp,
html.ys-lg-hideapp .app-download-bar,
html.ys-lg-hideapp #biliGameHeader {
  display: none !important;
}

/* ---------- 全局背景（固定渐变，不影响子层文字） ----------
   站点给 body 平铺了米黄纹理图，且绘制在 body::before 渐变层之上，
   必须显式去掉，否则整页透着一层米黄。 */
html body { background-image: none !important; }
body {
  -webkit-font-smoothing: antialiased !important;
  -webkit-text-size-adjust: 100% !important;
}
body::before {
  content:""; position:fixed; inset:0; z-index:-2; pointer-events:none;
  background:
    radial-gradient(1000px 640px at 8% -8%, ${rgba(c1,0.30)}, transparent 60%),
    radial-gradient(900px 620px at 94% 4%, ${rgba(c2,0.26)}, transparent 62%),
    radial-gradient(820px 700px at 50% 108%, ${rgba(c3,0.22)}, transparent 62%),
    linear-gradient(135deg,#eef2fb 0%,#e6ebf7 48%,#f4eef9 100%);
}
html.ys-lg-dark body::before {
  background:
    radial-gradient(1000px 640px at 8% -8%, ${rgba(c1,0.24)}, transparent 60%),
    radial-gradient(900px 620px at 94% 4%, ${rgba(c2,0.22)}, transparent 62%),
    linear-gradient(135deg,#0c1020 0%,#12172b 55%,#0b0f1d 100%);
}
/* 自定义壁纸生效时：隐藏默认渐变，页面背景透明，让壁纸透出 */
html.ys-lg-wallpaper body::before { background: none !important; }
html.ys-lg-wallpaper body,
html.ys-lg-wallpaper { background-color: transparent !important; }

/* ---------- 角色页自带背景做壁纸 ----------
   原站 body 主题图经捕获后挂回 ::before 固定封面层，
   叠加明暗蒙版保证玻璃卡可读；自定义壁纸激活时不参与。 */
html.ys-lg-charbg:not(.ys-lg-wallpaper) body::before {
  background-image:
    linear-gradient(rgba(242, 245, 251, .46), rgba(242, 245, 251, .46)),
    var(--yslg-char-bg) !important;
  background-size: auto, cover !important;
  background-position: center top !important;
  background-attachment: scroll, fixed !important;
  background-repeat: no-repeat !important;
}
html.ys-lg-dark.ys-lg-charbg:not(.ys-lg-wallpaper) body::before {
  background-image:
    linear-gradient(rgba(9, 12, 24, .58), rgba(9, 12, 24, .58)),
    var(--yslg-char-bg) !important;
}

/* ---------- 黑幕自动展示 ----------
   开启后 .heimu 剧透遮罩的文字常显白色，无需悬停 */
html.ys-lg-heimu .heimu,
html.ys-lg-heimu .heimu a,
html.ys-lg-heimu a .heimu,
html.ys-lg-heimu .heimu * {
  color: #fff !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, .35);
}
/* 暗色模式下「黑幕」反转为「白幕」：白底白字隐藏，悬停或自动展示时深字 */
html.ys-lg-dark .heimu,
html.ys-lg-dark .heimu a,
html.ys-lg-dark a .heimu {
  background: #f3f4f8 !important;
  color: #f3f4f8 !important;
}
html.ys-lg-dark .heimu:hover,
html.ys-lg-dark .heimu:hover a,
html.ys-lg-dark a .heimu:hover { color: #161a2a !important; }
html.ys-lg-dark.ys-lg-heimu .heimu,
html.ys-lg-dark.ys-lg-heimu .heimu a,
html.ys-lg-dark.ys-lg-heimu a .heimu,
html.ys-lg-dark.ys-lg-heimu .heimu * {
  background: #f3f4f8 !important;
  color: #161a2a !important;
  text-shadow: none !important;
}

/* ---------- 自定义顶栏：隐藏官方按钮，自建药丸玻璃顶栏 ----------
   顺序：菜单（最左）、搜索、页标题、通知（最右）。
   官方顶栏 DOM 保留但整体隐藏，仅用于转发按钮点击，不再参与视觉。 */
html.ys-lg-custombar .wiki-header.navbar,
html.ys-lg-custombar .wiki-header.navbar .nav-head { display: none !important; }
html.ys-lg-custombar #biliGameHeader { display: none !important; }
/* 电脑版哔哩哔哩游戏顶栏（主站/首页/排行榜/大会员礼包…）：真实 DOM 是 class，
   原 #biliGameHeader 选择器匹配不到，这里按真实类名整条隐藏。 */
html.ys-lg-custombar .bili-game-header-nav,
html.ys-lg-custombar .bili-game-header-nav-bar,
html.ys-lg-custombar .bili-game-header-nav-main { display: none !important; }

#yslg-topbar {
  position: fixed; top: 8px; left: 10px; right: 10px; z-index: 9999;
  height: 46px; display: flex; align-items: center; gap: 2px;
  padding: 0 8px; box-sizing: border-box;
  background: var(--lg-glass-bg-2) !important;
  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(160%);
  backdrop-filter: blur(var(--lg-blur)) saturate(160%);
  border: 1px solid var(--lg-stroke) !important;
  border-radius: 999px !important;
  box-shadow: var(--lg-shadow), var(--lg-inset) !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  color: var(--lg-text);
  -webkit-tap-highlight-color: transparent;
}
#yslg-topbar .yslg-btn {
  flex: 0 0 auto; width: 38px; height: 38px; border: 0; padding: 0; margin: 0;
  display: flex; align-items: center; justify-content: center;
  background: transparent; color: var(--lg-icon); cursor: pointer;
  border-radius: 50%; -webkit-tap-highlight-color: transparent;
}
#yslg-topbar .yslg-btn:active { background: rgba(127,127,127,.20); }
#yslg-topbar .yslg-btn svg {
  width: 22px; height: 22px; fill: none; stroke: var(--lg-icon);
  stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round;
}
/* 汉堡菜单：三条横线上下堆叠（外形像汉堡，故俗称“汉堡键”）。
   按钮默认是横向 flex，这里必须改成纵向，否则三条线会被挤成一排。 */
#yslg-topbar .yslg-menu {
  flex-direction: column;
  justify-content: center;
  align-items: center;
}
#yslg-topbar .yslg-menu i {
  display: block; width: 20px; height: 2px; border-radius: 2px;
  background: var(--lg-icon); margin: 2.5px 0;
  flex: 0 0 auto;
}
/* 标题相对整个顶栏绝对居中：左侧有菜单+搜索两个按钮、右侧只有通知一个，
   若用 flex:1 只会居中于剩余空间而偏左，故改用绝对定位对齐顶栏几何中心。 */
#yslg-topbar .yslg-title {
  position: absolute; left: 50%; transform: translateX(-50%);
  max-width: calc(100% - 200px); margin: 0; text-align: center;
  font-size: 15px; font-weight: 600; color: var(--lg-text);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  pointer-events: none;
}
/* 标题脱离 flex 流后，通知按钮需自动推到最右 */
#yslg-topbar .yslg-note { position: relative; margin-left: auto; }
#yslg-topbar .yslg-badge {
  position: absolute; top: 7px; right: 7px; width: 7px; height: 7px;
  border-radius: 50%; background: #ff4d4f; display: none;
}
#yslg-topbar .yslg-badge.show { display: block; }
/* 固定顶栏占位，避免遮挡正文 */
html.ys-lg-custombar body { padding-top: 46px !important; }
html.ys-lg-custombar #content.mw-body { margin-top: 8px !important; }

/* ---------- 展开式搜索栏：点击搜索键从左侧非线性推开，盖住标题 ---------- */
#yslg-topbar .yslg-title,
#yslg-topbar #yslg-search {
  transition: opacity .24s ease, transform .4s cubic-bezier(.34,1.56,.64,1);
}
/* 展开态：标题淡出下移，搜索图标被推向左侧并缩小淡出 */
#yslg-topbar.yslg-searching .yslg-title {
  opacity: 0; transform: translateX(-50%) translateY(-8px) scale(.94);
}
#yslg-topbar.yslg-searching #yslg-search {
  opacity: 0; transform: translateX(-12px) scale(.7); pointer-events: none;
}
/* 搜索栏本体：absolutely 覆盖标题区，从搜索键位置向左为轴弹性展开 */
#yslg-topbar .yslg-searchbar {
  position: absolute; left: 49px; right: 47px; top: 4px; height: 38px;
  display: flex; align-items: center; gap: 6px; padding: 0 6px 0 12px;
  box-sizing: border-box; border-radius: 999px !important;
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke) !important;
  box-shadow: var(--lg-inset) !important;
  transform: scaleX(0); transform-origin: left center;
  opacity: 0; pointer-events: none;
  transition: transform .46s cubic-bezier(.34,1.56,.64,1), opacity .26s ease;
}
#yslg-topbar.yslg-searching .yslg-searchbar {
  transform: scaleX(1); opacity: 1; pointer-events: auto;
}
/* 栏内图标与输入框：展开时淡入（展开过程中的轻微压扁即“推开”观感，无需补偿） */
#yslg-topbar .yslg-searchbar .yslg-sb-inner {
  display: flex; align-items: center; gap: 6px; width: 100%;
  opacity: 0; transition: opacity .2s ease .14s;
}
#yslg-topbar.yslg-searching .yslg-searchbar .yslg-sb-inner { opacity: 1; }
#yslg-topbar .yslg-searchbar .yslg-sb-ico {
  flex: 0 0 auto; width: 18px; height: 18px;
  fill: none; stroke: var(--lg-icon); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round;
}
#yslg-topbar .yslg-searchbar input {
  flex: 1 1 auto; min-width: 0; background: transparent !important;
  border: none !important; outline: none !important;
  color: var(--lg-text) !important; font-size: 14px;
  -webkit-appearance: none; appearance: none;
}
#yslg-topbar .yslg-searchbar input::placeholder { color: var(--lg-text-mute) !important; }
#yslg-topbar .yslg-searchbar .yslg-sb-go {
  flex: 0 0 auto; width: 30px; height: 30px; border: 0; padding: 0; margin: 0;
  border-radius: 50%; cursor: pointer;
  background: linear-gradient(135deg, var(--lg-c1), var(--lg-c2)) !important;
  display: flex; align-items: center; justify-content: center;
}
#yslg-topbar .yslg-searchbar .yslg-sb-go svg {
  width: 16px; height: 16px; fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round;
}

/* ---------- 内容区：半透明背景模拟玻璃，不启用 backdrop-filter，避免文字发虚 ---------- */
#content.mw-body {
  background: var(--lg-glass-bg) !important;
  -webkit-backdrop-filter: blur(${contentBlur}px);
  backdrop-filter: blur(${contentBlur}px);
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: var(--lg-radius) !important;
  box-shadow: var(--lg-shadow), var(--lg-inset) !important;
  padding: 16px 18px !important;
  margin-top: 16px !important;
  color: var(--lg-text) !important;
}
#headBox { border-bottom: 1px solid var(--lg-stroke-soft) !important; padding-bottom: 10px; }
#headBox h1.firstHeading { color: var(--lg-text) !important; text-shadow: none !important; }
#headBox .serve-msg, #headBox .pc-serve-msg, #headBox .serve-name, #headBox .serve-cont { color: var(--lg-text-mute) !important; }
.user-btn span {
  background: var(--lg-glass-bg-2) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  color: var(--lg-text) !important;
}

/* ---------- 首页信息盒 ---------- */
.sy-box-1, .sy-box-2, .sy-box-1-n {
  background: var(--lg-glass-bg-2) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: var(--lg-radius) !important;
  box-shadow: var(--lg-shadow), var(--lg-inset) !important;
  padding: 12px 14px !important;
  color: var(--lg-text) !important;
}
.sy-box-1-n b, .sy-box-2 table th { color: var(--lg-text) !important; }
.sy-box-2 .bbc-n a, .sy-box-2 .bbc-n font { color: var(--lg-text) !important; }

/* 首页链接项：原站用透明色隐藏重复文字，这里强制透明，避免两份文字重叠。不碰 display 与 float。 */
#content .home-an1 a, span.home-an1 > a, .home-an1 a { color: transparent !important; }
.home-an1 font { color: #333 !important; }
html.ys-lg-dark .home-an1 font { color: #e8ecf7 !important; }

/* ---------- 角色卡片：保留原渐变，仅加玻璃描边与悬浮 ---------- */
.box-bg, .home-box-tag { border-radius: 14px !important; transition: transform .25s, box-shadow .25s; }
@media (hover:hover) {
  .box-bg:hover, .home-box-tag:hover {
    transform: translateY(-5px) scale(1.015);
    box-shadow: 0 16px 36px rgba(28,36,72,.28), 0 0 0 1px var(--lg-stroke) !important;
  }
}
.home-box-tag-2 { border-top: 1px solid var(--lg-stroke-soft) !important; }
.home-box-tag-2 a font { color: var(--lg-text) !important; }

/* ---------- 专题标题（保留可读对比度） ---------- */
.BOX-zt, .BOX-N, .BOX-title-2 { color: var(--lg-link) !important; font-weight: 700; }
/* 原站内联 color:#333 在浅色玻璃上仍可读，强制主题色仅在深色模式生效 */
html.ys-lg-dark .BOX-zt, html.ys-lg-dark .BOX-N, html.ys-lg-dark .BOX-title-2 {
  color: var(--lg-c3) !important;
}

/* ---------- 排行榜 / 列表 ---------- */
.rank-item, .rank-item-detail {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  padding: 8px !important;
  box-shadow: var(--lg-inset);
}
.rank-item-detail-wrap, .image-wrap, .detail-pic img { border-radius: 10px !important; }
.des-name { color: var(--lg-link) !important; font-weight: 700; }
.des-content, .detail-des { color: var(--lg-text-mute) !important; }
.tab-panel, .resp-tab-content {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
}
.wiki-header .active a, .bili-list-style .active a {
  background: linear-gradient(135deg,var(--lg-c1),var(--lg-c2)) !important;
  color: #fff !important; border-radius: 10px !important;
}

/* ---------- 原站黄色 / 米色卡片全面玻璃化 ----------
   说明：这些元素在原站是纯色块（米黄 #F6F0E5、#F8F3EF、标签栏 #ECE5D8、紫色头像 #9245e6 等）。
   一律改为半透明玻璃底色，不启用真实 backdrop-filter，避免 iOS/WebKit 文字发虚。 */
#mw-content-text,
.resp-tabs-list,
.sy-box-1, .sy-box-l,
.top-news, .about-site-des,
#catlinks, .catlinks {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
}
/* 主内容容器保留较少内边距，避免布局被撑破 */
#mw-content-text { padding: 12px !important; }
.resp-tabs-list { padding: 4px !important; }
/* 标签栏内的元素文字 */
.resp-tabs-list .tab-panel { border-radius: 8px !important; }
/* 头像小方块：保留原色相但降低饱和并玻璃化，圆角统一 */
.itemSmall {
  background: linear-gradient(135deg, ${rgba(c2,0.55)}, ${rgba(c1,0.55)}) !important;
  border: 1px solid var(--lg-stroke) !important;
  border-radius: 10px !important;
  box-shadow: var(--lg-inset) !important;
}
/* 棕色 / 杂色 span 色块 */
.span, span.SPAN, .SPAN {
  background: ${rgba(c3,0.35)} !important;
  border-radius: 8px !important;
}
/* 侧栏菜单二三级深色块玻璃化 */
/* ---------- 暗色模式：汉堡侧栏黑底白字 ---------- */
html.ys-lg-dark .mw-nav-menu {
  background: #0f121c !important;
  color: #e8ecf7 !important;
  border-right: 1px solid rgba(255, 255, 255, .1) !important;
  box-shadow: 8px 0 32px rgba(0, 0, 0, .45) !important;
}
html.ys-lg-dark .mw-nav-menu *,
html.ys-lg-dark .mw-nav-menu a,
html.ys-lg-dark .mw-nav-menu li,
html.ys-lg-dark .mw-nav-menu span,
html.ys-lg-dark .mw-nav-menu div {
  color: #e8ecf7 !important;
}
html.ys-lg-dark .mw-nav-menu .mw-menu-title,
html.ys-lg-dark .mw-nav-menu .mw-li-menu-1 {
  border-bottom-color: rgba(255, 255, 255, .08) !important;
}
/* 暗色下点开带子菜单的选项：站点默认给 .active 项和二三级菜单容器刷浅灰白底
   (rgb(242,244,246))，浅色文字落上去完全看不见。这里按真实类名强制深色玻璃底。 */
html.ys-lg-dark .mw-nav-menu li.active,
html.ys-lg-dark .mw-nav-menu .mw-li-menu-1.active,
html.ys-lg-dark .mw-nav-menu .mw-li-menu-2.active,
html.ys-lg-dark .mw-nav-menu .mw-ul-menu-2,
html.ys-lg-dark .mw-nav-menu .mw-ul-menu-3,
html.ys-lg-dark .mw-nav-menu .wiki-menu-ul-2 {
  background: rgba(24, 30, 52, .92) !important;
}
/* 侧栏「原神WIKI」logo 在暗色下保持原样，不做反色/滤镜 */
html.ys-lg-dark .mw-nav-menu .nav-logo img,
html.ys-lg-dark .mw-nav-menu .nav-logo svg {
  filter: none !important;
}
html.ys-lg-dark .mw-nav-menu .nav-close {
  background: rgba(255, 255, 255, .06) !important;
  border-radius: 999px !important;
}
html.ys-lg-dark .mw-nav-menu a:hover { color: #9db8ff !important; }
html.ys-lg-dark .bwiki-sns-wrap {
  background: #0f121c !important;
  border-top: 1px solid rgba(255, 255, 255, .08) !important;
}

.wiki-menu-li-2, .wiki-menu-li-3, .wiki-menu-ul-2 {
  background: var(--lg-glass-bg) !important;
  border-radius: 10px !important;
}
/* 更新 / 标签小徽章 */
.fl.log-label, .bili-label-pink {
  background: linear-gradient(135deg, var(--lg-c1), var(--lg-c2)) !important;
  color: #fff !important; border-radius: 6px !important;
}
/* 大事记、标题类文字 */
.kan, .sy-title-4 { color: var(--lg-link) !important; }

/* ---------- 移动端抽屉菜单（上一版遗漏，本次补齐） ---------- */
.mobile-nav-menu {
  background: var(--lg-glass-bg-2) !important;
  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(160%);
  backdrop-filter: blur(var(--lg-blur)) saturate(160%);
  box-shadow: 8px 0 32px rgba(0,0,0,.22) !important;
  color: var(--lg-text) !important;
}
.mobile-nav-menu .menutop {
  background: linear-gradient(135deg, ${rgba(c1,0.55)}, ${rgba(c2,0.55)}) !important;
  border-bottom: 1px solid var(--lg-stroke) !important;
}
.mobile-nav-menu .menu-title,
.mobile-nav-menu .menu-title-1 { color: var(--lg-text) !important; text-shadow: none !important; }
.mobile-nav-menu .li-menu-1, .mobile-nav-menu .li-menu-2, .mobile-nav-menu .li-menu-3 {
  border-bottom: 1px solid var(--lg-stroke-soft) !important;
}
.mobile-nav-menu .li-menu-1 > a {
  background: rgba(255,255,255,.16) !important;
  border-radius: 10px !important;
  margin: 4px 8px !important;
}
html.ys-lg-dark .mobile-nav-menu .li-menu-1 > a { background: rgba(255,255,255,.06) !important; }
.mobile-nav-menu .active > a, .mobile-nav-menu .li-menu-1.open > a {
  background: linear-gradient(135deg,var(--lg-c1),var(--lg-c2)) !important;
  color: #fff !important;
}

/* ---------- 顶部公告：按用户要求整块删除 ---------- */
.top-tg { display: none !important; }
/* 滚动时弹出的「App内打开」推广悬浮条 */
.btn-open-app { display: none !important; }

/* ---------- 页脚（bilibili游戏行整行移除） ---------- */
.footer-public { display: none !important; }

/* ---------- 搜索框 / 按钮 ---------- */
#searchInput, input[type="text"], input[type="search"] {
  background: var(--lg-glass-bg-2) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  color: var(--lg-text) !important;
  padding: 6px 12px !important; outline: none;
}
#searchInput:focus, input:focus { border-color: var(--lg-c1) !important; box-shadow: 0 0 0 3px ${rgba(c1,0.2)} !important; }
#p-cactions .vectorMenu h3, .firstHeadingTools h3 {
  background: var(--lg-glass-bg-2) !important; border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important; color: var(--lg-text) !important;
}
#p-cactions .menu li a, .firstHeadingTools a { color: var(--lg-text) !important; }

/* ---------- 链接与正文 ----------
   .home-an1 a 已被上面 !important 规则强制透明，这里全局着色不会影响它。 */
#content .mw-parser-output a { color: var(--lg-link); }
#content p, #content li, #content td, #content th { color: var(--lg-text); }

/* ---------- 滚动条 ---------- */
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: rgba(0,0,0,.04); }
::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg,var(--lg-c1),var(--lg-c2));
  border-radius: 999px; border: 2px solid transparent; background-clip: padding-box;
}

/* ---------- 移动端适配 ---------- */
@media (max-width:768px) {
  #content.mw-body { padding: 12px !important; margin-top: 12px !important; }
  .sy-box-1, .sy-box-2, .sy-box-1-n { padding: 10px !important; }
  .home-an1 { padding: 3px 6px !important; }
  .box-bg, .home-box-tag { border-radius: 12px !important; }
}

/* ---------- 登录弹窗：b站 Mini 登录框玻璃化 ----------
   .bili-mini-mask 为全屏遮罩（fixed, z-index 10010），.bili-mini-content-wp 为白色卡片。
   WebKit 大内容区不启用真实 backdrop-filter，用半透明背景模拟，避免文字发虚。 */
.bili-mini-mask {
  background: rgba(18,22,40,0.52) !important;
  -webkit-backdrop-filter: blur(${IS_WEBKIT ? 0 : 6}px) saturate(140%);
  backdrop-filter: blur(${IS_WEBKIT ? 0 : 6}px) saturate(140%);
}
html.ys-lg-dark .bili-mini-mask { background: rgba(6,8,18,0.66) !important; }

.bili-mini-content-wp {
  /* 用较实的底色盖住背后页面卡片，避免毛玻璃透出杂乱图标；仍保留轻微透明与模糊 */
  background: rgba(246,248,255,0.94) !important;
  -webkit-backdrop-filter: blur(${IS_WEBKIT ? 0 : Math.round(b / 2)}px) saturate(150%);
  backdrop-filter: blur(${IS_WEBKIT ? 0 : Math.round(b / 2)}px) saturate(150%);
  border: 1px solid var(--lg-stroke) !important;
  border-radius: 24px !important;
  box-shadow: var(--lg-shadow), var(--lg-inset) !important;
  color: var(--lg-text) !important;
  overflow: hidden !important;
}
html.ys-lg-dark .bili-mini-content-wp {
  background: rgba(20,25,44,0.96) !important;
}
/* 关闭图标 */
.bili-mini-close-icon {
  filter: var(--lg-icon-filter, none) !important;
  color: var(--lg-icon) !important;
}
html.ys-lg-dark .bili-mini-close-icon { filter: brightness(0) invert(1) !important; }
/* 二维码区标题 / 说明 */
.bili-mini-content-wp .login-scan-title,
.bili-mini-content-wp .login-scan-desc {
  color: var(--lg-text) !important;
}
.bili-mini-content-wp .login-scan-desc { color: var(--lg-text-mute) !important; }
/* 分割线 */
.bili-mini-content-wp .bili-mini-line {
  background: var(--lg-stroke-soft) !important;
}
/* tab 切换（密码登录 / 短信登录）— 原站带 Vue 作用域属性，需带属性选择器才能压过 */
.bili-mini-content-wp .login-tab-item,
.bili-mini-content-wp .login-tab-item[data-v-b1ffb674] { color: var(--lg-text-mute) !important; }
.bili-mini-content-wp .login-tab-item.active-tab,
.bili-mini-content-wp .login-tab-item.active-tab[data-v-b1ffb674] { color: var(--lg-link) !important; font-weight: 700 !important; }
.bili-mini-content-wp .login-tab-line,
.bili-mini-content-wp .login-tab-line[data-v-b1ffb674] { background: var(--lg-link) !important; }
/* 表单输入框：亮色用更淡的玻璃底 + 描边，避免与白卡片糊成一片；暗色用深色玻璃底 */
.bili-mini-content-wp .form__item,
.bili-mini-content-wp .body__captcha-input {
  background: rgba(255,255,255,0.42) !important;
  border: 1px solid rgba(120,130,170,.28) !important;
  border-radius: 12px !important;
  color: var(--lg-text) !important;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.5) !important;
}
html.ys-lg-dark .bili-mini-content-wp .form__item,
html.ys-lg-dark .bili-mini-content-wp .body__captcha-input {
  background: rgba(12,16,30,.42) !important;
  border-color: rgba(255,255,255,.16) !important;
}
.bili-mini-content-wp .tab__form {
  border: none !important;
  box-shadow: none !important;
  background: transparent !important;
}
.bili-mini-content-wp .form__item input,
.bili-mini-content-wp .body__captcha-input input {
  background: transparent !important;
  color: var(--lg-text) !important;
  -webkit-text-fill-color: var(--lg-text) !important;
  /* 原站用 1000px 白色 inset 阴影撑出纯白胶囊，必须清掉，否则透明背景无效 */
  box-shadow: none !important;
  /* 原站 input 还带白色 1px 边框，暗色玻璃下会显出杂乱白框，一并清掉 */
  border: none !important;
  outline: none !important;
  -webkit-appearance: none !important;
  appearance: none !important;
}
.bili-mini-content-wp .form__item input::placeholder,
.bili-mini-content-wp .body__captcha-input input::placeholder { color: var(--lg-text-mute) !important; }
.bili-mini-content-wp .form_info,
.bili-mini-content-wp .form__separator-line { color: var(--lg-text-mute) !important; border-color: var(--lg-stroke-soft) !important; }
.bili-mini-content-wp .pwd-recovery, .bili-mini-content-wp .forget-tip { color: var(--lg-link) !important; }
.bili-mini-content-wp .eye-btn, .bili-mini-content-wp .scan-tips-icon { filter: var(--lg-icon-filter, none) !important; }
html.ys-lg-dark .bili-mini-content-wp .eye-btn,
html.ys-lg-dark .bili-mini-content-wp .scan-tips-icon { filter: brightness(0) invert(1) !important; opacity: .75 !important; }
/* 主按钮：主题渐变。原站是 Vue 组件 .btn_primary[data-v-41f05b92]，
   disabled 态还带 !important，故必须用同等属性选择器 + !important 覆盖。 */
.bili-mini-content-wp .btn_primary,
.bili-mini-content-wp .btn_primary[data-v-41f05b92] {
  background: linear-gradient(135deg, var(--lg-c1), var(--lg-c2)) !important;
  color: #fff !important;
  border: none !important;
  border-radius: 14px !important;
  box-shadow: 0 8px 22px rgba(28,36,72,.22) !important;
}
.bili-mini-content-wp .btn_primary.disabled,
.bili-mini-content-wp .btn_primary.disabled[data-v-41f05b92] {
  background: linear-gradient(135deg, var(--lg-c1), var(--lg-c2)) !important;
  opacity: .55 !important;
}
.bili-mini-content-wp .btn_other,
.bili-mini-content-wp .btn_other[data-v-41f05b92] {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  color: var(--lg-text) !important;
}
html.ys-lg-dark .bili-mini-content-wp .btn_other,
html.ys-lg-dark .bili-mini-content-wp .btn_other[data-v-41f05b92] {
  background: rgba(255,255,255,.08) !important;
  border-color: rgba(255,255,255,.18) !important;
  color: var(--lg-text) !important;
}
/* 协议文字与链接 */
.bili-mini-content-wp .login-agreement-wp,
.bili-mini-content-wp .link_word { color: var(--lg-text-mute) !important; }
.bili-mini-content-wp .login-agreement-wp a,
.bili-mini-content-wp .link_word a { color: var(--lg-link) !important; }

/* ---------- 文章页：按用户标注清理冗余模块 ----------
   删除：标题工具里的 WIKI功能 菜单（刷历编）、面包屑工具(阅编刷历)、
        页面贡献者、底部橙色提示框、评论区「打开App」横幅、评论设置齿轮。
   保留：标题旁的 阅读量 / 更新日期 / 最新编辑 信息条（词条元信息）。 */
#firstHeadingTools #p-cactions,
#bread-edit,
#biliContributors,
.bg-snm,
#flowthread .ad-put-ui,
#avatarSet { display: none !important; }
/* 标题旁「刷 | 历 | 编」快捷工具条仍隐藏 */
#firstHeadingTools .user-btn { display: none !important; }
/* 词条元信息条（阅读量 · 更新日期 · 最新编辑）：玻璃药丸样式
   注意不写 display，让原站的移动/桌面切换规则继续生效，避免两套重复显示 */
#firstHeadingTools { height: auto !important; }
#firstHeadingTools .serve-msg,
#firstHeadingTools .pc-serve-msg {
  flex-wrap: wrap;
  gap: 6px !important;
  margin: 6px 0 2px !important;
  padding: 0 !important;
}
#firstHeadingTools .serve-msg p,
#firstHeadingTools .pc-serve-msg p {
  margin: 0 !important;
  padding: 4px 10px !important;
  font-size: 12px !important;
  line-height: 1.4 !important;
  color: var(--lg-text-mute) !important;
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 999px !important;
  box-shadow: var(--lg-inset) !important;
}
#firstHeadingTools .serve-msg p *,
#firstHeadingTools .pc-serve-msg p * { color: var(--lg-text-mute) !important; }

/* ---------- 首页布局美化 ----------
   首页是定制模板（sy-* / 图标-sy / BOX-N），逐块玻璃化。 */

/* 导航宫格（角色图鉴/武器图鉴…）：格子图标原为深藏青 PNG 实底，
   提亮降饱和融入玻璃卡，文字统一主题色 */
.图标-sy {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 5px 2px 7px !important;
  transition: transform .15s ease, border-color .15s ease;
}
.图标-sy:hover { transform: translateY(-2px); }
.图标-sy img {
  border-radius: 11px !important;
  filter: brightness(1.55) saturate(.72) contrast(.9);
  opacity: .95;
}
.图标-sy a { color: var(--lg-text) !important; font-weight: 600; }
.图标-sy a:hover { color: var(--lg-link) !important; }

/* 本期Up / 祈愿 / 提瓦特时间管理 等白卡：统一玻璃卡 */
.sy-box-l {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
}
.sy-box-l > div { background: transparent !important; }
.sy-box-l div[style*="background"],
.sy-box-l div[style*="border"] {
  background: transparent !important;
  border-color: var(--lg-stroke-soft) !important;
  border-radius: 10px !important;
}

/* 攻略/推荐等 BOX-N 卡（内联 tan 边框 #AF9D7D） */
.sy-box-1 {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
}

/* 区块标题（当期活动/攻略/更新日志/本期Up…）：主题渐变玻璃横幅
   注意标题常在 .sy-box-l 内部，会被 .sy-box-l > div 的透明背景压掉，
   因此带上 .sy-box-l 上下文提高优先级 */
.sy-title-1, .sy-box-l > .sy-title-1,
.sy-title-2, .sy-box-l > .sy-title-2,
.sy-title-3, .sy-box-l > .sy-title-3,
.sy-title-4, .sy-box-l > .sy-title-4 {
  background: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)}) !important;
  color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 8px 14px !important;
  font-weight: 700 !important;
}
.sy-title-1 a, .sy-box-l > .sy-title-1 a,
.sy-title-2 a, .sy-box-l > .sy-title-2 a,
.sy-title-3 a, .sy-box-l > .sy-title-3 a,
.sy-title-4 a, .sy-box-l > .sy-title-4 a { color: var(--lg-text) !important; }

/* 区块标题（新手必看/机制/探索/其他…BOX-title-2）：主题渐变玻璃横幅，
   原为蓝色文字 + tan 色 rgb(175,157,125) 下边框 */
.BOX-title-2, .sy-box-1 > .BOX-title-2, .sy-box-l > .BOX-title-2 {
  background: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)}) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-bottom: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 8px 14px !important;
}
.BOX-title-2 a, .BOX-title-2 * { color: var(--lg-text) !important; }

/* 往期祈愿按钮：米色底是烤在 PNG 里的（往期祈愿图标.png），
   强滤镜提亮大幅降饱和 + 圆角，融入玻璃主题 */
img[alt="往期祈愿图标.png"] {
  border-radius: 999px !important;
  filter: brightness(1.42) saturate(.45) contrast(.9);
  opacity: .96;
}

/* 往期祈愿按钮（wiki-menu 按钮组件） */
.wiki-menu-li-3 {
  background: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 999px !important;
  color: var(--lg-text) !important;
  margin: 8px auto !important;
}
.wiki-menu-li-3 a,
.wiki-menu-li-3 * { color: var(--lg-text) !important; }


/* ---------- 文章页：米黄色残留清理 ----------
   H2 分区横幅原为棕 rgb(217,209,200) + 背景图；改成主题渐变玻璃横幅。 */
#mw-content-text h2 {
  background: linear-gradient(135deg, ${rgba(c1,0.16)}, ${rgba(c2,0.16)}) !important;
  background-image: none !important;
  color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 9px 14px !important;
  font-size: 16px !important;
  overflow: hidden;
}
/* 内容主容器 poke-bg 是淡米黄 rgb(248,243,239) 实底，
   透明化后露出全局渐变，正文玻璃卡片不再衬米黄。 */
html body .poke-bg { background: transparent !important; }

/* 站点对分区横幅用了高优先级背景图，这里用更专的选择器强制压掉 */
html body #mw-content-text h2,
html body #bodyContent h2 { background-image: none !important; }
#mw-content-text h2 a { color: var(--lg-text) !important; }
/* 站点对分区标题用高优先级米黄背景图：用 html body 前缀的同级渐变直接覆盖 */
html body #mw-content-text h2, html body #bodyContent h2 {
  background-image: linear-gradient(135deg, ${rgba(c1,0.16)}, ${rgba(c2,0.16)}) !important;
}

/* H3 / H4 分区标题同样是米黄背景图 + 棕字，一并玻璃化（小一号） */
html body #mw-content-text h3, html body #bodyContent h3 {
  background: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 10px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 7px 12px !important;
  font-size: 14.5px !important;
  overflow: hidden;
}
html body #mw-content-text h4, html body #bodyContent h4 {
  background: linear-gradient(135deg, ${rgba(c1,0.08)}, ${rgba(c2,0.08)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.08)}, ${rgba(c2,0.08)}) !important;
  color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 9px !important;
  padding: 6px 10px !important;
  font-size: 13.5px !important;
  overflow: hidden;
}
#mw-content-text h3 a, #mw-content-text h4 a { color: var(--lg-text) !important; }
/* 分区折叠后：原 H2 横幅在卡片内隐藏（标题条已承载文字，锚点仍可跳转） */
.ys-lg-fold-body > h2 { display: none !important; }
.ys-lg-home-fold .ys-lg-fold-body > .sy-box-1-n > .sy-title-1 { display: none !important; }
.ys-lg-fold-body > .toc { margin: 6px !important; }

/* 导航盒的米黄容器（.navigation-not-searchable）也一并透明化 */
#mw-content-text .navigation-not-searchable {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

/* ---------- 左侧竖线折叠框（ys-collapse）玻璃化 ----------
   原为生硬的 2px 彩色左竖线 + 白底；改为玻璃卡片，左竖线保留主题强调色。 */
.ys-collapse-frame {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-left: 3px solid var(--c, var(--lg-c1)) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  overflow: hidden;
}
.ys-collapse-name { background: transparent !important; }
.ys-collapse-title { color: var(--lg-text) !important; }
.ys-collapse-explain {
  border: none !important;
  color: var(--lg-text-mute) !important;
}
.ys-collapse-content {
  border: none !important;
  color: var(--lg-text) !important;
}

/* ---------- 页面导航盒（map-dh，「角色导航」那种）玻璃化 ----------
   原为深藏青实底 + 生硬左竖线；改为玻璃卡片 + 主题色左强调线。 */
.map-dh {
  background: var(--lg-glass-bg) !important;
  background-image: none !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-left: 3px solid var(--lg-c1) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
}
.map-dh-left {
  background: linear-gradient(135deg, ${rgba(c1,0.16)}, ${rgba(c2,0.16)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.16)}, ${rgba(c2,0.16)}) !important;
}
html body .map-dh a,
html body .map-dh-right a {
  color: var(--lg-link) !important;
  background: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 9px !important;
  text-shadow: none !important;
  transition: background .2s ease;
}
html body .map-dh .map-dh-an {
  background: transparent !important;
  background-image: none !important;
  text-shadow: none !important;
}
html body .map-dh a:hover .map-dh-an, html body .map-dh a:active .map-dh-an {
  background: transparent !important;
}
html body .map-dh a:hover, html body .map-dh a:active,
html body .map-dh-right a:hover, html body .map-dh-right a:active {
  background: linear-gradient(135deg, ${rgba(c1,0.24)}, ${rgba(c2,0.24)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.24)}, ${rgba(c2,0.24)}) !important;
}

/* ---------- 样式选项卡（resp-tabs：立绘 / 介绍立绘 / 抽卡立绘 等）玻璃化 ----------
   原为米黄实底 rgb(204,194,177) + 棕字；改为玻璃药丸签，选中态加亮。 */
.resp-tabs-list {
  padding: 4px 6px 0 !important;
}
.resp-tabs-list li.bili-list-style {
  background: linear-gradient(135deg, ${rgba(c1,0.10)}, ${rgba(c2,0.10)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.10)}, ${rgba(c2,0.10)}) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-bottom: none !important;
  border-radius: 10px 10px 0 0 !important;
  color: var(--lg-text-mute) !important;
  transition: background .2s ease;
}
.resp-tabs-list li.bili-list-style .tab-panel { color: var(--lg-text-mute) !important; }
.resp-tabs-list li.bili-list-style:hover .tab-panel,
.resp-tabs-list li.bili-list-style:active .tab-panel { color: var(--lg-text) !important; }
.resp-tabs-list li.active.bili-list-style,
.resp-tabs-list li.active.bili-list-style .tab-panel {
  color: var(--lg-text) !important;
}
.resp-tabs-list li.active.bili-list-style {
  background: linear-gradient(135deg, ${rgba(c1,0.30)}, ${rgba(c2,0.30)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.30)}, ${rgba(c2,0.30)}) !important;
  border-color: var(--lg-stroke) !important;
}
.resp-tab-content { background: transparent !important; }

/* ---------- 任务剧情对话分支选择框（plotBox / plotOptions）玻璃化 ----------
   原为灰边框 2px rgb(130,130,130) + 深灰实底选项条 rgb(128,128,128) 白字；
   改为玻璃外框 + 主题渐变选项条。💬 图标(img)去掉；
   选中态用实色主题渐变 + 白字，对比强烈。 */
html body .plotBox {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
}
html body .plotOptions {
  background: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.12)}, ${rgba(c2,0.12)}) !important;
  color: var(--lg-text) !important;
  text-shadow: none !important;
  border-radius: 9px !important;
  transition: background .2s ease;
}
html body .plotOptions, html body .plotOptions * { color: var(--lg-text) !important; }
/* 去掉选项条内的 💬 图标图片 */
html body .plotOptions > img { display: none !important; }
/* 悬停/按压：中档加亮 */
html body .plotOptions:hover,
html body .plotOptions:active {
  background: linear-gradient(135deg, ${rgba(c1,0.32)}, ${rgba(c2,0.32)}) !important;
  background-image: linear-gradient(135deg, ${rgba(c1,0.32)}, ${rgba(c2,0.32)}) !important;
}
/* 选中（当前分支）：实色主题渐变 + 白字，一眼可辨 */
html body .plotOptions.plotActive,
html body .plotOptions.plotActive * {
  color: #ffffff !important;
  text-shadow: 0 1px 2px rgba(0,0,0,.18) !important;
}
html body .plotOptions.plotActive {
  background: linear-gradient(135deg, ${c1}, ${c2}) !important;
  background-image: linear-gradient(135deg, ${c1}, ${c2}) !important;
  box-shadow: 0 2px 8px ${rgba(c1,0.35)} !important;
}

/* ---------- 文章页：面包屑玻璃化（首页 > ... > 当前页） ----------
   原站是内联样式 background:#fff / border:1px solid #ebccd1，用属性选择器精确命中。 */
#mw-content-text [style*="ebccd1"] {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-left: 3px solid var(--lg-c1) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 8px 12px !important;
}
#mw-content-text [style*="ebccd1"] a { color: var(--lg-link) !important; }

/* ---------- v2.4.4 全站补漏美化 ---------- */

/* 首页导航宫格图标：原为深藏青 PNG 实底，加强提亮降饱和 */
.图标-sy img {
  filter: brightness(1.72) saturate(.55) contrast(.92);
}

/* 首页列表深色圆点图标（新手教程·新.png / 祈愿·新.png 等）：提亮融入玻璃 */
#mw-content-text img[alt$="·新.png"] {
  filter: brightness(1.6) saturate(.45);
  border-radius: 50%;
}

/* 角色属性筛选宫格：外层容器原为深藏青渐变 rgb(38,48,68)→rgb(47,67,113)，玻璃化 */
#mw-content-text .box-bg {
  background: var(--lg-glass-bg) !important;
  background-image: none !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 8px !important;
}
/* 宫格内的属性色块（火橙/水蓝等烤色渐变）：保留色相，只加柔边 */
#mw-content-text .box-bg .home-box-tag {
  border: 1px solid var(--lg-stroke) !important;
  border-radius: 8px !important;
  box-shadow: 0 2px 8px rgba(28,36,72,.12) !important;
}

/* WIKI大事记 / WIKI编辑FAQ：原为深藏青实底 rgb(59,71,93) 白字，玻璃药丸 */
#mw-content-text .kan {
  background: var(--lg-glass-bg) !important;
  background-image: none !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 999px !important;
  color: var(--lg-text) !important;
  padding: 3px 12px !important;
  box-shadow: var(--lg-inset) !important;
  white-space: nowrap !important;
  display: inline-block !important;
}
#mw-content-text .kan a { color: var(--lg-text) !important; }

/* 角色故事等 Bootstrap panel：薄荷绿标题条 rgb(217,237,247) + 白色体，玻璃化 */
#mw-content-text .panel {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  overflow: hidden;
}
#mw-content-text .panel-heading {
  background: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)}) !important;
  color: var(--lg-text) !important;
  border: none !important;
}
#mw-content-text .panel-heading * { color: var(--lg-text) !important; }
#mw-content-text .panel-body {
  background: transparent !important;
  border: none !important;
  color: var(--lg-text) !important;
}
/* 展开/折叠小按钮：原为深青实底白字，主题渐变药丸 */
#mw-content-text .mw-collapsible-toggle {
  background: linear-gradient(135deg, var(--lg-c1), var(--lg-c2)) !important;
  color: #fff !important;
  border-radius: 999px !important;
  padding: 2px 10px !important;
  text-shadow: none !important;
}
#mw-content-text .mw-collapsible-toggle a,
#mw-content-text .mw-collapsible-toggle * { color: #fff !important; }

/* 提示框（.tishi 角色搭配推荐改版提示等）：内联 #e0edff 底 + 灰边，玻璃化 */
#mw-content-text .tishi {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-left: 3px solid var(--lg-c1) !important;
  border-radius: 12px !important;
  box-shadow: var(--lg-inset) !important;
  color: var(--lg-text) !important;
}
#mw-content-text .tishi a { color: var(--lg-link) !important; }

/* 评论区 paginator「查看更多」与回帖框玻璃化 */
#flowthread .comment-paginator a,
#flowthread .comment-paginator .comment-paginator-button {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 999px !important;
  color: var(--lg-text) !important;
}
#flowthread .comment-replybox {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
}

/* 评论区折叠卡片（foldComments）：与表格折叠卡同款 */
.ys-lg-comment-fold { margin: 14px 0 10px !important; }

/* ---------- 文章页：评论区玻璃化 ---------- */
#flowthread .comment-container {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
  padding: 10px !important;
}
#flowthread .comment-container a { color: var(--lg-link) !important; }

/* ---------- 文章页：棕色 wikitable 玻璃化 + 互动 ----------
   原站表头是棕 rgb(217,209,200)、网格边框 rgb(208,204,200)。
   改为玻璃卡片：圆角、柔和分隔线、表头主题渐变、行悬停高亮。 */
.wikitable {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  box-shadow: var(--lg-inset) !important;
  border-collapse: separate !important;
  border-spacing: 0 !important;
  overflow: hidden;
}
.wikitable caption + thead tr:first-child th:first-child,
.wikitable tr:first-child th:first-child { border-top-left-radius: 13px !important; }
.wikitable tr:first-child th:last-child { border-top-right-radius: 13px !important; }
.wikitable tr:last-child td:first-child { border-bottom-left-radius: 13px !important; }
.wikitable tr:last-child td:last-child { border-bottom-right-radius: 13px !important; }
.wikitable th {
  background: linear-gradient(135deg, ${rgba(c1,0.16)}, ${rgba(c2,0.16)}) !important;
  color: var(--lg-text) !important;
  border: none !important;
  border-bottom: 1px solid var(--lg-stroke) !important;
  border-right: 1px solid var(--lg-stroke-soft) !important;
  padding: 5px 8px !important;
  font-weight: 700 !important;
  font-size: 13px !important;
  line-height: 1.45 !important;
}
.wikitable td {
  background: transparent !important;
  color: var(--lg-text) !important;
  border: none !important;
  border-bottom: 1px solid var(--lg-stroke-soft) !important;
  border-right: 1px solid var(--lg-stroke-soft) !important;
  padding: 5px 8px !important;
  font-size: 13px !important;
  line-height: 1.45 !important;
  vertical-align: middle;
  transition: background .2s ease;
}
.wikitable tr td:last-child, .wikitable tr th:last-child { border-right: none !important; }
.wikitable tr:last-child td { border-bottom: none !important; }
/* 互动：行悬停主题高亮（桌面 hover / 移动端按下皆生效） */
.wikitable tbody tr:hover td,
.wikitable tbody tr:active td { background: ${rgba(c1,0.10)} !important; }
.wikitable a { color: var(--lg-link) !important; }

/* ---------- wikitable 折叠卡片（JS 重整为「标题条 + 点击展开」） ----------
   每张表包进 ys-lg-fold 玻璃卡片：标题条显示表名与行列数，
   点击平滑展开/收起（max-height 动画）；宽表默认收起且保留横向滑动，
   小键值表默认展开。表体不再是死板的整块棕表，页面从标题条开始逐层阅读。 */
.ys-lg-fold {
  margin: 10px 0 !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 14px !important;
  background: var(--lg-glass-bg) !important;
  box-shadow: var(--lg-inset) !important;
  overflow: hidden;
}
.ys-lg-fold-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 14px;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  background: linear-gradient(135deg, ${rgba(c1,0.14)}, ${rgba(c2,0.14)});
  transition: background .25s ease;
}
.ys-lg-fold-head:active {
  background: linear-gradient(135deg, ${rgba(c1,0.26)}, ${rgba(c2,0.26)});
}
.ys-lg-fold-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--lg-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ys-lg-fold-meta {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--lg-link);
  opacity: .8;
}
.ys-lg-fold-arrow {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  margin-right: 4px;
  border-right: 2px solid ${rgba(c1,0.85)};
  border-bottom: 2px solid ${rgba(c1,0.85)};
  transform: rotate(-45deg);
  transition: transform .35s cubic-bezier(.25,.9,.3,1);
}
.ys-lg-fold.ys-lg-open .ys-lg-fold-arrow { transform: rotate(45deg); }
.ys-lg-fold-body {
  max-height: 0;
  overflow: hidden;
  transition: max-height .4s cubic-bezier(.25,.9,.3,1);
}
/* 折叠卡片内的表格：外框交给卡片，自身只保留顶部分隔线 */
.ys-lg-fold-body > .wikitable {
  margin: 0 !important;
  border: none !important;
  border-top: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
/* 折叠体内的导航盒（map-dh）：去外框，由卡片统一承载 */
.ys-lg-fold-body > .map-dh {
  margin: 0 !important;
  border: none !important;
  border-top: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
.ys-lg-fold-body > .wikitable tr:first-child th:first-child,
.ys-lg-fold-body > .wikitable caption + thead tr:first-child th:first-child { border-top-left-radius: 0 !important; }
.ys-lg-fold-body > .wikitable tr:first-child th:last-child { border-top-right-radius: 0 !important; }
/* 键值表：标签列收窄不换行，内容列撑满 */
.wikitable.ys-lg-kv th {
  white-space: nowrap !important;
  width: 1% !important;
  color: var(--lg-link) !important;
}
.wikitable.ys-lg-kv td { width: auto !important; }
/* 宽表：卡片内横向滑动，不再撑破屏幕 */
.wikitable.ys-lg-scroll {
  display: block !important;
  overflow-x: auto !important;
  -webkit-overflow-scrolling: touch;
}
.wikitable.ys-lg-scroll td, .wikitable.ys-lg-scroll th { min-width: 64px !important; }

/* =========================================================================
 * 搜索结果页（Special:搜索）精细重构
 * =======================================================================*/
.mw-search-form-wrapper {
  padding: 14px 16px 16px !important;
  border-radius: var(--lg-radius) !important;
}
/* 标题栏已内置搜索入口：隐藏原站搜索表单，本页只保留筛选区 */
#mw-search-top-table,
#mw-search-top-table .oo-ui-fieldLayout,
.mw-search-form-wrapper .mw-search-form,
#mw-searchform { display: none !important; }
#mw-search-top-table .oo-ui-fieldLayout,
#mw-search-top-table .oo-ui-fieldLayout-body,
#mw-search-top-table .oo-ui-fieldLayout-field {
  display: flex !important; align-items: center; gap: 8px !important;
  flex-wrap: wrap !important; width: auto !important; max-width: 100% !important;
}
#mw-search-top-table .oo-ui-fieldLayout-header { display: none !important; }
#mw-search-top-table .oo-ui-dropdownInputWidget {
  display: inline-block !important; width: 84px !important;
  background: transparent !important;
  border: none !important; border-radius: 999px !important;
  box-shadow: none !important;
}
#mw-search-top-table .oo-ui-dropdownInputWidget select {
  width: 100% !important; height: 40px !important;
  background: var(--lg-glass-bg-2) !important; color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: 12px !important; padding: 0 8px !important;
  font-size: 13px !important; box-shadow: var(--lg-inset) !important;
}
#mw-search-top-table #ooui-php-1,
#mw-search-top-table input[name="search"] {
  flex: 1 1 200px !important; min-width: 140px !important;
  height: 40px !important; border-radius: 999px !important;
  padding: 0 16px !important; font-size: 14px !important;
  background: var(--lg-glass-bg-2) !important; color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  box-shadow: var(--lg-inset) !important;
}
#mw-search-top-table #ooui-php-1::placeholder { color: var(--lg-text-mute) !important; }
#mw-search-top-table input[type="submit"],
#mw-search-top-table button,
#mw-search-top-table .mw-searchButton,
#mw-search-top-table #mw-searchButton {
  height: 40px !important; min-width: 84px !important; padding: 0 20px !important;
  border: none !important; border-radius: 999px !important;
  background: linear-gradient(135deg, ${c1}, ${c2}) !important;
  color: #fff !important; font-weight: 600 !important; font-size: 14px !important;
  box-shadow: 0 4px 14px rgba(91, 140, 255, .24) !important;
  cursor: pointer !important;
}
#mw-search-top-table .oo-ui-inputWidget-input,
#mw-search-top-table .oo-ui-widget { border-radius: 999px !important; }
#mw-search-top-table .oo-ui-buttonElement { margin-left: 4px !important; }
#mw-search-top-table .oo-ui-actionFieldLayout-button {
  margin-left: auto !important;
}
/* 搜索类型选项卡 → 玻璃药丸 */
.mw-search-profile-tabs {
  background: transparent !important; border: none !important;
  padding: 0 0 12px !important; margin: 0 !important;
}
.mw-search-profile-tabs .search-types ul {
  display: flex !important; flex-wrap: wrap !important; gap: 8px !important;
  list-style: none !important; margin: 0 !important; padding: 0 !important;
}
.mw-search-profile-tabs .search-types li { margin: 0 !important; float: none !important; }
.mw-search-profile-tabs .search-types li a {
  display: inline-block !important; padding: 6px 16px !important;
  border-radius: 999px !important; font-size: 13px !important;
  background: var(--lg-glass-bg-2) !important; color: var(--lg-text-mute) !important;
  border: 1px solid var(--lg-stroke-soft) !important; text-decoration: none !important;
}
.mw-search-profile-tabs .search-types li.current a,
.mw-search-profile-tabs .search-types li.active a,
.mw-search-profile-tabs .search-types li a:hover {
  background: linear-gradient(135deg, ${c1}, ${c2}) !important;
  color: #fff !important; border-color: transparent !important;
}
/* 高级选项（命名空间）整块折叠，默认收起 */
#mw-searchoptions { border: none !important; padding: 0 !important; margin: 0 !important; }
#mw-searchoptions legend { display: none !important; }
#mw-searchoptions h4 { display: none !important; }
#mw-search-togglebox {
  display: flex !important; align-items: center; gap: 8px !important;
  margin: 10px 0 !important; flex-wrap: wrap !important;
}
#mw-search-togglebox label { color: var(--lg-text-mute) !important; font-size: 12px !important; }
#mw-search-togglebox input[type="button"] {
  padding: 4px 12px !important; border-radius: 999px !important;
  background: var(--lg-glass-bg-2) !important; color: var(--lg-text) !important;
  border: 1px solid var(--lg-stroke-soft) !important; font-size: 12px !important;
}
#mw-searchoptions table {
  width: 100% !important; border-collapse: separate !important;
  border-spacing: 4px 6px !important; background: transparent !important;
}
#mw-searchoptions td {
  border: none !important; background: transparent !important;
  padding: 2px 4px !important; white-space: nowrap !important;
}
#mw-searchoptions td label { color: var(--lg-text) !important; font-size: 12px !important; }
#mw-searchoptions input[type="checkbox"] { accent-color: ${c1} !important; }
#mw-searchoptions .divider { display: none !important; }
.ys-lg-search-fold { margin: 4px 0 14px !important; }
/* 暗色模式：高级筛选 / 展开按钮文字强制浅色，避免完全看不见 */
html.ys-lg-dark #mw-search-togglebox input[type="button"],
html.ys-lg-dark #mw-search-togglebox label,
html.ys-lg-dark #mw-searchoptions td label,
html.ys-lg-dark #mw-searchoptions a,
html.ys-lg-dark .ys-lg-search-fold .ys-lg-fold-title,
html.ys-lg-dark .ys-lg-search-fold .ys-lg-fold-meta {
  color: #eef1fa !important;
}
html.ys-lg-dark .ys-lg-search-fold .ys-lg-fold-arrow { border-color: #9db8ff !important; }
html.ys-lg-dark .ys-lg-search-fold .ys-lg-fold-head {
  background: rgba(120, 150, 255, .16) !important;
}
/* 暗色模式：高级筛选内容区必须深色底，否则浅色文字落在站点白底上依然不可见 */
html.ys-lg-dark #mw-searchoptions,
html.ys-lg-dark .ys-lg-search-fold .ys-lg-fold-body,
html.ys-lg-dark .mw-search-form-wrapper {
  background: var(--lg-glass-bg) !important;
}
/* 结果区：卡片化 */
.searchresults { display: block !important; }
.mw-search-exists {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-left: 3px solid ${c1} !important;
  border-radius: var(--lg-radius) !important;
  padding: 12px 16px !important; margin: 0 0 14px !important;
  color: var(--lg-text) !important; font-size: 13px !important;
}
.mw-search-exists a { color: var(--lg-link) !important; font-weight: 600 !important; }
.mw-search-results {
  list-style: none !important; margin: 0 !important; padding: 0 !important;
  width: 100% !important; max-width: none !important;
  display: grid !important; gap: 12px !important;
}
.mw-search-result {
  display: block !important; float: none !important; width: auto !important;
  background: var(--lg-glass-bg) !important;
  -webkit-backdrop-filter: blur(var(--lg-blur));
  backdrop-filter: blur(var(--lg-blur));
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: var(--lg-radius) !important;
  box-shadow: var(--lg-inset) !important;
  padding: 14px 16px !important; margin: 0 !important;
  transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease !important;
}
.mw-search-result:hover {
  transform: translateY(-2px) !important;
  border-color: rgba(91, 140, 255, .42) !important;
  box-shadow: 0 8px 24px rgba(20, 24, 48, .12), var(--lg-inset) !important;
}
.mw-search-result-heading { margin: 0 0 6px !important; line-height: 1.4 !important; }
.mw-search-result-heading > a {
  color: var(--lg-link) !important; font-size: 16px !important;
  font-weight: 700 !important; text-decoration: none !important;
}
.mw-search-result-heading > a:hover { text-decoration: underline !important; }
.mw-search-result .searchalttitle { color: var(--lg-text-mute) !important; font-size: 12px !important; }
.mw-search-result .searchalttitle a { color: var(--lg-link) !important; }
.mw-search-result .searchresult {
  color: var(--lg-text) !important; font-size: 13px !important;
  line-height: 1.75 !important; margin: 6px 0 !important;
  display: -webkit-box !important; -webkit-line-clamp: 3 !important;
  -webkit-box-orient: vertical !important; overflow: hidden !important;
}
.mw-search-result .searchmatch {
  background: rgba(91, 140, 255, .16) !important;
  color: var(--lg-link) !important; padding: 1px 4px !important;
  border-radius: 6px !important; font-weight: 600 !important;
}
.mw-search-result-data {
  color: var(--lg-text-mute) !important; font-size: 11px !important;
  margin-top: 8px !important;
}
.mw-search-pager-bottom {
  background: var(--lg-glass-bg) !important;
  border: 1px solid var(--lg-stroke-soft) !important;
  border-radius: var(--lg-radius) !important;
  padding: 12px 16px !important; margin: 16px 0 0 !important;
  text-align: center !important; color: var(--lg-text-mute) !important;
  font-size: 13px !important;
}
.mw-search-pager-bottom a {
  display: inline-block !important; margin: 0 4px !important;
  padding: 5px 14px !important; border-radius: 999px !important;
  background: var(--lg-glass-bg-2) !important; color: var(--lg-link) !important;
  border: 1px solid var(--lg-stroke-soft) !important; text-decoration: none !important;
}
.mw-search-pager-bottom a:hover {
  background: linear-gradient(135deg, ${c1}, ${c2}) !important; color: #fff !important;
}
@media (max-width: 768px) {
  .mw-search-form-wrapper { padding: 12px !important; }
  #mw-search-top-table .oo-ui-dropdownInputWidget { width: 72px !important; }
  #mw-search-top-table #ooui-php-1 { flex: 1 1 100% !important; order: 3 !important; max-width: 100% !important; }
  #mw-search-top-table input[type="submit"],
  #mw-search-top-table button { order: 4 !important; flex: 1 1 100% !important; width: 100% !important; max-width: 100% !important; margin: 0 !important; box-sizing: border-box !important; }
  #mw-search-top-table .oo-ui-actionFieldLayout-button { width: 100% !important; margin: 0 !important; }
  .mw-search-form-wrapper { overflow-x: hidden !important; }
  #mw-searchoptions table { display: block !important; }
  #mw-searchoptions tr { display: flex !important; flex-wrap: wrap !important; }
  .mw-search-result { padding: 12px !important; }
}
  `;
  }

  /* =========================================================================
   * 2. 应用 / 卸载样式
   * =======================================================================*/
  function applyStyle() {
    var old = document.getElementById(STYLE_ID);
    if (old) old.remove();
    document.documentElement.classList.remove('ys-lg-dark');
    document.documentElement.classList.remove('ys-lg-hideapp');
    if (!state.enabled) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = buildCSS();
    (document.head || document.documentElement).appendChild(style);
    if (state.dark) document.documentElement.classList.add('ys-lg-dark');
    if (state.hideapp) document.documentElement.classList.add('ys-lg-hideapp');
  }

  /* =========================================================================
   * 2.5 自定义顶栏：官方按钮全部隐藏，自建菜单 / 搜索 / 标题 / 通知。
   *     顺序：菜单（最左）、搜索、页标题、通知（最右）。
   *     图标一律用内联 SVG / CSS 绘制，不使用任何 emoji。
   * =======================================================================*/
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function syncTopbar() {
    var bar = document.getElementById('yslg-topbar');
    var root = document.documentElement;
    if (!state.enabled) {
      if (bar) bar.remove();
      root.classList.remove('ys-lg-custombar');
      return;
    }
    root.classList.add('ys-lg-custombar');
    if (bar) return; // 已注入，避免重复

    // 搜索结果页：标题栏显示搜索关键词，而不是固定的「搜索」标题
    var searchTerm = '';
    try { searchTerm = new URLSearchParams(location.search).get('search') || ''; } catch (err) {}
    var h = document.getElementById('firstHeading');
    var title = h ? (h.textContent || '').trim() : '';
    if (!title) {
      title = (document.title || '').split(/\s*[-–—|]\s*/)[0].trim() || '原神WIKI';
    }
    if (searchTerm) title = searchTerm;

    bar = document.createElement('div');
    bar.id = 'yslg-topbar';
    bar.innerHTML =
      '<button type="button" class="yslg-btn yslg-menu" id="yslg-menu" aria-label="菜单">' +
        '<i></i><i></i><i></i>' +
      '</button>' +
      '<button type="button" class="yslg-btn" id="yslg-search" aria-label="搜索">' +
        '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"></circle>' +
        '<line x1="15.5" y1="15.5" x2="21" y2="21"></line></svg>' +
      '</button>' +
      '<span class="yslg-title">' + escapeHtml(title) + '</span>' +
      '<div class="yslg-searchbar" id="yslg-searchbar">' +
        '<div class="yslg-sb-inner">' +
          '<svg class="yslg-sb-ico" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"></circle>' +
          '<line x1="15.5" y1="15.5" x2="21" y2="21"></line></svg>' +
          '<input type="search" id="yslg-sb-input" placeholder="搜索原神WIKI" autocomplete="off" enterkeyhint="search">' +
          '<button type="button" class="yslg-sb-go" id="yslg-sb-go" aria-label="搜索">' +
            '<svg viewBox="0 0 24 24"><line x1="4" y1="12" x2="19" y2="12"></line>' +
            '<polyline points="13,6 19,12 13,18"></polyline></svg>' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="yslg-btn yslg-note" id="yslg-note" aria-label="通知">' +
        '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"></path>' +
        '<path d="M13.7 21a2 2 0 0 1-3.4 0"></path></svg>' +
        '<span class="yslg-badge" id="yslg-badge"></span>' +
      '</button>';
    (document.body || root).appendChild(bar);

    // 点击转发到原站按钮，复用其抽屉 / 搜索 / 通知逻辑
    document.getElementById('yslg-menu').addEventListener('click', function () {
      var b = document.getElementById('navBar') || document.getElementById('nav-button');
      if (b) b.click();
    });
    /* 搜索键：展开内嵌搜索栏（非线性推开），不再转发原站跳转 */
    var sbInput = document.getElementById('yslg-sb-input');
    // 搜索页：输入框默认填入当前搜索关键词，方便直接修改再搜
    if (searchTerm) sbInput.value = searchTerm;
    function submitSearch() {
      var q = (sbInput.value || '').trim();
      if (!q) { sbInput.focus(); return; }
      bar.classList.remove('yslg-searching');
      // 用隐藏 form 提交，避免页面全局 keydown 把回车劫持成 wiki 内部搜索
      var f = document.createElement('form');
      f.method = 'get';
      f.action = 'https://searchwiki.biligame.com/ys/index.php';
      f.style.display = 'none';
      var i = document.createElement('input');
      i.type = 'hidden'; i.name = 'search'; i.value = q;
      var g = document.createElement('input');
      g.type = 'hidden'; g.name = 'go'; g.value = '前往';
      f.appendChild(i); f.appendChild(g);
      (document.body || root).appendChild(f);
      f.submit();
    }
    document.getElementById('yslg-search').addEventListener('click', function (e) {
      e.stopPropagation();
      if (bar.classList.contains('yslg-searching')) return;
      bar.classList.add('yslg-searching');
      setTimeout(function () { try { sbInput.focus(); } catch (err) {} }, 220);
    });
    document.getElementById('yslg-sb-go').addEventListener('click', function (e) {
      e.stopPropagation(); submitSearch();
    });
    sbInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submitSearch(); }
    }, true);
    // 点击顶栏以外空白处：动画收起并恢复原样
    document.addEventListener('click', function (e) {
      if (!bar.classList.contains('yslg-searching')) return;
      if (bar.contains(e.target)) return;
      bar.classList.remove('yslg-searching');
      sbInput.value = searchTerm || '';
    });
    document.getElementById('yslg-note').addEventListener('click', function () {
      var n = document.getElementById('navNote');
      if (n) n.click();
    });

    // 通知红点跟随原站红点显示状态
    setTimeout(function () {
      var badge = document.getElementById('yslg-badge');
      var dot = document.querySelector('.notice-circle-red');
      if (!badge || !dot) return;
      var cs = window.getComputedStyle(dot);
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0) {
        badge.classList.add('show');
      }
    }, 800);
  }

  /* =========================================================================
   * 3. 控制面板
   * =======================================================================*/
  function panelCSS() {
    var t = THEMES[state.theme] || THEMES.teyvat;
    var c1 = t.c1, c2 = t.c2, c3 = t.c3;
    return `
#lg-panel {
  position:fixed; bottom:16px; right:12px; z-index:2147483647;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  user-select:none; -webkit-user-select:none;
  visibility:visible !important; opacity:1 !important; display:block !important;
  transform:none !important; -webkit-transform:none !important;
}
/* 悬浮球：模仿千问美化 —— 半透明毛玻璃圆球、可拖拽 */
#lg-fab {
  position:relative;
  width:52px; height:52px; border-radius:50%;
  background:rgba(255,255,255,.62);
  -webkit-backdrop-filter:blur(20px) saturate(180%); backdrop-filter:blur(20px) saturate(180%);
  border:1px solid rgba(255,255,255,.6);
  box-shadow:0 4px 20px rgba(20,24,48,.18), inset 0 1px 0 rgba(255,255,255,.7);
  cursor:grab; display:flex; align-items:center; justify-content:center;
  font-size:26px; color:${c1}; user-select:none;
  -webkit-tap-highlight-color:transparent; touch-action:none;
  transition:box-shadow .2s ease, transform .2s ease;
  visibility:visible !important; opacity:1 !important; display:flex !important;
}
#lg-fab::after {
  content:""; position:absolute; inset:0; border-radius:50%;
  background:linear-gradient(135deg,${rgba(c1,0.18)},${rgba(c2,0.18)});
  pointer-events:none;
}
/* 悬浮球图标：纯 CSS 绘制的菱形，不使用任何 emoji 或特殊字符 */
#lg-fab::before {
  content:""; position:absolute; left:50%; top:50%;
  width:15px; height:15px; margin:-7.5px 0 0 -7.5px;
  background:linear-gradient(135deg,${c1},${c2});
  border-radius:3px;
  transform:rotate(45deg);
  box-shadow:0 2px 6px ${rgba(c1,0.5)};
  z-index:1; pointer-events:none;
}
html.ys-lg-dark #lg-fab::before { background:linear-gradient(135deg,${c3},${c1}); }
#lg-fab:hover { box-shadow:0 8px 28px rgba(20,24,48,.28), inset 0 1px 0 rgba(255,255,255,.8); }
#lg-fab:active { cursor:grabbing; transform:scale(.92); }
html.ys-lg-dark #lg-fab { background:rgba(40,44,58,.7); color:${c3}; border-color:rgba(255,255,255,.18); }
/* 菜单：毛玻璃圆角面板，方向由 JS 依据球位置动态翻转 */
#lg-card {
  position:absolute; bottom:62px; right:0; width:236px; max-width:calc(100vw - 28px);
  max-height:calc(100vh - 200px); overflow-y:auto;
  padding:16px; border-radius:18px;
  background:rgba(255,255,255,.82);
  -webkit-backdrop-filter:blur(30px) saturate(200%); backdrop-filter:blur(30px) saturate(200%);
  border:1px solid rgba(255,255,255,.7);
  box-shadow:0 12px 40px rgba(20,24,48,.28), inset 0 1px 0 rgba(255,255,255,.85);
  color:#23283a; display:none; flex-direction:column; gap:4px;
  transition:transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s;
  -webkit-tap-highlight-color:transparent;
}
html.ys-lg-dark #lg-card { background:rgba(24,28,44,.9); color:#eef1fa; border-color:rgba(255,255,255,.16); }
#lg-card.open { display:flex; }
#lg-card h4 { margin:0 0 8px; font-size:14px; font-weight:700; }
#lg-card .lg-row { display:flex; align-items:center; justify-content:space-between; margin:9px 0; font-size:12px; }
#lg-dots { display:flex; gap:7px; flex-wrap:wrap; margin-top:4px; }
.lg-dot { width:20px; height:20px; border-radius:50%; cursor:pointer; border:2px solid rgba(255,255,255,.75); box-shadow:0 2px 6px rgba(0,0,0,.22); transition:transform .15s; }
.lg-dot:active { transform:scale(1.2); }
.lg-dot.active { outline:2px solid #fff; outline-offset:2px; }
#lg-blur { width:116px; }
.lg-switch { position:relative; width:40px; height:22px; border-radius:999px; background:rgba(120,130,150,.5); cursor:pointer; transition:background .25s; flex:none; }
.lg-switch::after { content:""; position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:50%; background:#fff; transition:left .25s; box-shadow:0 1px 3px rgba(0,0,0,.3); }
.lg-switch.on { background:linear-gradient(135deg,${t.c1},${t.c2}); }
.lg-switch.on::after { left:20px; }
.lg-reset {
  margin-top:10px; padding:9px 12px; border-radius:10px; cursor:pointer;
  border:1px solid rgba(0,0,0,.1); background:rgba(255,255,255,.5); color:#333;
  font-size:12px; -webkit-tap-highlight-color:transparent; transition:all .2s;
}
.lg-reset:hover { background:${rgba(c1,0.15)}; border-color:${rgba(c1,0.3)}; }
.lg-reset:active { transform:scale(.97); }
html.ys-lg-dark .lg-reset { background:rgba(255,255,255,.08); color:#ddd; border-color:rgba(255,255,255,.1); }
/* 壁纸区块 */
.lg-sep { margin-top:10px; padding-top:8px; border-top:1px solid rgba(128,138,160,.25); font-size:12px; font-weight:600; }
.lg-wall-status { font-size:11px; opacity:.72; margin:6px 0 4px; }
.lg-btn {
  display:block; width:100%; margin:4px 0; padding:8px 10px; border-radius:10px; cursor:pointer;
  border:1px solid rgba(0,0,0,.09); background:rgba(255,255,255,.55); color:#333;
  font-size:12px; text-align:center; -webkit-tap-highlight-color:transparent; transition:all .2s;
}
.lg-btn:hover { background:${rgba(c1,0.14)}; border-color:${rgba(c1,0.3)}; }
.lg-btn:active { transform:scale(.98); }
.lg-btn.danger { color:#c0392b; }
.lg-btn.danger:hover { background:rgba(192,57,43,.1); border-color:rgba(192,57,43,.3); }
html.ys-lg-dark .lg-btn { background:rgba(255,255,255,.08); color:#e6e9f5; border-color:rgba(255,255,255,.12); }
.lg-hidden-file { display:none !important; visibility:hidden !important; height:0 !important; width:0 !important; position:absolute !important; opacity:0 !important; }
#lg-bgop { width:110px; }
#lg-tip { margin-top:8px; font-size:10px; opacity:.65; line-height:1.5; }
`;
  }

  // 文档事件监听管理（避免重复绑定）
  var _docListeners = [];
  function addDocListener(type, handler, opts) {
    document.addEventListener(type, handler, opts || false);
    _docListeners.push({ type: type, handler: handler, opts: opts || false });
  }

  function injectPanel() {
    if (!state.fab) return;
    if (document.getElementById('lg-panel')) return;
    var st = document.createElement('style');
    st.id = PANEL_STYLE_ID;
    st.textContent = panelCSS();
    (document.head || document.documentElement).appendChild(st);

    var panel = document.createElement('div');
    panel.id = 'lg-panel';
    panel.innerHTML =
      '<div id="lg-card">' +
        '<h4>Liquid Glass</h4>' +
        '<div class="lg-row"><span>启用美化</span><div class="lg-switch ' + (state.enabled?'on':'') + '" id="lg-toggle"></div></div>' +
        '<div class="lg-row"><span>深色模式</span><div class="lg-switch ' + (state.dark?'on':'') + '" id="lg-dark"></div></div>' +
        '<div class="lg-row"><span>隐藏下载横幅</span><div class="lg-switch ' + (state.hideapp?'on':'') + '" id="lg-hideapp"></div></div>' +
        '<div class="lg-row"><span>自动折叠表格/分区</span><div class="lg-switch ' + (state.autofold?'on':'') + '" id="lg-autofold"></div></div>' +
        '<div class="lg-row"><span>角色页自带背景</span><div class="lg-switch ' + (state.charbg?'on':'') + '" id="lg-charbg"></div></div>' +
        '<div class="lg-row"><span>自动展示黑幕</span><div class="lg-switch ' + (state.heimu?'on':'') + '" id="lg-heimu"></div></div>' +
        '<div class="lg-row"><span>玻璃模糊</span><input type="range" id="lg-blur" min="0" max="28" value="' + state.blur + '"></div>' +
        '<div style="font-size:12px;margin-top:6px">主题配色</div><div id="lg-dots"></div>' +
        '<div class="lg-sep">自定义壁纸</div>' +
        '<div class="lg-wall-status" id="lg-wall-status">当前：默认渐变</div>' +
        '<button class="lg-btn" id="lg-up-img">上传静态壁纸（图片）</button>' +
        '<input type="file" class="lg-hidden-file" id="lg-img-input" accept="image/*">' +
        '<button class="lg-btn" id="lg-up-video">上传动态壁纸（视频）</button>' +
        '<input type="file" class="lg-hidden-file" id="lg-video-input" accept="video/*">' +
        '<div class="lg-row"><span>壁纸亮度</span><input type="range" id="lg-bgop" min="0.2" max="1" step="0.05" value="' + getWallOpacity() + '"></div>' +
        '<div class="lg-row"><span>明暗独立壁纸</span><div class="lg-switch ' + (getWallDual()?'on':'') + '" id="lg-bgdual"></div></div>' +
        '<button class="lg-btn danger" id="lg-clear-wall">清除壁纸</button>' +
        '<button class="lg-reset" id="lg-reset">重置悬浮球位置</button>' +
        '<div id="lg-tip">拖动球体可移动 · 点击展开设置</div>' +
      '</div>' +
      '<div id="lg-fab" title="Liquid Glass 设置"></div>';

    (document.body || document.documentElement).appendChild(panel);

    var fab = document.getElementById('lg-fab');
    var card = document.getElementById('lg-card');

    function refreshPanelStyle() {
      var s = document.getElementById(PANEL_STYLE_ID);
      if (s) s.textContent = panelCSS();
    }

    /* ---------- 悬浮球拖拽（模仿千问美化 makeDraggable） ---------- */
    var isDragging = false, hasMoved = false;
    var startX, startY, origX, origY, currentX = 0, currentY = 0;

    function setPos(x, y) {
      panel.style.setProperty('left', x + 'px', 'important');
      panel.style.setProperty('top', y + 'px', 'important');
      panel.style.setProperty('right', 'auto', 'important');
      panel.style.setProperty('bottom', 'auto', 'important');
    }

    // 初始化位置：优先读取持久化坐标，否则按右下角默认位置
    if (state.pos) {
      var parts = state.pos.split(',');
      if (parts.length === 2) {
        currentX = parseFloat(parts[0]); currentY = parseFloat(parts[1]);
        setPos(currentX, currentY);
      }
    }
    // 用 rAF 在布局完成后校正默认位置（避免 offsetWidth 为 0）
    if (!state.pos) {
      requestAnimationFrame(function () {
        var w = fab.offsetWidth || 52, h = fab.offsetHeight || 52;
        var isMobile = window.innerWidth <= 768;
        var defRight = isMobile ? 14 : 18, defBottom = isMobile ? 90 : 60;
        currentX = Math.max(0, window.innerWidth - defRight - w);
        currentY = Math.max(0, window.innerHeight - defBottom - h);
        setPos(currentX, currentY);
      });
    }

    function onDown(e) {
      isDragging = true; hasMoved = false;
      var touch = e.touches ? e.touches[0] : e;
      startX = touch.clientX; startY = touch.clientY;
      var rect = panel.getBoundingClientRect();
      origX = rect.left; origY = rect.top;
      currentX = origX; currentY = origY;
      e.stopPropagation();
    }
    function onMove(e) {
      if (!isDragging) return;
      var touch = e.touches ? e.touches[0] : e;
      var dx = touch.clientX - startX, dy = touch.clientY - startY;
      var threshold = e.touches ? 8 : 3;
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) hasMoved = true;
      var newX = Math.max(0, Math.min(origX + dx, window.innerWidth - panel.offsetWidth));
      var newY = Math.max(0, Math.min(origY + dy, window.innerHeight - panel.offsetHeight));
      setPos(newX, newY);
      currentX = newX; currentY = newY;
      if (e.touches) e.preventDefault();
    }
    function onUp() {
      if (!isDragging) return;
      isDragging = false;
      if (hasMoved) { state.pos = currentX + ',' + currentY; setCfg('pos', state.pos); }
    }

    fab.addEventListener('mousedown', onDown);
    addDocListener('mousemove', onMove);
    addDocListener('mouseup', onUp);
    fab.addEventListener('touchstart', onDown, { passive: false });
    addDocListener('touchmove', onMove, { passive: false });
    addDocListener('touchend', onUp);

    // 菜单方向随球位置自适应
    function adjustMenu() {
      var vw = window.innerWidth, vh = window.innerHeight;
      card.style.left = currentX < vw / 2 ? '0' : 'auto';
      card.style.right = currentX < vw / 2 ? 'auto' : '0';
      card.style.top = currentY < vh / 2 ? '62px' : 'auto';
      card.style.bottom = currentY < vh / 2 ? 'auto' : '62px';
    }

    // 点击球体展开/收起（拖拽时不触发）
    fab.addEventListener('click', function (e) {
      if (hasMoved) { e.stopPropagation(); return; }
      e.stopPropagation();
      adjustMenu();
      card.classList.toggle('open');
    });
    // 点击外部关闭
    addDocListener('click', function (e) { if (!panel.contains(e.target)) card.classList.remove('open'); });
    addDocListener('touchstart', function (e) { if (!panel.contains(e.target)) card.classList.remove('open'); }, { passive: true });

    /* ---------- 面板控件事件 ---------- */
    document.getElementById('lg-toggle').addEventListener('click', function () {
      state.enabled = !state.enabled; this.classList.toggle('on', state.enabled);
      setCfg('enabled', state.enabled); applyStyle(); syncTopbar();
    });
    document.getElementById('lg-dark').addEventListener('click', function () {
      state.dark = !state.dark; this.classList.toggle('on', state.dark);
      setCfg('dark', state.dark); applyStyle(); syncHeimuLabel();
      // 明暗独立壁纸：切换模式后恢复对应壁纸与遮罩
      if (getWallDual()) restoreWallpaper();
      else ensureWallMask(getWallOpacity());
      updateWallStatus();
    });
    document.getElementById('lg-hideapp').addEventListener('click', function () {
      state.hideapp = !state.hideapp; this.classList.toggle('on', state.hideapp);
      setCfg('hideapp', state.hideapp); applyStyle();
    });
    // 自动折叠表格开关：开=执行折叠，关=整体还原
    document.getElementById('lg-autofold').addEventListener('click', function () {
      state.autofold = !state.autofold; this.classList.toggle('on', state.autofold);
      setCfg('autofold', state.autofold);
      if (state.autofold) { foldWikiTables(); foldH2Sections(); foldComments(); foldHomeSections(); setTimeout(function () { foldWikiTables(); foldH2Sections(); foldComments(); foldHomeSections(); }, 300); }
      else unfoldWikiTables();
    });
    // 角色页自带背景开关：开=角色页挂回原站主题背景，关=恢复默认渐变
    document.getElementById('lg-charbg').addEventListener('click', function () {
      state.charbg = !state.charbg; this.classList.toggle('on', state.charbg);
      setCfg('charbg', state.charbg); applyCharBg();
    });
    // 黑幕自动展示开关：开=剧透遮罩文字常显白色，关=恢复悬停显字
    document.getElementById('lg-heimu').addEventListener('click', function () {
      state.heimu = !state.heimu; this.classList.toggle('on', state.heimu);
      setCfg('heimu', state.heimu);
      document.documentElement.classList.toggle('ys-lg-heimu', state.heimu);
    });
    document.getElementById('lg-blur').addEventListener('input', function () {
      state.blur = parseInt(this.value, 10); setCfg('blur', state.blur); applyStyle();
    });
    // 重置位置
    document.getElementById('lg-reset').addEventListener('click', function () {
      state.pos = ''; setCfg('pos', '');
      var w = fab.offsetWidth || 52, h = fab.offsetHeight || 52;
      var isMobile = window.innerWidth <= 768;
      var defRight = isMobile ? 14 : 18, defBottom = isMobile ? 90 : 60;
      currentX = Math.max(0, window.innerWidth - defRight - w);
      currentY = Math.max(0, window.innerHeight - defBottom - h);
      setPos(currentX, currentY);
      card.classList.remove('open');
    });

    var dots = document.getElementById('lg-dots');
    Object.keys(THEMES).forEach(function (key) {
      var th = THEMES[key];
      var d = document.createElement('div');
      d.className = 'lg-dot' + (key === state.theme ? ' active' : '');
      d.title = th.name;
      d.style.background = 'linear-gradient(135deg,' + th.c1 + ',' + th.c2 + ')';
      d.addEventListener('click', function () {
        state.theme = key; setCfg('theme', key);
        Array.prototype.forEach.call(dots.children, function (c) { c.classList.remove('active'); });
        d.classList.add('active'); applyStyle(); refreshPanelStyle();
      });
      dots.appendChild(d);
    });

    /* ---------- 壁纸控件事件 ---------- */
    // 上传静态图片：存 Blob 到 IndexedDB，删除视频壁纸记录
    var imgInput = document.getElementById('lg-img-input');
    [imgInput, document.getElementById('lg-video-input')].forEach(function (inp) {
      if (inp) inp.style.cssText = 'display:none!important;position:absolute!important;width:0!important;height:0!important;opacity:0!important;';
    });
    document.getElementById('lg-up-img').addEventListener('click', function () { imgInput.click(); });
    imgInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var blob = file.slice(0, file.size, file.type);
      idbPut(wallIdbKey('image'), blob).then(function () {
        return idbDelete(wallIdbKey('video'));
      }).then(function () {
        setWallType('image');
        applyWallImage(URL.createObjectURL(blob), getWallOpacity());
        card.classList.remove('open');
      });
      e.target.value = '';
    });

    // 上传动态视频
    var videoInput = document.getElementById('lg-video-input');
    document.getElementById('lg-up-video').addEventListener('click', function () { videoInput.click(); });
    videoInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var blob = file.slice(0, file.size, file.type);
      idbPut(wallIdbKey('video'), blob).then(function () {
        return idbDelete(wallIdbKey('image'));
      }).then(function () {
        setWallType('video');
        applyWallVideo(URL.createObjectURL(blob), getWallOpacity());
        card.classList.remove('open');
      });
      e.target.value = '';
    });

    // 壁纸亮度
    var opSlider = document.getElementById('lg-bgop');
    opSlider.addEventListener('input', function () {
      var v = parseFloat(this.value);
      setWallOpacity(v);
      ensureWallMask(v);
    });

    // 明暗独立壁纸开关
    document.getElementById('lg-bgdual').addEventListener('click', function () {
      var on = !getWallDual();
      setWallDual(on); this.classList.toggle('on', on);
      restoreWallpaper();
    });

    // 清除壁纸
    document.getElementById('lg-clear-wall').addEventListener('click', function () {
      idbDelete(wallIdbKey('image'));
      idbDelete(wallIdbKey('video'));
      setWallType('');
      clearWallpaper();
      card.classList.remove('open');
    });

    // 初始化状态文字 + 恢复壁纸
    updateWallStatus();
    restoreWallpaper();
  }

  /* =========================================================================
   * 3.8 wikitable 重整：折叠卡片
   *     每张 wikitable / 导航盒（map-dh「角色导航」那种）重排为
   *     「标题条 + 可展开表体」：
   *     - 标题条取 caption 或前几个表头文字，右侧显示行列数；
   *     - 点击标题条平滑展开/收起（max-height 动画，展开后放开高度限制）；
   *     - 宽表 / 多行表默认收起，小键值表默认展开，导航盒默认收起；
   *     - 宽表继续标 ys-lg-scroll，在卡片内横向滑动。
   *     可用面板「自动折叠表格」开关整体启用/还原。
   * =======================================================================*/
  function foldWikiTables() {
    if (!state.autofold) return;
    /* 角色页（含立绘 resp-tabs 选项卡）特例：表格默认展开 */
    var isCharPage = !!document.querySelector('.resp-tabs');
    document.querySelectorAll('#mw-content-text table.wikitable, #mw-content-text .map-dh').forEach(function (t) {
      if (t.closest('.ys-lg-fold')) {   // 已折叠过（二次运行）：只需补标宽表滑动
        if (t.tagName === 'TABLE' && t.offsetWidth > t.parentElement.clientWidth + 8) {
          t.classList.add('ys-lg-scroll');
        }
        return;
      }
      var isTable = t.tagName === 'TABLE';
      var row0 = isTable ? t.querySelector('tr') : null;
      var cells = row0 ? row0.children : [];
      var kv = isTable && cells.length >= 1 && cells.length <= 3 &&
               cells[0].tagName === 'TH' &&
               (cells.length === 1 || cells[1].tagName === 'TD');
      if (isTable) t.classList.toggle('ys-lg-kv', kv);

      /* 组装折叠卡片结构 */
      var fold = document.createElement('div');
      fold.className = 'ys-lg-fold';
      var head = document.createElement('div');
      head.className = 'ys-lg-fold-head';
      var title = document.createElement('span');
      title.className = 'ys-lg-fold-title';
      var meta = document.createElement('span');
      meta.className = 'ys-lg-fold-meta';
      var arrow = document.createElement('span');
      arrow.className = 'ys-lg-fold-arrow';
      head.appendChild(title);
      head.appendChild(meta);
      head.appendChild(arrow);
      var body = document.createElement('div');
      body.className = 'ys-lg-fold-body';

      /* 标题：caption > 前三个表头文字 > 导航盒首个文字 > 首行首格文字 */
      var name = '';
      if (isTable) {
        if (t.caption && t.caption.textContent.trim()) name = t.caption.textContent.trim();
        if (!name && row0) {
          var ths = Array.prototype.filter.call(row0.children, function (c) { return c.tagName === 'TH'; });
          name = ths.slice(0, 3).map(function (c) { return c.textContent.trim(); })
                    .filter(Boolean).join(' · ');
          if (!name && row0.children[0]) {
            name = row0.children[0].textContent.replace(/\s+/g, ' ').trim().slice(0, 12);
          }
        }
      } else {
        /* 导航盒：优先取自身文本节点含「导航」的文字，否则取首个有文字的叶子节点 */
        var navTxt = '';
        Array.prototype.some.call(t.querySelectorAll('*'), function (e) {
          var own = Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3; })
                     .map(function (n) { return n.textContent; }).join('');
          if (/导航/.test(own)) { navTxt = own; return true; }
          return false;
        });
        if (navTxt) name = navTxt.replace(/[✦✧\s]+/g, ' ').trim().slice(0, 16);
        if (!name) {
          var leaf = Array.prototype.find.call(t.querySelectorAll('*'), function (e) {
            return !e.children.length && e.textContent.trim();
          });
          if (leaf) name = leaf.textContent.replace(/[✦✧\s]+/g, ' ').trim().slice(0, 16);
        }
        if (!name) name = '页面导航';
      }
      title.textContent = name || '数据表';
      var rows = isTable ? t.querySelectorAll('tr').length : 0;
      meta.textContent = isTable ? rows + ' 行 · ' + (row0 ? row0.children.length : 0) + ' 列' : '导航';

      /* 默认状态：导航盒收起；表格——角色页一律展开，其他页宽表/超6行收起 */
      var wide = isTable && t.offsetWidth > (t.parentElement ? t.parentElement.clientWidth : 0) + 8;
      if (wide) t.classList.add('ys-lg-scroll');
      var collapsed = !isTable || (!isCharPage && (wide || rows > 6));
      if (!collapsed) fold.classList.add('ys-lg-open');

      t.parentNode.insertBefore(fold, t);
      body.appendChild(t);
      fold.appendChild(head);
      fold.appendChild(body);
      if (!collapsed) body.style.maxHeight = 'none';

      /* 点击标题条：平滑展开 / 收起 */
      head.addEventListener('click', function () {
        var open = fold.classList.contains('ys-lg-open');
        if (open) {
          body.style.maxHeight = body.scrollHeight + 'px';
          requestAnimationFrame(function () {
            fold.classList.remove('ys-lg-open');
            body.style.maxHeight = '0px';
          });
        } else {
          fold.classList.add('ys-lg-open');
          body.style.maxHeight = body.scrollHeight + 'px';
          body.addEventListener('transitionend', function te(e) {
            if (e.propertyName === 'max-height' && fold.classList.contains('ys-lg-open')) {
              body.style.maxHeight = 'none';   // 放开限制，图片加载后不再被裁切
              body.removeEventListener('transitionend', te);
            }
          });
        }
      });
    });
  }

  /* 关闭「自动折叠表格」时：整体还原为原始结构（卡片内所有节点放回原位） */
  function unfoldWikiTables() {
    document.querySelectorAll('.ys-lg-fold').forEach(function (f) {
      var body = f.querySelector('.ys-lg-fold-body');
      if (body) {
        while (body.firstElementChild) {
          var inner = body.firstElementChild;
          inner.style.maxHeight = '';
          if (inner.id === 'flowthread') delete inner.dataset.yslgComment;   // 允许重新折叠
          f.parentNode.insertBefore(inner, f);
        }
      }
      f.remove();
    });
  }

  /* =========================================================================
   * 3.9 H2 分区折叠（任务页/活动页的「任务相关」「任务剧情」等）
   *     把 .mw-parser-output 下每个 H2 及其后到下一个 H2 的内容
   *     包成折叠卡片，默认收起；已有表格/导航折叠卡嵌套其中不受影响。
   * =======================================================================*/
  function foldH2Sections() {
    if (!state.autofold) return;
    var root = document.querySelector('.mw-parser-output') ||
               document.querySelector('#mw-content-text');
    if (!root) return;
    Array.prototype.forEach.call(root.children, function (h2) {
      if (h2.tagName !== 'H2' || h2.closest('.ys-lg-fold') || h2.dataset.yslgH2) return;
      /* 收集 H2 之后到下一个 H2 之间的兄弟节点 */
      var nodes = [];
      var el = h2.nextElementSibling;
      var h3n = 0;
      while (el && el.tagName !== 'H2') {
        nodes.push(el);
        if (el.tagName === 'H3') h3n++;
        el = el.nextElementSibling;
      }
      if (!nodes.length) return;
      /* 特例：任务剧情等剧情分区默认展开（只建卡不收起） */
      var secName = h2.textContent.trim();
      var keepOpen = /任务剧情/.test(secName);
      h2.dataset.yslgH2 = '1';

      var fold = document.createElement('div');
      fold.className = 'ys-lg-fold';
      var head = document.createElement('div');
      head.className = 'ys-lg-fold-head';
      var title = document.createElement('span');
      title.className = 'ys-lg-fold-title';
      title.textContent = h2.textContent.trim() || '分区';
      var meta = document.createElement('span');
      meta.className = 'ys-lg-fold-meta';
      meta.textContent = h3n ? h3n + ' 个小节' : '';
      var arrow = document.createElement('span');
      arrow.className = 'ys-lg-fold-arrow';
      head.appendChild(title);
      head.appendChild(meta);
      head.appendChild(arrow);
      var body = document.createElement('div');
      body.className = 'ys-lg-fold-body';

      var anchor = h2.nextElementSibling;
      h2.parentNode.insertBefore(fold, anchor || null);
      var first = nodes[0];
      body.appendChild(h2);          // 原 H2 移入卡片内隐藏（保留锚点）
      nodes.forEach(function (n) { body.appendChild(n); });
      fold.appendChild(head);
      fold.appendChild(body);
      /* 默认收起（keepOpen 特例除外）；点击展开/收起（与表格卡同款动画） */
      if (keepOpen) {
        fold.classList.add('ys-lg-open');
        body.style.maxHeight = 'none';
      }
      head.addEventListener('click', function () {
        var open = fold.classList.contains('ys-lg-open');
        if (open) {
          body.style.maxHeight = body.scrollHeight + 'px';
          requestAnimationFrame(function () {
            fold.classList.remove('ys-lg-open');
            body.style.maxHeight = '0px';
          });
        } else {
          fold.classList.add('ys-lg-open');
          body.style.maxHeight = body.scrollHeight + 'px';
          body.addEventListener('transitionend', function te(e) {
            if (e.propertyName === 'max-height' && fold.classList.contains('ys-lg-open')) {
              body.style.maxHeight = 'none';
              body.removeEventListener('transitionend', te);
            }
          });
        }
      });
    });
  }

  /* =========================================================================
   * 3.10d 首页底部大区块折叠
   *      「关于本WIKI」「旅行者酒馆」等 .sy-box-1-n 区块整块折叠，
   *      标题条复用区块自身的 sy-title-1 文案。
   * =======================================================================*/
  function foldHomeSections() {
    if (!state.autofold) return;
    document.querySelectorAll('.sy-box-1-n > .sy-title-1').forEach(function (t) {
      var name = (t.textContent || '').trim();
      /* 只折叠底部大区块（关于本WIKI / 旅行者酒馆），当期活动等保持常驻 */
      if (!/关于本WIKI|旅行者酒馆|相关链接/.test(name)) return;
      var box = t.parentElement;               /* .sy-box-1-n：标题+内容整体 */
      if (box.closest('.ys-lg-fold') || box.dataset.yslgHome) return;
      box.dataset.yslgHome = '1';

      var fold = document.createElement('div');
      fold.className = 'ys-lg-fold ys-lg-home-fold';
      var head = document.createElement('div');
      head.className = 'ys-lg-fold-head';
      var title = document.createElement('span');
      title.className = 'ys-lg-fold-title';
      title.textContent = name;
      var meta = document.createElement('span');
      meta.className = 'ys-lg-fold-meta';
      meta.textContent = '点击展开';
      var arrow = document.createElement('span');
      arrow.className = 'ys-lg-fold-arrow';
      head.appendChild(title); head.appendChild(meta); head.appendChild(arrow);
      var body = document.createElement('div');
      body.className = 'ys-lg-fold-body';

      box.parentNode.insertBefore(fold, box);
      body.appendChild(box);
      fold.appendChild(head);
      fold.appendChild(body);
      head.addEventListener('click', function () {
        var open = fold.classList.contains('ys-lg-open');
        meta.textContent = open ? '点击展开' : '点击收起';
        if (open) {
          body.style.maxHeight = body.scrollHeight + 'px';
          requestAnimationFrame(function () {
            fold.classList.remove('ys-lg-open');
            body.style.maxHeight = '0px';
          });
        } else {
          fold.classList.add('ys-lg-open');
          body.style.maxHeight = body.scrollHeight + 'px';
          body.addEventListener('transitionend', function te(e) {
            if (e.propertyName === 'max-height' && fold.classList.contains('ys-lg-open')) {
              body.style.maxHeight = 'none';
              body.removeEventListener('transitionend', te);
            }
          });
        }
      });
    });
  }

  /* =========================================================================
   * 3.10e 搜索页高级选项折叠
   *      搜索页命名空间复选框过多，默认收进折叠卡，点击展开。
   * =======================================================================*/
  function foldSearchOptions() {
    var fs = document.getElementById('mw-searchoptions');
    if (!fs || fs.closest('.ys-lg-fold') || fs.dataset.yslgSearch) return;
    fs.dataset.yslgSearch = '1';
    var fold = document.createElement('div');
    fold.className = 'ys-lg-fold ys-lg-search-fold';
    var head = document.createElement('div');
    head.className = 'ys-lg-fold-head';
    var title = document.createElement('span');
    title.className = 'ys-lg-fold-title';
    title.textContent = '搜索选项 · 命名空间';
    var meta = document.createElement('span');
    meta.className = 'ys-lg-fold-meta';
    meta.textContent = '点击展开';
    var arrow = document.createElement('span');
    arrow.className = 'ys-lg-fold-arrow';
    head.appendChild(title); head.appendChild(meta); head.appendChild(arrow);
    var body = document.createElement('div');
    body.className = 'ys-lg-fold-body';
    fs.parentNode.insertBefore(fold, fs);
    body.appendChild(fs);
    fold.appendChild(head);
    fold.appendChild(body);
    head.addEventListener('click', function () {
      var open = fold.classList.contains('ys-lg-open');
      meta.textContent = open ? '点击展开' : '点击收起';
      if (open) {
        body.style.maxHeight = body.scrollHeight + 'px';
        requestAnimationFrame(function () {
          fold.classList.remove('ys-lg-open');
          body.style.maxHeight = '0px';
        });
      } else {
        fold.classList.add('ys-lg-open');
        body.style.maxHeight = body.scrollHeight + 'px';
        body.addEventListener('transitionend', function te(e) {
          if (e.propertyName === 'max-height' && fold.classList.contains('ys-lg-open')) {
            body.style.maxHeight = 'none';
            body.removeEventListener('transitionend', te);
          }
        });
      }
    });
  }

  /* =========================================================================
   * 3.10b 烤色 PNG 按钮自动玻璃化
   *      首页/文章页大量按钮颜色烤在 PNG 里（往期活动、了解旅行者酒馆、
   *      创建新页面、刷新页面、前往下载…）。用 canvas 取平均色判断：
   *      米黄系 → 提亮降饱和（融入玻璃）；深藏青系 → 强提亮。
   *      canvas 被跨域污染时按 alt/文件名关键词兜底分类。
   * =======================================================================*/
  function classifyAvgColor(img) {
    try {
      /* 高图（头像+按钮合成）只采样底部 35%，避免整图误判 */
      var tall = img.naturalHeight > 60 && img.naturalWidth < 120;
      var w = 36, h = 12;
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      var cx = cv.getContext('2d');
      if (tall) cx.drawImage(img, 0, img.naturalHeight * 0.65, img.naturalWidth, img.naturalHeight * 0.35, 0, 0, w, h);
      else cx.drawImage(img, 0, 0, w, h);
      var d = cx.getImageData(0, 0, w, h).data;
      var r = 0, g = 0, b = 0, n = 0;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      }
      if (!n) return '';
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      if (r > 195 && g > 180 && r >= g && g >= b && r - b > 10) return 'beige';
      if (r < 130 && b - r > 20) return 'dark';
      if (r < 80 && g < 90 && b < 130) return 'dark';
      return '';
    } catch (e) { return ''; }   // 跨域画布污染 → 走关键词兜底
  }
  function tintBakedButtons() {
    document.querySelectorAll('#mw-content-text img').forEach(function (img) {
      if (img.dataset.yslgBtn || !img.src) return;
      var r = img.getBoundingClientRect();
      if (r.width < 20 || r.width > 340 || r.height < 18 || r.height > 140) return;
      var alt = img.alt || '';
      var src = (img.getAttribute('src') || '').split('/').pop();
      var key = alt || src;
      /* 头像类大图（人物立绘/头像）不处理，避免误伤 */
      if (/头像|立绘|\d星\.png/.test(key) && r.height > 60) return;
      var cls = classifyAvgColor(img);
      if (!cls) {
        /* 关键词兜底：按已知的烤色按钮命名归类 */
        if (/往期活动|往期祈愿|常住|下载|Union|Group/.test(key)) cls = 'beige';
        else if (/酒馆|创建新页面|刷新页面|关注|大事记|FAQ|加入/.test(key)) cls = 'dark';
      }
      if (!cls) return;
      img.dataset.yslgBtn = cls;
      if (cls === 'beige') {
        img.style.filter = 'brightness(1.42) saturate(.45) contrast(.92)';
        img.style.borderRadius = '999px';
      } else {
        img.style.filter = 'brightness(1.78) saturate(.48) contrast(.9)';
        img.style.borderRadius = '10px';
      }
    });
  }

  /* =========================================================================
   * 3.10c 评论区默认收起
   *      把 #flowthread 整个包进折叠卡片，标题显示评论楼层数，
   *      点击展开/收起（与表格折叠卡同款动画）。
   * =======================================================================*/
  function foldComments() {
    if (!state.autofold) return;
    var ft = document.getElementById('flowthread');
    if (!ft || ft.closest('.ys-lg-fold') || ft.dataset.yslgComment) return;
    ft.dataset.yslgComment = '1';
    var count = ft.querySelectorAll('.comment-thread').length;

    var fold = document.createElement('div');
    fold.className = 'ys-lg-fold ys-lg-comment-fold';
    var head = document.createElement('div');
    head.className = 'ys-lg-fold-head';
    var title = document.createElement('span');
    title.className = 'ys-lg-fold-title';
    title.textContent = '评论区';
    var meta = document.createElement('span');
    meta.className = 'ys-lg-fold-meta';
    meta.textContent = count ? count + ' 条 · 点击展开' : '点击展开';
    var arrow = document.createElement('span');
    arrow.className = 'ys-lg-fold-arrow';
    head.appendChild(title); head.appendChild(meta); head.appendChild(arrow);
    var body = document.createElement('div');
    body.className = 'ys-lg-fold-body';

    ft.parentNode.insertBefore(fold, ft);
    body.appendChild(ft);
    fold.appendChild(head);
    fold.appendChild(body);
    head.addEventListener('click', function () {
      var open = fold.classList.contains('ys-lg-open');
      if (open) {
        body.style.maxHeight = body.scrollHeight + 'px';
        requestAnimationFrame(function () {
          fold.classList.remove('ys-lg-open');
          body.style.maxHeight = '0px';
        });
      } else {
        fold.classList.add('ys-lg-open');
        body.style.maxHeight = body.scrollHeight + 'px';
        body.addEventListener('transitionend', function te(e) {
          if (e.propertyName === 'max-height' && fold.classList.contains('ys-lg-open')) {
            body.style.maxHeight = 'none';
            body.removeEventListener('transitionend', te);
          }
        });
      }
    });
  }

  /* =========================================================================
   * 3.10 首页小徽章玻璃化（机制/攻略/新手/视频/专题/活动）
   *      徽章是内联 background-color 的 span：读出原色，
   *      转成 16% 半透明着色 + 同色系深色文字，明暗两版都可读。
   * =======================================================================*/
  function tintHomeBadges() {
    document.querySelectorAll('span[style*="background-color"]').forEach(function (s) {
      if (s.dataset.yslgTint) return;
      var stl = s.getAttribute('style') || '';
      /* 只处理站点模板的 36x22 小徽章，正文里的彩色 span 不动 */
      if (stl.indexOf('width:36px') === -1 && stl.indexOf('height:22px') === -1) return;
      var m = stl.match(/background-color:\s*(#[0-9a-fA-F]{3,6}|rgb\([^)]+\))/);
      if (!m) return;
      var r, g, b;
      var v = m[1];
      if (v[0] === '#') {
        var h = v.slice(1);
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
      } else {
        var p = v.match(/\d+/g);
        r = +p[0]; g = +p[1]; b = +p[2];
      }
      s.dataset.yslgTint = '1';
      s.style.background = 'rgba(' + r + ',' + g + ',' + b + ',0.16)';
      /* 文字用同色系加深版，浅色底上清晰可读 */
      s.style.color = 'rgb(' + Math.round(r * 0.62) + ',' + Math.round(g * 0.62) + ',' + Math.round(b * 0.62) + ')';
      s.style.borderRadius = '7px';
      s.style.border = '1px solid rgba(' + r + ',' + g + ',' + b + ',0.32)';
      s.style.boxSizing = 'border-box';
    });
  }

  /* =========================================================================
   * 4. 启动
   * =======================================================================*/
  /* 角色页自带背景：必须在 applyStyle 之前捕获原站 body 背景图 */
  captureCharBg();
  applyStyle();
  applyCharBg();
  if (state.heimu) document.documentElement.classList.add('ys-lg-heimu');
  syncTopbar();
  foldWikiTables();
  foldH2Sections();
  foldComments();
  foldHomeSections();
  foldSearchOptions();
  tintHomeBadges();
  tintBakedButtons();
  setTimeout(function () { foldWikiTables(); foldH2Sections(); foldComments(); foldHomeSections(); foldSearchOptions(); tintHomeBadges(); tintBakedButtons(); }, 800);   // 字体/图片加载后补一遍
  setTimeout(function () { tintBakedButtons(); foldComments(); foldHomeSections(); }, 2200);   // 图片加载完成后再补一遍
  /* 首页底部区块懒加载：滚动时节流补染徽章与烤色按钮 */
  var tintTimer = null;
  window.addEventListener('scroll', function () {
    if (tintTimer) return;
    tintTimer = setTimeout(function () { tintTimer = null; tintHomeBadges(); tintBakedButtons(); foldComments(); foldHomeSections(); }, 300);
  }, { passive: true });
  if (document.body) { injectPanel(); syncHeimuLabel(); }
  else document.addEventListener('DOMContentLoaded', function () { injectPanel(); syncHeimuLabel(); });
})();
