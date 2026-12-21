/* 호수 입력 → 동·호 숫자. 3D 트윈의 parseUnitQuery(twin-src/src/domain/model.ts)와 같은 규칙 — 같은 예시로 함께 시험함(unitQuery.test.ts).
   - 숫자만 6~8자리로 붙여 쓴 경우만 나눔: "1011501"·"101803" → 101 + 1501·803, "32011501"·"3201803" → 3201 + …
   - 그 밖에는 "101동 1501호", "101-1501", "3201 1501", "3201동1501" 꼴만 받음 (앞뒤에 다른 글자가 있으면 받지 않음)
   동 번호가 맞는지(101~119, 3201~3219)는 부르는 쪽에서 봄. */
(function (root) {
  function splitUnitQuery(s) {
    var t = String(s).trim();
    if (/^\d{6,8}$/.test(t)) {
      var n = t.indexOf('32') === 0 && t.length >= 7 ? 4 : 3;
      return { dong: Number(t.slice(0, n)), ho: Number(t.slice(n)) };
    }
    var m = /^(\d{3,4})\s*(?:동)?\s*[-\s]?\s*(\d{3,4})\s*(?:호)?$/.exec(t);
    return m ? { dong: Number(m[1]), ho: Number(m[2]) } : null;
  }
  root.splitUnitQuery = splitUnitQuery;
})(window);
