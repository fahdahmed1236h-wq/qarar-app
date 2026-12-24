/* QARAR — حاسبة معادلات آمنة بدل eval/new Function.
   تدعم: أرقام، متغيرات من scope صريح، + - * / %، أقواس،
   مقارنات، && || !، وternary. أي رمز/استدعاء/خاصية خارج كده يترفض. */
(function (root) {
  'use strict';
  function tokenize(src) {
    var s = String(src || ''), out = [], i = 0;
    if (s.length > 500) throw new Error('formula too long');
    while (i < s.length) {
      var c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      var two = s.slice(i, i + 2);
      if (['<=', '>=', '==', '!=', '&&', '||'].indexOf(two) > -1) { out.push({ t: 'op', v: two }); i += 2; continue; }
      if ('+-*/%()?:<>!'.indexOf(c) > -1) { out.push({ t: 'op', v: c }); i++; continue; }
      var num = s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
      var id = s.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
      throw new Error('bad formula token: ' + c);
    }
    out.push({ t: 'end', v: '' });
    return out;
  }
  function evaluate(src, scope) {
    var toks = tokenize(src), pos = 0, vars = scope || {}, depth = 0;
    function finite(x) { if (typeof x !== 'number' || !isFinite(x)) throw new Error('non-finite formula step'); return x; }
    function peek() { return toks[pos]; }
    function take(v) { if (peek().v === v) { pos++; return true; } return false; }
    function expect(v) { if (!take(v)) throw new Error('expected ' + v); }
    function primary() {
      var tok = toks[pos++];
      if (tok.t === 'num') return tok.v;
      if (tok.t === 'id') {
        if (!Object.prototype.hasOwnProperty.call(vars, tok.v)) throw new Error('unknown variable: ' + tok.v);
        var v = Number(vars[tok.v]);
        if (!isFinite(v)) throw new Error('non-numeric variable: ' + tok.v);
        return v;
      }
      if (tok.v === '(') { if (++depth > 50) throw new Error('formula too deep'); var x = ternary(); depth--; expect(')'); return finite(x); }
      throw new Error('unexpected token: ' + tok.v);
    }
    function unary() {
      if (take('+')) return unary();
      if (take('-')) return finite(-unary());
      if (take('!')) return unary() ? 0 : 1;
      return primary();
    }
    function multiplicative() {
      var x = unary();
      while (['*', '/', '%'].indexOf(peek().v) > -1) {
        var op = toks[pos++].v, y = unary();
        x = finite(op === '*' ? x * y : op === '/' ? x / y : x % y);
      }
      return x;
    }
    function additive() {
      var x = multiplicative();
      while (peek().v === '+' || peek().v === '-') {
        var op = toks[pos++].v, y = multiplicative();
        x = finite(op === '+' ? x + y : x - y);
      }
      return x;
    }
    function comparison() {
      var x = additive();
      while (['<', '>', '<=', '>=', '==', '!='].indexOf(peek().v) > -1) {
        var op = toks[pos++].v, y = additive();
        x = op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y :
            op === '>=' ? x >= y : op === '==' ? x === y : x !== y;
        x = x ? 1 : 0;
      }
      return x;
    }
    function logical() {
      var x = comparison();
      while (peek().v === '&&' || peek().v === '||') {
        var op = toks[pos++].v, y = comparison();
        x = op === '&&' ? (x && y ? 1 : 0) : (x || y ? 1 : 0);
      }
      return x;
    }
    function ternary() {
      var cond = logical();
      if (!take('?')) return cond;
      var yes = ternary(); expect(':'); var no = ternary();
      return cond ? yes : no;
    }
    var result = ternary();
    if (peek().t !== 'end') throw new Error('trailing formula tokens');
    if (typeof result !== 'number' || !isFinite(result)) throw new Error('non-finite formula result');
    return result;
  }
  root.QSafeMath = { evaluate: evaluate };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.QSafeMath;
})(typeof window !== 'undefined' ? window : globalThis);
