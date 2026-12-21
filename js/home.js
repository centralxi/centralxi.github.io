/* 첫 화면: 호수 입력 → 3D 트윈 주소로 이동. 입력은 이 브라우저 안에서만 쓰고 어디로도 보내지 않음. */
(function () {
  var q = document.getElementById('unit-q');
  var go = document.getElementById('unit-go');
  var msg = document.getElementById('unit-q-msg');
  if (!q || !go) return;

  // 동별 [최고층, 라인별 시작 층] — 3D 트윈 자료(twin-src/src/data/dongs_layout.json)에서 옮김
  var UNITS = {"3201":[15,[1,1,1,1]],"3202":[15,[2,2,2,2,2,2,2]],"3203":[15,[1,1,1,1]],"3204":[15,[1,1,1,1]],"3205":[15,[1,1,2,1,1,1]],"3206":[15,[1,1,1,2,1,2]],"3207":[15,[1,1,1,2,1,2]],"3208":[15,[3,3,3,3,1,1]],"3209":[15,[1,1,2,2,2,2]],"3210":[15,[1,1,2,1,1,1]],"3211":[14,[1,1,1,1,1,1]],"3212":[15,[2,2,1,1,1]],"3213":[15,[1,1,1,1]],"3214":[15,[1,1,1,1]],"3215":[15,[1,1,1,2]],"3216":[15,[1,1,1,1]],"3217":[15,[2,2,2,1,1,1,2]],"3218":[15,[1,1,1,3]],"3219":[15,[2,1,1,2]]};

  /** "101동 1501호", "101-1501", "3201 1501", "3201동1501" → "3201-1501" (분양 당시 101~119동 = 대장 3201~3219동) */
  function toUnit(s) {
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
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') submit();
  });
})();
