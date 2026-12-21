/* 사이트 공통 스크립트 (jQuery 없이).
   분양 당시 design.js(인터넷 아카이브 사본)의 메뉴·탭 동작을 그대로 옮기고, 키보드로도 메뉴가 펼쳐지게 함. */

/** 상단 메뉴: 마우스를 올리거나 키보드 초점이 들어오면 하위 메뉴 펼침 */
function gnb() {
  var g = document.querySelector('div.gnb');
  var head = document.querySelector('div.head');
  if (!g || !head) return;
  var open = function () { head.classList.add('on'); };
  var close = function () { head.classList.remove('on'); };
  g.addEventListener('mouseenter', open);
  g.addEventListener('mouseleave', close);
  g.addEventListener('focusin', open);
  g.addEventListener('focusout', function (e) {
    if (!g.contains(e.relatedTarget)) close();
  });
}

/** 탭: class="tab" 링크의 #대상만 보이게. 그림 탭이면 그림 파일 이름의 _off/_on(확장자 ext)을 바꿈 */
function initTabs(tabContainerID, ext) {
  var box = document.getElementById(tabContainerID);
  if (!box) return;
  var tabs = Array.prototype.filter.call(box.getElementsByTagName('a'), function (a) {
    return a.className === 'tab';
  });
  var current = null;
  var show = function (a) {
    if (current === a) return;
    if (current) {
      current.targetEl.style.display = 'none';
      if (current.imgEl) current.imgEl.src = current.imgEl.src.replace('_on' + ext, '_off' + ext);
      else current.className = current.className.replace(' on', '');
      current.removeAttribute('aria-current');
    }
    a.targetEl.style.display = 'block';
    if (a.imgEl) a.imgEl.src = a.imgEl.src.replace('_off' + ext, '_on' + ext);
    else a.className += ' on';
    a.setAttribute('aria-current', 'true');
    current = a;
  };
  tabs.forEach(function (a) {
    a.targetEl = document.getElementById(a.href.split('#')[1]);
    if (!a.targetEl) return;
    a.targetEl.style.display = 'none';
    a.imgEl = a.getElementsByTagName('img').item(0);
    a.addEventListener('click', function (e) {
      e.preventDefault();
      show(a);
    });
  });
  // 주소에 #탭 이름이 있으면 그 탭, 없으면 첫 탭
  var want = location.hash.slice(1);
  var first = tabs.filter(function (a) { return a.targetEl && a.targetEl.id === want; })[0] || tabs.filter(function (a) { return a.targetEl; })[0];
  if (first) show(first);
}

/* 각 쪽에 남아 있는 옛 호출 이름 */
function initTabMenu(id) { initTabs(id, '.gif'); }
function initTabMenuJpg(id) { initTabs(id, '.jpg'); }

/* 그림 지도(area) 좌표를 줄어든 그림 크기에 맞춤 (2026) */
(function () {
  function fit() {
    document.querySelectorAll('img[usemap]').forEach(function (img) {
      var map = document.querySelector('map[name="' + img.getAttribute('usemap').slice(1) + '"]');
      if (!map || !img.naturalWidth) return;
      var k = img.clientWidth / img.naturalWidth;
      map.querySelectorAll('area').forEach(function (a) {
        if (!a.dataset.coords) a.dataset.coords = a.getAttribute('coords');
        a.setAttribute('coords', a.dataset.coords.split(',').map(function (v) { return Math.round(v * k); }).join(','));
      });
    });
  }
  window.addEventListener('load', fit);
  window.addEventListener('resize', fit);
})();
