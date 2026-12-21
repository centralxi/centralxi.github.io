/* 첫 화면: 호수 입력 → 3D 트윈 주소로 이동. 입력은 이 브라우저 안에서만 쓰고 어디로도 보내지 않음. */
(function () {
  var q = document.getElementById('unit-q');
  var go = document.getElementById('unit-go');
  var msg = document.getElementById('unit-q-msg');
  if (!q || !go) return;

  // 동별 [최고층, 라인별 시작 층] — js/twin-data.js (3D 트윈 자료에서 생성)
  var UNITS = (window.TWIN_DATA && window.TWIN_DATA.UNITS) || {};

  /** "101동 1501호", "101-1501", "3201 1501", "3201동1501" → "3201-1501" (분양 당시 101~119동 = 대장 3201~3219동) */
  function toUnit(s) {
    // 숫자만 붙여 쓴 경우: "1011501"·"101803" → 101 + 1501·803, "32011501"·"3201803" → 3201 + …
    var digits = String(s).replace(/[\s-]/g, '');
    if (/^\d{6,8}$/.test(digits)) {
      var n = digits.indexOf('32') === 0 ? 4 : 3;
      s = digits.slice(0, n) + ' ' + digits.slice(n);
    }
    var m = String(s).replace(/\s+/g, ' ').match(/(\d{3,4})\s*동?\s*[- ]?\s*(\d{3,4})\s*호?/);
    if (!m) return null;
    var dong = Number(m[1]);
    var ho = Number(m[2]);
    if (dong >= 101 && dong <= 119) dong += 3100;
    if (dong < 3201 || dong > 3219) return null;
    var info = UNITS[dong];
    var floor = Math.floor(ho / 100);
    var line = ho % 100;
    if (!info) return null;
    if (line < 1 || line > info[1].length || floor > info[0] || floor < info[1][line - 1]) return { bad: dong + '동 ' + ho + '호는 없는 호수입니다.' };
    return dong + '-' + ho;
  }

  function submit() {
    var u = toUnit(q.value);
    if (!u || u.bad) {
      msg.textContent = u ? u.bad : '동과 호를 함께 적어 주세요 (예: 101동 1501호, 3201-1501).';
      return;
    }
    location.href = '/twin/#v=unit&u=' + u;
  }
  go.addEventListener('click', submit);

  // 첫 화면의 '일조 보기'를 올해 동지로 (3D 트윈의 동지 단추와 같은 12월 21일)
  var sun = document.querySelector('a[href^="/twin/#v=sun&d="]');
  if (sun) sun.setAttribute('href', '/twin/#v=sun&d=' + new Date().getFullYear() + '-12-21');
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') submit();
  });
})();
