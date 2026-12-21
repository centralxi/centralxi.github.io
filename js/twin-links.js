/* 동호수 배치도: 배치도 그림 위 각 동을 누르면 3D 트윈에서 그 동을 연다.
   동 외곽선은 js/twin-data.js(그림 속 세대 칸에서 따낸 선, 그림 대비 %; twin-src/scripts/trace_arrange_outlines.py)에 있음. */
(function () {
  var data = window.TWIN_DATA;
  var img = document.querySelector('img[src$="/images/wj_arrange_img_web.jpg"], img[src$="/images/wj_arrange_img.jpg"]');
  if (!data || !img) return;
  var NS = 'http://www.w3.org/2000/svg';
  var box = document.createElement('div');
  box.className = 'arrange-map';
  img.parentNode.insertBefore(box, img);
  box.appendChild(img);
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-label', '동을 누르면 3D 단지에서 그 동을 엽니다');
  Object.keys(data.ARRANGE).forEach(function (code) {
    var name = data.DONGS[code].name;
    var a = document.createElementNS(NS, 'a');
    a.setAttribute('href', '/twin/#dong=' + code);
    a.setAttribute('aria-label', name + '(' + code + '동) 3D로 보기');
    var poly = document.createElementNS(NS, 'polygon');
    poly.setAttribute('points', data.ARRANGE[code].map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
    var title = document.createElementNS(NS, 'title');
    title.textContent = name + ' (' + code + '동) — 3D로 보기';
    poly.appendChild(title);
    a.appendChild(poly);
    svg.appendChild(a);
  });
  box.appendChild(svg);
  var hint = document.createElement('p');
  hint.className = 'twin-hint';
  hint.textContent = '▼ 그림에서 흰 점선으로 둘러싼 동을 누르면 3D 단지에서 그 동을 엽니다. (분양 당시 101~119동 = 건축물대장 3201~3219동)';
  var holder = box.parentNode.tagName === 'P' ? box.parentNode : box;
  holder.parentNode.insertBefore(hint, holder);
})();
