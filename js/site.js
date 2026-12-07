// baebae's Starry Archive

// 케이크 로딩: 첫 화면을 열 때마다(새로고침 포함) 한 바퀴(2.1초)만. 누르면 바로 넘어감.
(function () {
  var intro = document.getElementById('intro');
  if (!intro) return;
  intro.hidden = false;
  var done = false;
  function close() {
    if (done) return;
    done = true;
    intro.classList.add('hide');
    setTimeout(function () { intro.remove(); }, 600);
  }
  var gif = intro.querySelector('img');
  function start() { setTimeout(close, 2100); }
  if (gif.complete && gif.naturalWidth) start();
  else {
    gif.addEventListener('load', start);
    gif.addEventListener('error', close);
  }
  setTimeout(close, 6000); // 그림이 늦게 오더라도 6초 넘게 막지 않기
  intro.addEventListener('click', close);
})();

// 탭: 글 목록이나 Favorites를 분류별로 골라 보기
(function () {
  document.querySelectorAll('[data-tabs]').forEach(function (tabs) {
    var list = document.getElementById(tabs.getAttribute('data-tabs'));
    var empty = document.getElementById(tabs.getAttribute('data-tabs') + '-empty');
    var buttons = tabs.querySelectorAll('button');
    function show(kind) {
      var shown = 0;
      list.querySelectorAll('[data-kind]').forEach(function (item) {
        var match = kind === 'all' || item.getAttribute('data-kind') === kind;
        item.hidden = !match;
        if (match) shown++;
      });
      if (empty) empty.hidden = shown > 0;
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-kind') === kind)); });
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-kind')); });
    });
    show('all');
  });
})();

// 반짝이: 마우스를 쓰는 화면에서만, 움직임 줄이기 설정을 켠 사람에게는 끔
(function () {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var colors = ['#f6c94e', '#ffe9a8', '#fff7dc', '#f4a9c0', '#ffffff'];
  var lastX = 0, lastY = 0, lastT = 0;
  document.addEventListener('mousemove', function (e) {
    var now = performance.now();
    var dist = Math.hypot(e.clientX - lastX, e.clientY - lastY);
    if (dist < 14 || now - lastT < 28) return;
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    var s = document.createElement('span');
    s.className = 'sparkle';
    var size = 7 + Math.random() * 8;
    s.style.setProperty('--s', size + 'px');
    s.style.setProperty('--dx', (Math.random() * 16 - 8) + 'px');
    s.style.setProperty('--rot', (Math.random() * 120 - 60) + 'deg');
    s.style.left = (e.clientX + Math.random() * 10 - 5) + 'px';
    s.style.top = (e.clientY + 6 + Math.random() * 10 - 5) + 'px';
    var c = colors[Math.floor(Math.random() * colors.length)];
    s.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="' + c + '" d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z"/></svg>';
    document.body.appendChild(s);
    s.addEventListener('animationend', function () { s.remove(); });
  });
})();
