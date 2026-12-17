// baebae's Starry Archive · 글쓰기 페이지 (write.html)
//
// 서버가 없는 홈페이지라 GitHub에 바로 올린다.
// - 발행한 글: 공개 저장소 starry-archive (data/posts.json이 원본, 글 페이지·목록·sitemap·llms.txt는 거기서 만들어 냄)
// - 임시 저장 글: 비공개 저장소 starry-drafts 의 drafts/*.json
// - 열쇠(GitHub 토큰)는 이 브라우저 localStorage에만 둔다.

(function () {
  'use strict';

  var OWNER = 'kd02110-txt';
  var SITE_REPO = 'starry-archive';
  var DRAFT_REPO = 'starry-drafts';
  var BRANCH = 'main';
  var SITE = 'https://kd02110-txt.github.io/starry-archive/';
  var GA_ID = 'G-K9QM3N58M3';
  var KEY_TOKEN = 'baebae-write-token';
  var KEY_BACKUP = 'baebae-write-backup';

  // 구경용 화면: write.html?demo — 열쇠 없이 예시 글로 둘러보기만. GitHub에는 아무것도 보내지 않고,
  // 이 기기의 진짜 열쇠·임시 백업도 건드리지 않는다.
  var DEMO = /(^|[?&])demo(=|&|$)/.test(location.search.slice(1));
  if (DEMO) KEY_BACKUP = 'baebae-write-demo-backup';
  var DEMO_NO = '구경용 화면이라 저장·발행은 되지 않아요. 버튼과 꾸미기 도구는 마음껏 눌러 보세요.';
  var DEMO_DRAFTS = {
    'drafts/demo-1.json': { postId: null, section: 'diary', kind: 'daily', title: '(예시) 비 오는 날 산책', body: '## 오늘\n\n우산을 쓰고 동네를 한 바퀴 걸었다.\n\n- 따뜻한 차\n- 좋아하는 노래\n\n> 천천히 걸어도 괜찮다.', slug: '', date: '2026-12-16', description: '', by: '', secret: false, savedAt: '2026-12-16T09:30:00Z' },
    'drafts/demo-2.json': { postId: null, section: 'diary', kind: 'diary', title: '(예시) 나만 보는 일기', body: '비밀글은 홈페이지에 올라가지 않고 나만 볼 수 있어요.', slug: '', date: '2026-12-15', description: '', by: '', secret: true, savedAt: '2026-12-15T22:10:00Z' }
  };
  function demoApi(path, opts) {
    if ((opts.method || 'GET') !== 'GET') { var e = new Error(DEMO_NO); e.status = 0; return Promise.reject(e); }
    var m = path.match(/\/contents\/([^?]*)/), f = m ? decodeURI(m[1]) : '';
    if (!m) return Promise.resolve({ permissions: { push: true } });
    if (path.indexOf('/' + SITE_REPO + '/') > 0 && f === 'data/posts.json') {
      return fetch('data/posts.json', { cache: 'no-store' }).then(function (r) { return r.text(); })
        .then(function (t) { return { content: b64encode(t), sha: 'demo' }; });
    }
    if (path.indexOf('/' + DRAFT_REPO + '/') > 0) {
      if (f === 'drafts') return Promise.resolve(Object.keys(DEMO_DRAFTS).map(function (k) { return { path: k, name: k.slice(7), type: 'file', sha: 'demo' }; }));
      if (DEMO_DRAFTS[f]) return Promise.resolve({ content: b64encode(JSON.stringify(DEMO_DRAFTS[f])), sha: 'demo' });
    }
    if (opts.allow404) return Promise.resolve(null);
    return Promise.reject(new Error(DEMO_NO));
  }
  function demoBlock() { if (DEMO) { say(DEMO_NO, 'err'); return true; } return false; }

  var KIND_LABEL = { diary: 'Diary', daily: 'Daily', vlog: 'Vlog', essay: 'Essay', novel: 'Novel', books: 'Books', movies: 'Movies', things: 'Things' };
  var SECTION_LABEL = { diary: 'Diary', writings: 'Writings', favorites: 'Favorites' };
  // Favorites는 글마다 페이지가 없고 favorites.html 안의 카드 한 장
  function isFav(p) { return p.section === 'favorites'; }
  function pages(list) { return list.filter(function (p) { return !isFav(p); }); }

  // 사진: 본문에는 `![설명](파일 이름)` 한 줄. 발행 전에는 비공개 저장소 photos/, 발행하면 공개 저장소 images/posts/
  // 파일 이름 = 찍어 올린 때-임의 글자-가로x세로.jpg (가로세로를 이름에 넣어 두어 페이지가 덜컥거리지 않게)
  var PHOTO_PUBLIC = 'images/posts';
  var PHOTO_PRIVATE = 'photos';
  var PHOTO_NAME = /^(\d{8})-(\d{6})-[a-z0-9]{4}-(\d+)x(\d+)\.jpg$/;
  var PHOTO_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
  var PHOTO_MAX = 1600;
  function photosIn(md) {
    var names = [];
    String(md || '').split('\n').forEach(function (l) {
      var m = l.trim().match(PHOTO_LINE);
      if (m && PHOTO_NAME.test(m[2]) && names.indexOf(m[2]) < 0) names.push(m[2]);
    });
    return names;
  }

  // 영상: 본문에 유튜브 주소 한 줄만 두면 그 자리에서 재생 (파일은 유튜브에, 홈페이지에는 주소만)
  // youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID(세로), /live/ID, /embed/ID
  function videoOf(line) {
    var m = String(line || '').trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*?&)?v=|shorts\/|live\/|embed\/))([A-Za-z0-9_-]{11})(?:[?&#]\S*)?$/);
    return m ? { id: m[1], vertical: /\/shorts\//.test(line) } : null;
  }
  function videoHtml(v) {
    return '<figure class="video' + (v.vertical ? ' vertical' : '') + '"><iframe src="https://www.youtube-nocookie.com/embed/' + v.id +
      '" title="영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></figure>';
  }

  var $ = function (id) { return document.getElementById(id); };
  var token = DEMO ? '' : (localStorage.getItem(KEY_TOKEN) || '');
  var posts = [];      // 발행한 글 (posts.json)
  var drafts = [];     // 임시 글 {path, sha, data}
  var cur = null;      // 지금 쓰는 글

  // ---------------------------------------------------------------- 글자 다루기
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function inline(s) {
    return esc(s).replace(/\*\*\*\*/g, '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function b64encode(text) {
    var bytes = new TextEncoder().encode(text), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64decode(b64) {
    var bin = atob(b64.replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // 본문 → HTML. 한 줄 비우면 문단, 줄바꿈은 그대로, "## " 소제목, "- " 목록, "> " 인용, "---" 구분선, **굵게**, ![설명](사진)
  // photoBase: 그 페이지에서 사진 폴더까지의 길 (글 페이지 '../images/posts/', favorites.html·미리 보기 'images/posts/')
  function render(md, indent, photoBase, preview) {
    indent = indent || '';
    photoBase = photoBase || PHOTO_PUBLIC + '/';
    var lines = String(md || '').replace(/\r/g, '').split('\n');
    var out = [], para = [], list = [], quote = [];
    function flush() {
      if (para.length) { out.push('<p>' + para.map(inline).join('<br>\n' + indent) + '</p>'); para = []; }
      if (list.length) { out.push('<ul>\n' + list.map(function (l) { return indent + '  <li>' + inline(l) + '</li>'; }).join('\n') + '\n' + indent + '</ul>'); list = []; }
      if (quote.length) { out.push('<blockquote><p>' + quote.map(inline).join('<br>\n' + indent) + '</p></blockquote>'); quote = []; }
    }
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, '');
      var m;
      if (!line.trim()) { flush(); return; }
      if ((m = line.trim().match(PHOTO_LINE)) && PHOTO_NAME.test(m[2])) {
        flush();
        var size = m[2].match(PHOTO_NAME);
        out.push('<figure><img src="' + photoBase + m[2] + '" alt="' + esc(m[1]) + '" width="' + size[3] + '" height="' + size[4] + '" loading="lazy"' +
          (preview ? ' data-photo="' + m[2] + '"' : '') + '></figure>');
        return;
      }
      if ((m = videoOf(line))) { flush(); out.push(videoHtml(m)); return; }
      if ((m = line.match(/^##\s+(.*)$/))) { flush(); out.push('<h2>' + inline(m[1]) + '</h2>'); return; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push('<hr>'); return; }
      if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
        if (para.length || quote.length) flush();
        list.push(m[1]); return;
      }
      if ((m = line.match(/^>\s?(.*)$/))) {
        if (para.length || list.length) flush();
        quote.push(m[1]); return;
      }
      if (list.length || quote.length) flush();
      para.push(line.trim());
    });
    flush();
    return out.map(function (b) { return indent + b; }).join('\n');
  }

  function plain(md) {
    return String(md || '').split('\n').filter(function (l) { return !videoOf(l); }).join('\n').replace(/^\s*!\[[^\]]*\]\([^)]*\)\s*$/gm, '').replace(/^\s*(-{3,}|\*{3,})\s*$/gm, '').replace(/^##\s+|^\s*[-*>]\s?|\*\*/gm, '').replace(/\s+/g, ' ').trim();
  }
  function autoDesc(p) {
    var t = plain(p.body);
    return t.length > 80 ? t.slice(0, 80).replace(/\s\S*$/, '') + '…' : t;
  }

  // ---------------------------------------------------------------- 페이지 만들기
  var PAGE = {
    diary: {
      bodyClass: 'diary-page', main: 'd-paper', img: 'diary', current: 'dm-diary',
      alt: '짙은 초록 털실 풀숲과 빨간 열매 덩굴 테두리 위에 물뿌리개, 파랑새, 체리, 밀짚모자, 꽃무늬 찻잔, 장미 덩굴 정원 문 자수 패치. 제목 baebae\'s Starry Archive, personal homepage'
    },
    writings: {
      bodyClass: 'writings writings-page', main: 'd-paper w-paper', img: 'writings/v4', current: 'dm-writings',
      alt: '금색 별 스티치가 놓인 민트 펠트 위 앤티크 장식 크림 글상자와 깃털펜 쥔 손, 모래시계, 은방울꽃 다발, 보라 꽃 덩굴, 지구본, 열쇠 자수 패치. 제목 baebae\'s Starry Archive, personal homepage'
    }
  };

  function postPath(p) { return isFav(p) ? 'favorites.html' : p.section + '/' + p.slug + '.html'; }

  function favName(p) {
    var t = p.title;
    if (p.kind === 'books' && !/^『/.test(t)) return '『' + t + '』';
    if (p.kind === 'movies' && !/^「/.test(t)) return '「' + t + '」';
    return t;
  }
  function favCard(p, indent) {
    indent = indent || '';
    var out = [
      '<li class="fav-card" data-kind="' + p.kind + '">',
      '  <p class="fav-kind">' + KIND_LABEL[p.kind] + '</p>',
      '  <h2 class="fav-name">' + esc(favName(p)) + '</h2>'
    ];
    if (p.by) out.push('  <p class="fav-by">' + esc(p.by) + '</p>');
    if (p.body) out.push('  <div class="fav-note">', render(p.body, '    ', PHOTO_PUBLIC + '/'), '  </div>');
    out.push('</li>');
    return out.join('\n').split('\n').map(function (x) { return indent + x; }).join('\n') + '\n';
  }
  function favListHtml(all) {
    return sorted(all.filter(isFav)).map(function (p) { return favCard(p, '        '); }).join('');
  }

  function postPage(p) {
    var c = PAGE[p.section];
    var title = esc(p.title) + ' · baebae\'s Starry Archive';
    var desc = esc(p.description || autoDesc(p));
    var url = SITE + postPath(p);
    var cover = photosIn(p.body)[0];
    var clip = String(p.body || '').split('\n').map(videoOf).filter(Boolean)[0];
    function tag(name, label) {
      return '      <a class="dm-' + name + '" href="../' + name + '.html"' + (c.current === 'dm-' + name ? ' aria-current="page"' : '') +
        '><picture><source media="(max-width: 699px)" srcset="../images/site/' + c.img + '/tag-' + name + '-m.png"><img src="../images/site/' + c.img + '/tag-' + name + '.png" alt="' + label + '"></picture></a>';
    }
    return [
      '<!DOCTYPE html>',
      '<html lang="ko">',
      '<head>',
      '<!-- Google Analytics (내 기기 제외: 주소 끝에 ?me=1 을 붙여 한 번 열면 그 브라우저의 방문은 세지 않음, ?me=0 으로 되돌림) -->',
      '<script>',
      '  (function () {',
      '    var k = \'baebae-no-ga\';',
      '    try {',
      '      if (/[?&]me=1/.test(location.search)) localStorage.setItem(k, \'1\');',
      '      if (/[?&]me=0/.test(location.search)) localStorage.removeItem(k);',
      '      if (localStorage.getItem(k)) window[\'ga-disable-' + GA_ID + '\'] = true;',
      '    } catch (e) {}',
      '  })();',
      '</script>',
      '<script async src="https://www.googletagmanager.com/gtag/js?id=' + GA_ID + '"></script>',
      '<script>',
      '  window.dataLayer = window.dataLayer || [];',
      '  function gtag(){dataLayer.push(arguments);}',
      '  gtag(\'js\', new Date());',
      '  gtag(\'config\', \'' + GA_ID + '\');',
      '</script>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>' + title + '</title>',
      '<meta name="description" content="' + desc + '">',
      '<link rel="canonical" href="' + url + '">',
      '<meta property="og:type" content="article">',
      '<meta property="og:site_name" content="baebae\'s Starry Archive">',
      '<meta property="og:title" content="' + title + '">',
      '<meta property="og:description" content="' + desc + '">',
      '<meta property="og:url" content="' + url + '">',
      // 사진이 있는 글은 첫 사진을, 사진 없이 영상만 있으면 영상 썸네일을 공유 그림으로
      '<meta property="og:image" content="' + (cover ? SITE + PHOTO_PUBLIC + '/' + cover : clip ? 'https://i.ytimg.com/vi/' + clip.id + '/hqdefault.jpg' : SITE + 'images/site/og-image.jpg') + '">',
      '<meta property="og:image:width" content="' + (cover ? cover.match(PHOTO_NAME)[3] : clip ? '480' : '1200') + '">',
      '<meta property="og:image:height" content="' + (cover ? cover.match(PHOTO_NAME)[4] : clip ? '360' : '630') + '">',
      '<meta property="og:locale" content="ko_KR">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta property="article:published_time" content="' + p.date + '">',
      '<link rel="preconnect" href="https://fonts.googleapis.com">',
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,600&family=Song+Myung&display=swap">',
      '<link rel="stylesheet" href="https://hangeul.pstatic.net/hangeul_static/css/maru-buri.css">',
      '<link rel="stylesheet" href="../css/style.css">',
      '</head>',
      '<body class="' + c.bodyClass + '">',
      '  <a class="skip-link" href="#main">본문으로 바로 가기</a>',
      '  <div class="dstage">',
      '    <picture class="dbg">',
      '      <source media="(max-width: 699px)" srcset="../images/site/' + c.img + '/bg-mobile.jpg">',
      '      <img src="../images/site/' + c.img + '/bg.jpg" width="1586" height="992" alt="' + esc(c.alt) + '">',
      '    </picture>',
      '    <a class="d-title" href="../index.html"><span class="sr-only">baebae\'s Starry Archive 첫 화면으로</span></a>',
      '    <nav class="d-menu" aria-label="메뉴">',
      tag('writings', 'Writings'),
      tag('diary', 'Diary'),
      tag('favorites', 'Favorites'),
      tag('about', 'About'),
      '    </nav>',
      '',
      '    <main id="main" class="' + c.main + '">',
      '      <article>',
      '        <h1 class="page-title">' + esc(p.title) + '</h1>',
      '        <p class="post-meta"><span class="tag">' + KIND_LABEL[p.kind] + '</span></p>',
      '',
      '        <div class="post-body">',
      render(p.body, '          ', '../' + PHOTO_PUBLIC + '/'),
      '        </div>',
      '      </article>',
      '',
      '      <a class="back-link" href="../' + p.section + '.html">← ' + SECTION_LABEL[p.section] + '</a>',
      '    </main>',
      '  </div>',
      '',
      '  <p class="site-note">방문 통계를 위해 구글 애널리틱스를 씁니다.</p>',
      '',
      '<script src="../js/site.js"></script>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  function sorted(list) {
    return list.slice().sort(function (a, b) {
      return (b.date || '').localeCompare(a.date || '') || (b.updated || '').localeCompare(a.updated || '');
    });
  }

  function splice(text, start, end, inner, file) {
    var a = text.indexOf(start), b = text.indexOf(end);
    if (a < 0 || b < a) throw new Error(file + '에서 글 목록 자리 표시를 찾지 못했어요.');
    a = text.indexOf('\n', a) + 1;
    var lineStart = text.lastIndexOf('\n', b) + 1;
    return text.slice(0, a) + inner + text.slice(lineStart);
  }

  function listHtml(section, all) {
    return sorted(all.filter(function (p) { return p.section === section; })).map(function (p) {
      return [
        '        <li class="entry" data-kind="' + p.kind + '">',
        '          <a href="' + postPath(p) + '">',
        '            <h2 class="entry-title">' + esc(p.title) + '</h2>',
        '            <p class="entry-meta"><span class="tag">' + KIND_LABEL[p.kind] + '</span></p>',
        '          </a>',
        '        </li>',
        ''
      ].join('\n');
    }).join('');
  }

  function sitemapInner(all) {
    return sorted(pages(all)).map(function (p) {
      return '  <url><loc>' + SITE + postPath(p) + '</loc><lastmod>' + (p.updated || p.date) + '</lastmod></url>\n';
    }).join('');
  }

  function llmsWith(text, all) {
    var mark = '## 글\n';
    var i = text.indexOf(mark);
    if (i < 0) throw new Error('llms.txt에서 "## 글" 자리를 찾지 못했어요.');
    var lines = sorted(pages(all)).map(function (p) {
      return '- [' + p.title + '](' + SITE + postPath(p) + '): ' + (p.description || autoDesc(p));
    });
    return text.slice(0, i) + mark + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
  }

  // ---------------------------------------------------------------- GitHub
  function api(path, opts) {
    opts = opts || {};
    if (DEMO) return demoApi(path, opts);
    return fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      cache: 'no-store',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (r.status === 404 && opts.allow404) return null;
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = r.status === 401 ? '열쇠가 맞지 않거나 기한이 지났어요. 새 열쇠를 넣어 주세요.'
            : r.status === 403 ? '이 열쇠로는 할 수 없는 일이에요. 열쇠 권한(Contents 읽기·쓰기)을 확인해 주세요.'
            : r.status === 409 || r.status === 422 ? '그사이 다른 곳에서 바뀐 내용이 있어요. 다시 한 번 눌러 주세요.'
            : 'GitHub 응답 ' + r.status;
          var e = new Error(msg); e.status = r.status; e.detail = t; throw e;
        });
      }
      return r.status === 204 ? null : r.json();
    });
  }
  function repo(name) { return '/repos/' + OWNER + '/' + name; }

  function getFile(name, path) {
    return api(repo(name) + '/contents/' + encodeURI(path) + '?ref=' + BRANCH, { allow404: true }).then(function (j) {
      return j ? { text: b64decode(j.content), sha: j.sha } : null;
    });
  }
  // 사진처럼 글자가 아닌 파일: base64 그대로
  function getRaw(name, path) {
    return api(repo(name) + '/contents/' + encodeURI(path) + '?ref=' + BRANCH, { allow404: true }).then(function (j) {
      if (!j) return null;
      if (j.content) return { b64: j.content.replace(/\s/g, ''), sha: j.sha };
      // 1MB가 넘으면 contents가 비어 온다: blob으로 다시
      return api(repo(name) + '/git/blobs/' + j.sha).then(function (b) { return { b64: b.content.replace(/\s/g, ''), sha: j.sha }; });
    });
  }
  function putRaw(name, path, b64, message) {
    return api(repo(name) + '/contents/' + encodeURI(path), { method: 'PUT', body: { message: message, content: b64, branch: BRANCH } });
  }
  // 폴더 안 파일 {이름: sha}
  function listDir(name, dir) {
    return api(repo(name) + '/contents/' + dir + '?ref=' + BRANCH, { allow404: true }).then(function (items) {
      var map = {};
      (items || []).forEach(function (it) { if (it.type === 'file') map[it.name] = it.sha; });
      return map;
    });
  }
  function putFile(name, path, text, sha, message) {
    return api(repo(name) + '/contents/' + encodeURI(path), {
      method: 'PUT', body: { message: message, content: b64encode(text), sha: sha || undefined, branch: BRANCH }
    });
  }
  function deleteFile(name, path, sha, message) {
    return api(repo(name) + '/contents/' + encodeURI(path), { method: 'DELETE', body: { message: message, sha: sha, branch: BRANCH } });
  }

  // 여러 파일을 커밋 하나로 (files: {path: 글자 내용 | {b64: 사진 등} | null(지우기)})
  function commitFiles(name, files, message) {
    var head, baseTree, blobs = {};
    var binary = Object.keys(files).filter(function (p) { return files[p] && typeof files[p] === 'object'; });
    return api(repo(name) + '/git/ref/heads/' + BRANCH).then(function (ref) {
      head = ref.object.sha;
      return api(repo(name) + '/git/commits/' + head);
    }).then(function (c) {
      baseTree = c.tree.sha;
      return binary.reduce(function (chain, path) {
        return chain.then(function () {
          return api(repo(name) + '/git/blobs', { method: 'POST', body: { content: files[path].b64, encoding: 'base64' } })
            .then(function (b) { blobs[path] = b.sha; });
        });
      }, Promise.resolve());
    }).then(function () {
      var tree = Object.keys(files).map(function (path) {
        if (files[path] === null) return { path: path, mode: '100644', type: 'blob', sha: null };
        if (blobs[path]) return { path: path, mode: '100644', type: 'blob', sha: blobs[path] };
        return { path: path, mode: '100644', type: 'blob', content: files[path] };
      });
      return api(repo(name) + '/git/trees', { method: 'POST', body: { base_tree: baseTree, tree: tree } });
    }).then(function (t) {
      return api(repo(name) + '/git/commits', { method: 'POST', body: { message: message, tree: t.sha, parents: [head] } });
    }).then(function (nc) {
      return api(repo(name) + '/git/refs/heads/' + BRANCH, { method: 'PATCH', body: { sha: nc.sha } });
    });
  }

  function loadPosts() {
    return getFile(SITE_REPO, 'data/posts.json').then(function (f) {
      if (!f) throw new Error('홈페이지 저장소에 data/posts.json이 없어요.');
      var j = JSON.parse(f.text);
      return { json: j, list: j.posts || [] };
    });
  }

  function loadDrafts() {
    return api(repo(DRAFT_REPO) + '/contents/drafts?ref=' + BRANCH, { allow404: true }).then(function (items) {
      items = (items || []).filter(function (it) { return /\.json$/.test(it.name); });
      return Promise.all(items.map(function (it) {
        return getFile(DRAFT_REPO, it.path).then(function (f) {
          return { path: it.path, sha: f.sha, data: JSON.parse(f.text) };
        });
      }));
    });
  }

  // ---------------------------------------------------------------- 화면
  function say(msg, kind) {
    var s = $('status');
    s.textContent = msg || '';
    s.className = kind || '';
  }
  function fail(e) {
    console.error(e);
    say(e.message || String(e), 'err');
    busy(false);
  }
  function busy(on) {
    document.querySelectorAll('button').forEach(function (b) { b.disabled = !!on; });
  }
  function show(view) {
    ['v-key', 'v-list', 'v-edit'].forEach(function (v) { $(v).hidden = v !== view; });
    window.scrollTo(0, 0);
  }

  function li(html, onOpen) {
    var el = document.createElement('li');
    el.innerHTML = html;
    if (onOpen) {
      var b = document.createElement('button');
      b.className = 'small'; b.textContent = '열기';
      b.addEventListener('click', onOpen);
      el.appendChild(b);
    }
    return el;
  }
  function tags(p) {
    return '<span class="tag">' + SECTION_LABEL[p.section] + '</span><span class="tag">' + KIND_LABEL[p.kind] + '</span>';
  }

  function drawLists() {
    var d = $('drafts'), s = $('secrets'), p = $('posts');
    d.innerHTML = ''; s.innerHTML = ''; p.innerHTML = '';
    // 비밀글 = secret 표시가 붙은 임시 글 (비공개 저장소에만 있고 홈페이지에는 안 올라감)
    var plain = drafts.filter(function (dr) { return !dr.data.secret; });
    var secret = drafts.filter(function (dr) { return dr.data.secret; });
    [[d, plain, '아직 임시 저장한 글이 없어요.'], [s, secret, '아직 비밀글이 없어요.']].forEach(function (g) {
      if (!g[1].length) g[0].appendChild(li(g[2])).className = 'empty';
      g[1].slice().sort(function (a, b) { return (b.data.savedAt || '').localeCompare(a.data.savedAt || ''); }).forEach(function (dr) {
        var x = dr.data;
        g[0].appendChild(li('<span class="t"><b>' + esc(x.title || '(제목 없음)') + '</b><small>' + tags(x) +
          (x.postId ? ' 발행한 글 고치는 중 · ' : ' ') + esc((x.savedAt || '').slice(0, 16).replace('T', ' ')) + '</small></span>',
          function () { openEditor(Object.assign({}, x, { draftPath: dr.path, draftSha: dr.sha })); }));
      });
    });
    if (!posts.length) p.appendChild(li('아직 발행한 글이 없어요.')).className = 'empty';
    sorted(posts).forEach(function (x) {
      p.appendChild(li('<span class="t"><b>' + esc(x.title) + '</b><small>' + tags(x) + ' ' + esc(x.date) +
        ' · <a href="' + postPath(x) + '" target="_blank" rel="noopener">보기</a></small></span>',
        function () {
          var dr = drafts.find(function (d) { return d.data.postId === x.id; });
          if (dr && !confirm('이 글을 고치던 임시 저장본이 있어요. 임시 저장본을 열까요? (취소를 누르면 발행된 글을 열어요)')) dr = null;
          if (dr) openEditor(Object.assign({}, dr.data, { draftPath: dr.path, draftSha: dr.sha }));
          else openEditor(Object.assign({}, x, { postId: x.id }));
        }));
    });
  }

  function refresh() {
    show('v-list');
    say('불러오는 중…');
    return Promise.all([loadPosts(), loadDrafts()]).then(function (r) {
      posts = r[0].list; drafts = r[1];
      drawLists();
      say('');
      checkBackup();
    }).catch(function (e) {
      if (e.status === 401) { show('v-key'); }
      fail(e);
    });
  }

  // ---------------------------------------------------------------- 편집
  function suggestSlug(section) {
    var base = today(), s = base, n = 2;
    while (posts.some(function (p) { return p.section === section && p.slug === s; })) s = base + '-' + n++;
    return s;
  }

  function openEditor(p) {
    cur = Object.assign({ section: 'diary', kind: 'diary', title: '', body: '', slug: '', date: '', description: '', by: '' }, p);
    $('place').value = cur.section + '/' + cur.kind;
    $('title').value = cur.title;
    $('by').value = cur.by || '';
    placeChanged();
    $('body').value = cur.body;
    $('slug').value = cur.slug;
    $('date').value = cur.date || today();
    $('desc').value = cur.description || '';
    $('secret').checked = !!cur.secret;
    setPreview(false);
    var published = isPublished();
    secretChanged();
    $('unpublish').hidden = !published;
    $('delete-draft').hidden = !cur.draftPath;
    $('edit-state').textContent = published ? (cur.draftPath ? '발행한 글 · 고친 내용 임시 저장됨' : '발행한 글') :
      (cur.draftPath ? (cur.secret ? '🔒 비밀글' : '임시 저장한 글') : '새 글');
    slugHelp();
    show('v-edit');
    say('');
    if (!cur.title) $('title').focus();
  }

  function readForm() {
    var place = $('place').value.split('/');
    cur.section = place[0]; cur.kind = place[1];
    cur.title = $('title').value.trim();
    cur.body = $('body').value.replace(/\s+$/, '');
    cur.slug = $('slug').value.trim().toLowerCase();
    cur.date = $('date').value || today();
    cur.description = $('desc').value.trim();
    cur.by = $('by').value.trim();
    cur.secret = $('secret').checked;
    if (isFav(cur)) { cur.slug = ''; cur.description = ''; } else cur.by = '';
    return cur;
  }

  function isPublished() { return !!cur && !!cur.postId && posts.some(function (x) { return x.id === cur.postId; }); }

  // 비밀글에 체크하면 발행 별 버튼이 '비밀 저장'이 된다 (홈페이지에 올리지 않음)
  function secretChanged() {
    var on = $('secret').checked;
    $('publish').textContent = on ? '비밀 저장' : (isPublished() ? '고친 내용 발행' : '발행하기');
    $('publish').title = on ? '홈페이지에 올리지 않고 비공개 저장소에만 보관해요' : '';
  }

  // Favorites를 고르면 쓰는 칸을 카드에 맞게 바꾼다
  function placeChanged() {
    var fav = $('place').value.indexOf('favorites/') === 0;
    $('by-wrap').hidden = !fav;
    $('title-label').textContent = fav ? '이름 (책·영화 이름에는 『』「」가 저절로 붙어요)' : '제목';
    $('body').placeholder = fav ? '좋아하는 이유 (비워 둬도 돼요)' : '여기에 써 주세요. 줄을 바꾸면 그대로 줄이 바뀌고, 한 줄을 비우면 문단이 나뉘어요.';
    $('more-label').textContent = fav ? '더 보기: 날짜' : '더 보기: 글 주소, 날짜, 한 줄 설명';
    document.querySelectorAll('.page-only').forEach(function (el) { el.hidden = fav; });
    slugHelp();
  }

  function slugHelp() {
    var section = $('place').value.split('/')[0];
    var s = $('slug').value.trim().toLowerCase() || suggestSlug(section);
    $('slug-help').textContent = '주소: ' + SITE + section + '/' + s + '.html' + ($('slug').value.trim() ? '' : ' (비워 두면 이 주소로)');
  }

  // ---------------------------------------------------------------- 네이버 사전·맞춤법 (새 탭으로 열기)
  var SPELL_MAX = 300; // 네이버 맞춤법 검사기가 한 번에 받는 글자 수
  function checkHelp(msg) {
    var h = $('check-help');
    h.textContent = msg || '';
    h.hidden = !msg;
  }
  function bodySel() {
    var t = $('body');
    return { t: t, a: t.selectionStart, b: t.selectionEnd, text: t.value.slice(t.selectionStart, t.selectionEnd) };
  }
  function openDict() {
    var w = bodySel().text.trim().split(/\s+/).slice(0, 3).join(' ');
    window.open('https://ko.dict.naver.com/#/' + (w ? 'search?query=' + encodeURIComponent(w) : 'main'), '_blank', 'noopener');
    checkHelp(w ? '네이버 국어사전에서 “' + w + '”을(를) 찾았어요.' : '낱말을 골라(드래그) 누르면 그 낱말을 바로 찾아요.');
  }
  function openSpell() {
    var s = bodySel(), t = s.t, a = s.a, b = s.b, whole = a === b;
    if (whole) { a = 0; b = t.value.length; }
    var text = t.value.slice(a, b);
    if (!text.trim()) { checkHelp('검사할 글이 없어요. 본문을 먼저 써 주세요.'); return; }
    // 고른 부분을 잠깐 선택해서 복사 (file:// 주소에서도 되는 방법), 안 되면 클립보드 API
    t.focus(); t.setSelectionRange(a, b);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
    if (whole) t.setSelectionRange(s.a, s.b);
    window.open('https://search.naver.com/search.naver?query=' + encodeURIComponent('맞춤법 검사기'), '_blank', 'noopener');
    var n = text.length;
    checkHelp((whole ? '본문 전체' : '고른 부분') + '(' + n + '자)를 복사했어요. 새 탭의 검사기 칸에 붙여넣기(Ctrl+V) 해 주세요.' +
      (n > SPELL_MAX ? ' 검사기는 한 번에 ' + SPELL_MAX + '자까지만 받아요. 문단을 골라서 ' + SPELL_MAX + '자씩 나눠 검사해 주세요.' : '') +
      ' 고친 곳은 여기 본문에 직접 옮겨 주세요.');
  }

  function setPreview(on) {
    $('toggle-preview').setAttribute('aria-pressed', String(on));
    $('toggle-preview').textContent = on ? '다시 쓰기' : '미리 보기';
    $('body').hidden = on; $('preview').hidden = !on;
    if (on) checkHelp('');
    document.querySelectorAll('[data-md]').forEach(function (b) { b.hidden = on; });
    if (on) {
      var p = readForm();
      if (isFav(p)) {
        $('preview').innerHTML = '<ul style="list-style:none">' + favCard(Object.assign({}, p, { title: p.title || '(이름)' })).replace('class="fav-note"', 'class="fav-note post-body"') + '</ul>';
        previewPhotos();
        return;
      }
      $('preview').innerHTML = '<h1 class="page-title">' + esc(p.title || '(제목)') + '</h1><p class="meta"><span class="tag">' + KIND_LABEL[p.kind] +
        '</span></p><div class="post-body">' + render(p.body) + '</div>';
    }
    if (on) previewPhotos();
  }

  // ---------------------------------------------------------------- 사진
  var photoCache = {}; // 이름 → data: 주소 (이 화면에서 올렸거나 한 번 불러온 사진)

  // 미리 보기: 발행된 사진은 홈페이지에서, 아직 비공개인 사진은 비공개 저장소에서 불러온다
  function previewPhotos() {
    $('preview').querySelectorAll('img').forEach(function (img) {
      var name = img.getAttribute('src').split('/').pop();
      if (!PHOTO_NAME.test(name)) return;
      if (photoCache[name]) { img.src = photoCache[name]; return; }
      img.addEventListener('error', function once() {
        img.removeEventListener('error', once);
        getRaw(DRAFT_REPO, PHOTO_PRIVATE + '/' + name).then(function (f) {
          if (!f) { img.alt = '사진을 찾지 못했어요: ' + name; return; }
          photoCache[name] = 'data:image/jpeg;base64,' + f.b64;
          img.src = photoCache[name];
        });
      });
    });
  }

  // 긴 쪽을 1600px로 줄이고 JPEG로 다시 저장한다. 다시 저장하면서 찍은 장소(GPS) 같은 숨은 정보도 사라진다.
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, PHOTO_MAX / Math.max(w, h));
        w = Math.round(w * k); h = Math.round(h * k);
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); // 투명한 PNG도 흰 바탕으로
        g.drawImage(img, 0, 0, w, h);
        var dataUrl = cv.toDataURL('image/jpeg', 0.85);
        resolve({ w: w, h: h, dataUrl: dataUrl, b64: dataUrl.split(',')[1] });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('"' + file.name + '"을(를) 열지 못했어요. 이 브라우저가 읽지 못하는 사진 형식일 수 있어요(아이폰 HEIC 등). JPG나 PNG로 바꿔서 올려 주세요.'));
      };
      img.src = url; // 브라우저가 사진의 회전 정보에 맞춰 바로 세워 준다
    });
  }

  function photoName(w, h) {
    var d = new Date(), z = function (n) { return String(n).padStart(2, '0'); };
    var rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
    return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + '-' + rand + '-' + w + 'x' + h + '.jpg';
  }

  function addPhotos(fileList) {
    if (demoBlock()) return;
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var t = $('body'), at = t.selectionEnd, done = 0, lines = [];
    busy(true);
    files.reduce(function (chain, file) {
      return chain.then(function () {
        say('사진 올리는 중… (' + (done + 1) + '/' + files.length + ')');
        return shrink(file).then(function (s) {
          var name = photoName(s.w, s.h);
          return putRaw(DRAFT_REPO, PHOTO_PRIVATE + '/' + name, s.b64, '사진 (발행 전): ' + name).then(function () {
            photoCache[name] = s.dataUrl;
            lines.push('![사진](' + name + ')');
            done++;
          });
        });
      });
    }, Promise.resolve()).then(function () {
      insertLines(at, lines);
      busy(false);
      say('사진 ' + done + '장을 넣었어요. 괄호 안 "사진"을 사진 설명으로 바꿔 두면 좋아요. 발행하기 전까지는 비공개예요.', 'ok');
    }).catch(function (e) {
      insertLines(at, lines); // 먼저 올라간 사진은 넣어 둔다
      fail(e);
    });
  }

  // 사진 줄은 앞뒤를 한 줄씩 비워 따로 놓는다
  function insertLines(at, lines) {
    if (!lines.length) return;
    var t = $('body'), v = t.value;
    var before = v.slice(0, at), after = v.slice(at);
    var pre = !before || /\n\n$/.test(before) ? '' : /\n$/.test(before) ? '\n' : '\n\n';
    var post = !after || /^\n\n/.test(after) ? '' : /^\n/.test(after) ? '\n' : '\n\n';
    t.setRangeText(pre + lines.join('\n\n') + post, at, at, 'end');
    backup();
  }

  function addVideo() {
    var at = $('body').selectionEnd;
    var url = prompt('유튜브 영상 주소를 붙여 넣어 주세요.\n(유튜브 앱 → 공유 → 링크 복사. "일부 공개"로 올린 영상도 돼요.)');
    if (url == null || !url.trim()) return;
    url = url.trim();
    var v = videoOf(url);
    if (!v) { say('유튜브 영상 주소가 아니에요. youtu.be/… 나 youtube.com/watch?v=… 꼴의 주소를 넣어 주세요.', 'err'); return; }
    insertLines(at, [url]);
    say('영상을 넣었어요. 미리 보기에서 재생해 볼 수 있어요. (비공개 영상은 다른 사람에게 재생되지 않아요.)');
  }

  function wrapSel(before, after, linePrefix) {
    var t = $('body'), a = t.selectionStart, b = t.selectionEnd, v = t.value;
    if (linePrefix) {
      var ls = v.lastIndexOf('\n', a - 1) + 1;
      var chunk = v.slice(ls, b) || '';
      var done = chunk.split('\n').map(function (l) { return linePrefix + l.replace(/^(##\s+|[-*]\s+|>\s?)/, ''); }).join('\n');
      t.setRangeText(done, ls, b, 'end');
    } else {
      t.setRangeText(before + v.slice(a, b) + after, a, b, 'end');
      if (a === b) t.selectionStart = t.selectionEnd = a + before.length;
    }
    t.focus();
    backup();
  }

  var backupTimer;
  function backup() {
    clearTimeout(backupTimer);
    backupTimer = setTimeout(function () {
      if (!cur) return;
      readForm();
      if (cur.title || cur.body) localStorage.setItem(KEY_BACKUP, JSON.stringify(cur));
    }, 800);
  }
  function clearBackup() { clearTimeout(backupTimer); localStorage.removeItem(KEY_BACKUP); }
  function checkBackup() {
    var raw = localStorage.getItem(KEY_BACKUP);
    $('restore').hidden = !raw;
    if (raw) {
      try { $('restore-title').textContent = JSON.parse(raw).title || '(제목 없음)'; } catch (e) { clearBackup(); $('restore').hidden = true; }
    }
  }

  function validate(p, forPublish) {
    if (!p.title) return '제목을 써 주세요.';
    if (forPublish && !p.body && !isFav(p)) return '본문이 비어 있어요.';
    if (p.slug && !/^[a-z0-9][a-z0-9-]*$/.test(p.slug)) return '글 주소는 영어 소문자, 숫자, - 만 쓸 수 있어요.';
    return '';
  }

  function draftData(p) {
    return {
      postId: p.postId || null, section: p.section, kind: p.kind, title: p.title, body: p.body,
      slug: p.slug, date: p.date, description: p.description, by: p.by || '', secret: !!p.secret,
      savedAt: new Date().toISOString()
    };
  }

  function saveDraft() {
    if (demoBlock()) return;
    var p = readForm(), err = validate(p, false);
    if (err) return say(err, 'err');
    // 발행한 글을 비밀글로 바꾸면: 홈페이지에서 내리고 비밀글로 보관
    if (p.secret && isPublished()) return unpublish({ secret: true });
    busy(true); say('임시 저장하는 중…');
    var path = p.draftPath || 'drafts/' + Date.now() + '.json';
    return putFile(DRAFT_REPO, path, JSON.stringify(draftData(p), null, 2), p.draftSha, '임시 저장: ' + p.title).then(function (r) {
      cur.draftPath = path; cur.draftSha = r.content.sha;
      clearBackup();
      return loadDrafts();
    }).then(function (d) {
      drafts = d;
      $('delete-draft').hidden = false;
      busy(false);
      $('edit-state').textContent = p.secret ? '🔒 비밀글' : (isPublished() ? '발행한 글 · 고친 내용 임시 저장됨' : '임시 저장한 글');
      var at = ' (' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ')';
      say(p.secret ? '비밀글로 저장했어요. 홈페이지에는 올라가지 않고, 이 글쓰기 페이지의 비밀글 목록에서만 보여요.' + at
        : '임시 저장했어요. 비공개 저장소에만 있어서 다른 사람은 볼 수 없어요.' + at, 'ok');
    }).catch(fail);
  }

  function publish() {
    if (demoBlock()) return;
    if ($('secret').checked) return saveDraft(); // 비밀글은 발행하지 않고 비공개로 저장
    var p = readForm(), err = validate(p, true);
    if (err) return say(err, 'err');
    if (!p.slug && !isFav(p)) p.slug = suggestSlug(p.section);
    var clash = !isFav(p) && posts.find(function (x) { return x.section === p.section && x.slug === p.slug && x.id !== p.postId; });
    if (clash) return say('같은 주소의 글("' + clash.title + '")이 이미 있어요. 더 보기에서 글 주소를 바꿔 주세요.', 'err');
    var isUpdate = !!p.postId && posts.some(function (x) { return x.id === p.postId; });
    if (!confirm((isUpdate ? '고친 내용을 발행할까요?' : '이 글을 홈페이지에 발행할까요?') + '\n\n' + SECTION_LABEL[p.section] + ' · ' + KIND_LABEL[p.kind] + '\n' + p.title)) return;

    busy(true); say('발행하는 중…');
    var post, files = {}, list, moved = [];
    return loadPosts().then(function (r) {
      list = r.list;
      var old = list.find(function (x) { return x.id === p.postId; });
      post = {
        id: old ? old.id : (p.slug || p.kind) + '-' + Date.now().toString(36),
        section: p.section, kind: p.kind, slug: p.slug, title: p.title,
        description: isFav(p) ? '' : (p.description || autoDesc(p)),
        date: p.date, updated: today(), body: p.body
      };
      if (isFav(p) && p.by) post.by = p.by;
      // 글 페이지는 Diary·Writings만. Favorites 카드는 favorites.html 안에 있으니 그 파일을 지우면 안 된다
      if (old && !isFav(old) && postPath(old) !== postPath(post)) files[postPath(old)] = null;
      list = list.filter(function (x) { return x.id !== post.id; }).concat([post]);
      r.json.posts = sorted(list);
      files['data/posts.json'] = JSON.stringify(r.json, null, 2) + '\n';
      if (!isFav(post)) files[postPath(post)] = postPage(post);
      return bringPhotos(post, files, moved).then(function () { return rebuild(list, files); });
    }).then(function () {
      return commitFiles(SITE_REPO, files, (isUpdate ? '글 고침: ' : '글 발행: ') + post.title);
    }).then(function () {
      if (p.draftPath) return deleteFile(DRAFT_REPO, p.draftPath, p.draftSha, '발행해서 임시 글 정리: ' + post.title);
    }).then(function () {
      clearBackup();
      return refresh();
    }).then(function () {
      cur = null; // 다 쓴 글이라 '지금 쓰는 글'에서 뺀다 (안 그러면 사진 정리가 이 글의 사진을 남긴다)
      return cleanPrivatePhotos(moved); // 공개로 옮긴 사진의 비공개 사본 정리
    }).then(function () {
      busy(false);
      var url = SITE + postPath(post);
      var s = $('status');
      s.className = 'ok';
      s.innerHTML = '발행했어요. 1~2분 뒤 홈페이지에 보여요: <a href="' + url + '" target="_blank" rel="noopener">' + esc(post.title) + '</a>';
    }).catch(fail);
  }

  // 발행할 글의 사진: 아직 비공개면 공개 저장소로 옮길 목록(files)에 넣는다
  function bringPhotos(post, files, moved) {
    var names = photosIn(post.body);
    if (!names.length) return Promise.resolve();
    return Promise.all([listDir(SITE_REPO, PHOTO_PUBLIC), listDir(DRAFT_REPO, PHOTO_PRIVATE)]).then(function (r) {
      var pub = r[0], priv = r[1];
      return names.reduce(function (chain, name) {
        return chain.then(function () {
          if (pub[name]) return;
          if (!priv[name]) throw new Error('본문에 넣은 사진을 찾지 못했어요: ' + name + '\n그 줄을 지우고 사진을 다시 넣어 주세요.');
          say('사진 옮기는 중… ' + name);
          return getRaw(DRAFT_REPO, PHOTO_PRIVATE + '/' + name).then(function (f) {
            files[PHOTO_PUBLIC + '/' + name] = { b64: f.b64 };
            moved.push(name);
          });
        });
      }, Promise.resolve());
    });
  }

  function usedBy(list) {
    var used = {};
    list.forEach(function (p) { photosIn(p.body).forEach(function (n) { used[n] = true; }); });
    return used;
  }

  // 비공개 사진 정리: candidates 가운데, 그리고 하루 넘게 어디에도 안 쓰인 사진을 지운다.
  // 임시 글이 쓰고 있는 사진은 남긴다. (하루를 기다리는 건 다른 기기에서 막 넣고 아직 저장 안 한 사진을 지우지 않으려고)
  function cleanPrivatePhotos(candidates) {
    return Promise.all([listDir(DRAFT_REPO, PHOTO_PRIVATE), loadDrafts()]).then(function (r) {
      var priv = r[0]; drafts = r[1];
      var keep = usedBy(drafts.map(function (d) { return d.data; }));
      if (cur && cur.body) photosIn(cur.body).forEach(function (n) { keep[n] = true; });
      var dayAgo = Date.now() - 24 * 3600 * 1000, gone = {};
      Object.keys(priv).forEach(function (name) {
        if (keep[name]) return;
        var m = name.match(PHOTO_NAME);
        var t = m ? new Date(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[2].slice(0, 2), +m[2].slice(2, 4)).getTime() : 0;
        if ((candidates || []).indexOf(name) >= 0 || t < dayAgo) gone[PHOTO_PRIVATE + '/' + name] = null;
      });
      if (!Object.keys(gone).length) return;
      return commitFiles(DRAFT_REPO, gone, '안 쓰는 사진 정리');
    }).catch(function (e) { console.warn('사진 정리를 건너뜀', e); }); // 정리는 실패해도 글에는 영향 없음
  }

  // 목록·sitemap·llms.txt를 새 글 목록에 맞춰 다시 만들어 files에 넣는다. 어느 글도 안 쓰는 공개 사진도 지운다.
  function rebuild(list, files) {
    return Promise.all(['diary.html', 'writings.html', 'favorites.html', 'sitemap.xml', 'llms.txt'].map(function (f) { return getFile(SITE_REPO, f); })
      .concat([listDir(SITE_REPO, PHOTO_PUBLIC)])).then(function (r) {
      files['diary.html'] = splice(r[0].text, '<!-- posts:', '<!-- /posts -->', listHtml('diary', list), 'diary.html');
      files['writings.html'] = splice(r[1].text, '<!-- posts:', '<!-- /posts -->', listHtml('writings', list), 'writings.html');
      files['favorites.html'] = splice(r[2].text, '<!-- posts:', '<!-- /posts -->', favListHtml(list), 'favorites.html');
      files['sitemap.xml'] = splice(r[3].text, '<!-- posts -->', '<!-- /posts -->', sitemapInner(list), 'sitemap.xml');
      files['llms.txt'] = llmsWith(r[4].text, list);
      var used = usedBy(list);
      Object.keys(r[5]).forEach(function (name) {
        if (PHOTO_NAME.test(name) && !used[name]) files[PHOTO_PUBLIC + '/' + name] = null;
      });
    });
  }

  function unpublish(opts) {
    if (demoBlock()) return;
    var p = readForm();
    var toSecret = !!(opts && opts.secret);
    if (!toSecret) p.secret = false;
    if (!confirm('"' + p.title + '"을(를) 홈페이지에서 내릴까요?\n글은 지워지지 않고 ' + (toSecret ? '🔒 비밀글로' : '임시 저장한 글로') + ' 옮겨 둬요.')) return;
    busy(true); say('내리는 중…');
    var files = {}, path = p.draftPath || 'drafts/' + Date.now() + '.json';
    var data = draftData(Object.assign({}, p, { postId: null }));
    return putFile(DRAFT_REPO, path, JSON.stringify(data, null, 2), p.draftSha, '발행 내린 글 보관: ' + p.title).then(function () {
      return loadPosts();
    }).then(function (r) {
      var old = r.list.find(function (x) { return x.id === p.postId; });
      if (!old) throw new Error('발행한 글 목록에서 이 글을 찾지 못했어요.');
      if (!isFav(old)) files[postPath(old)] = null; // Favorites 카드는 favorites.html에서 빠지기만 한다
      var list = r.list.filter(function (x) { return x.id !== old.id; });
      r.json.posts = sorted(list);
      files['data/posts.json'] = JSON.stringify(r.json, null, 2) + '\n';
      // 내린 글의 사진은 비공개 저장소로 먼저 옮겨 두고(임시 글이 계속 쓰도록), 공개 쪽은 rebuild가 지운다
      return keepPhotosPrivate(photosIn(p.body).concat(photosIn(old.body)))
        .then(function () { return rebuild(list, files); })
        .then(function () { return commitFiles(SITE_REPO, files, '글 내림: ' + old.title); });
    }).then(function () {
      clearBackup();
      return refresh();
    }).then(function () {
      busy(false);
      say(toSecret ? '홈페이지에서 내리고 🔒 비밀글로 보관했어요. 나만 볼 수 있어요.' : '홈페이지에서 내렸어요. 임시 저장한 글에 남아 있어요.', 'ok');
    }).catch(fail);
  }

  function keepPhotosPrivate(names) {
    if (!names.length) return Promise.resolve();
    return Promise.all([listDir(SITE_REPO, PHOTO_PUBLIC), listDir(DRAFT_REPO, PHOTO_PRIVATE)]).then(function (r) {
      return names.reduce(function (chain, name) {
        return chain.then(function () {
          if (r[1][name] || !r[0][name]) return;
          r[1][name] = true;
          return getRaw(SITE_REPO, PHOTO_PUBLIC + '/' + name).then(function (f) {
            return putRaw(DRAFT_REPO, PHOTO_PRIVATE + '/' + name, f.b64, '발행 내린 글의 사진 보관: ' + name);
          });
        });
      }, Promise.resolve());
    });
  }

  function deleteDraft() {
    if (demoBlock()) return;
    if (!cur.draftPath) return;
    if (!confirm('임시 저장본 "' + (cur.title || '(제목 없음)') + '"을(를) 지울까요? 되돌릴 수 없어요.' + (cur.postId ? '\n(이미 발행한 글은 그대로 있어요.)' : ''))) return;
    busy(true); say('지우는 중…');
    var photos = photosIn(cur.body);
    deleteFile(DRAFT_REPO, cur.draftPath, cur.draftSha, '임시 글 지움: ' + (cur.title || '')).then(function () {
      clearBackup();
      cur = null;
      return cleanPrivatePhotos(photos);
    }).then(function () {
      return refresh();
    }).then(function () { busy(false); say('임시 저장본을 지웠어요.', 'ok'); }).catch(fail);
  }

  // ---------------------------------------------------------------- 연결
  $('save-token').addEventListener('click', function () {
    var t = $('token').value.trim();
    if (!t) return say('열쇠를 붙여 넣어 주세요.', 'err');
    token = t;
    busy(true); say('열쇠 확인하는 중…');
    Promise.all([api(repo(SITE_REPO)), api(repo(DRAFT_REPO))]).then(function (r) {
      if (!r[0].permissions || !r[0].permissions.push || !r[1].permissions || !r[1].permissions.push) {
        throw new Error('이 열쇠는 글을 올릴 권한이 없어요. 두 저장소에 Contents 읽기·쓰기 권한을 주었는지 확인해 주세요.');
      }
      localStorage.setItem(KEY_TOKEN, t);
      $('token').value = '';
      busy(false);
      return refresh();
    }).catch(function (e) {
      token = '';
      if (e.status === 404) e = new Error('저장소를 찾지 못했어요. 열쇠를 만들 때 starry-archive와 starry-drafts 두 저장소를 골랐는지 확인해 주세요.');
      fail(e);
    });
  });
  $('forget-token').addEventListener('click', function () {
    if (demoBlock()) return;
    if (!confirm('이 기기에서 열쇠를 지울까요? 다시 쓰려면 열쇠를 새로 넣어야 해요.')) return;
    localStorage.removeItem(KEY_TOKEN); token = '';
    show('v-key'); say('열쇠를 지웠어요.', 'ok');
  });

  $('new-post').addEventListener('click', function () { clearBackup(); openEditor({}); });
  $('restore-yes').addEventListener('click', function () {
    try { openEditor(JSON.parse(localStorage.getItem(KEY_BACKUP))); } catch (e) { clearBackup(); }
  });
  $('restore-no').addEventListener('click', function () {
    if (confirm('저장하지 않은 글을 버릴까요?')) { clearBackup(); $('restore').hidden = true; }
  });
  $('back').addEventListener('click', function () {
    readForm();
    var dirty = localStorage.getItem(KEY_BACKUP);
    if (dirty && !confirm('저장하지 않은 내용이 있어요. 목록으로 갈까요?\n(이 기기에는 남겨 둬서 다음에 이어 쓸 수 있어요.)')) return;
    refresh();
  });
  $('toggle-preview').addEventListener('click', function () { setPreview($('preview').hidden); });
  document.querySelectorAll('[data-md]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-md');
      if (k === 'h2') wrapSel('', '', '## ');
      else if (k === 'ul') wrapSel('', '', '- ');
      else if (k === 'quote') wrapSel('', '', '> ');
      else if (k === 'bold') wrapSel('**', '**');
      else if (k === 'hr') wrapSel('\n---\n', '');
      else if (k === 'photo') $('photo-input').click();
      else if (k === 'video') addVideo();
      else if (k === 'dict') openDict();
      else if (k === 'spell') openSpell();
    });
  });
  ['title', 'body', 'slug', 'date', 'desc', 'place'].forEach(function (id) {
    $(id).addEventListener('input', backup);
  });
  $('slug').addEventListener('input', slugHelp);
  $('place').addEventListener('change', placeChanged);
  $('by').addEventListener('input', backup);
  $('save-draft').addEventListener('click', saveDraft);
  $('publish').addEventListener('click', publish);
  $('unpublish').addEventListener('click', function () { unpublish(); });
  $('secret').addEventListener('change', function () { secretChanged(); backup(); });
  $('delete-draft').addEventListener('click', deleteDraft);
  $('photo-input').addEventListener('change', function () {
    var files = this.files;
    addPhotos(files);
    this.value = ''; // 같은 사진을 다시 고를 수 있게
  });
  window.addEventListener('beforeunload', function (e) {
    if (!$('v-edit').hidden && localStorage.getItem(KEY_BACKUP)) { e.preventDefault(); e.returnValue = ''; }
  });

  // 테스트용으로 바깥에 꺼내 둠
  window.__write = { videoOf: videoOf, shrink: shrink, photoName: photoName, autoDesc: autoDesc, photosIn: photosIn, render: render, postPage: postPage, favListHtml: favListHtml, listHtml: listHtml, sitemapInner: sitemapInner, llmsWith: llmsWith, splice: splice };

  if (DEMO) {
    var note = document.createElement('p');
    note.className = 'notice demo-note';
    note.innerHTML = '👀 <b>구경용 화면</b>이에요. 예시 글로 둘러볼 수 있고, 저장·발행은 되지 않아요.';
    var wrap = document.querySelector('.wrap'); wrap.insertBefore(note, wrap.firstChild);
    document.title = '글쓰기 (구경용) · ' + document.title;
  }
  if (token || DEMO) refresh(); else show('v-key');
})();
