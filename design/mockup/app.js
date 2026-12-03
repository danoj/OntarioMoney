(function () {
  "use strict";
  // ---- 2026 Ontario rates (from the build plan, §7; NOT yet re-verified vs CRA T4127) ----
  var R = {
    fed: { br: [[58523, .14], [117045, .205], [181440, .26], [258482, .29], [Infinity, .33]], credit: .14,
           bpaMax: 16452, bpaMin: 14829, bpaFrom: 181440, bpaTo: 258482, cea: 1501 },
    on: { br: [[53891, .0505], [107785, .0915], [150000, .1116], [220000, .1216], [Infinity, .1316]], credit: .0505,
          bpa: 12989, s1: 5818, s2: 7446, reduction: 294 },
    cpp: { rate: .0595, ex: 3500, ympe: 74600, baseShare: .0495 / .0595, rate2: .04, yampe: 85000 },
    ei: { rate: .0163, mie: 68900 }
  };
  function bracketTax(x, br) { var t = 0, lo = 0; for (var i = 0; i < br.length; i++) { var hi = br[i][0]; if (x > lo) t += (Math.min(x, hi) - lo) * br[i][1]; lo = hi; } return t; }
  function rateAt(x, br) { for (var i = 0; i < br.length; i++) if (x < br[i][0]) return br[i][1]; return br[br.length - 1][1]; }
  function ohp(ti) {
    if (ti <= 20000) return 0;
    if (ti <= 36000) return Math.min(300, .06 * (ti - 20000));
    if (ti <= 48000) return Math.min(450, 300 + .06 * (ti - 36000));
    if (ti <= 72000) return Math.min(600, 450 + .25 * (ti - 48000));
    if (ti <= 200000) return Math.min(750, 600 + .25 * (ti - 72000));
    return Math.min(900, 750 + .25 * (ti - 200000));
  }
  function calc(p) {
    var gross = p.salary + p.bonus;
    var cppAll = Math.max(0, Math.min(gross, R.cpp.ympe) - R.cpp.ex) * R.cpp.rate;
    var cppBase = cppAll * R.cpp.baseShare, cppEnh = cppAll - cppBase;
    var cpp2 = Math.max(0, Math.min(gross, R.cpp.yampe) - R.cpp.ympe) * R.cpp.rate2;
    var ei = Math.min(gross, R.ei.mie) * R.ei.rate;
    var ti = Math.max(0, gross - p.rrsp - p.dues - p.rpp - cppEnh - cpp2);
    var bpa = R.fed.bpaMax;
    if (ti > R.fed.bpaFrom) bpa = R.fed.bpaMax - (R.fed.bpaMax - R.fed.bpaMin) * Math.min(1, (ti - R.fed.bpaFrom) / (R.fed.bpaTo - R.fed.bpaFrom));
    var fedGross = bracketTax(ti, R.fed.br);
    var fedCred = (bpa + Math.min(R.fed.cea, gross) + cppBase + ei) * R.fed.credit;
    var fed = Math.max(0, fedGross - fedCred);
    var onGross = bracketTax(ti, R.on.br);
    var onCred = (R.on.bpa + cppBase + ei) * R.on.credit;
    var onBasic = Math.max(0, onGross - onCred);
    var sur = Math.max(0, onBasic - R.on.s1) * .20 + Math.max(0, onBasic - R.on.s2) * .36;
    var onAfter = onBasic + sur;
    var red = Math.max(0, Math.min(onAfter, 2 * R.on.reduction - onAfter));
    var health = ohp(ti);
    var on = onAfter - red + health;
    var tax = fed + on, cppT = cppAll + cpp2;
    var net = gross - tax - cppT - ei - p.rrsp - p.dues - p.rpp;
    return { gross: gross, ti: ti, fed: fed, fedGross: fedGross, fedCred: fedCred, onGross: onGross, onCred: onCred, onBasic: onBasic, sur: sur, red: red, health: health,
             on: on, tax: tax, cpp: cppAll, cppBase: cppBase, cppEnh: cppEnh, cpp2: cpp2, ei: ei, net: net, keep: net + p.rrsp, bpa: bpa };
  }

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n, d) { return (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  var pct = function (n, d) { return (n * 100).toFixed(d == null ? 1 : d) + "%"; };
  var num = function (el) { var v = parseFloat(String(el.value).replace(/[^0-9.]/g, "")); return isFinite(v) ? v : 0; };
  var FREQ = { 52: "every week", 26: "every two weeks", 24: "twice a month", 12: "a month" };
  var FREQK = { 52: "Weekly", 26: "Every 2 weeks", 24: "Twice a month", 12: "Monthly" };
  var COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

  function params(over) {
    var p = { salary: num($("salary")), bonus: num($("bonus")), dues: num($("dues")), rpp: num($("rpp")), rrsp: +$("rrsp").value,
              freq: +(document.querySelector('input[name="freq"]:checked') || { value: 26 }).value };
    for (var k in over) p[k] = over[k];
    return p;
  }
  function setPct(r) { r.style.setProperty("--pct", ((r.value - r.min) / (r.max - r.min) * 100) + "%"); }

  function donut(parts) {
    var svg = $("donut"), cx = 110, cy = 110, ro = 100, ri = 66, total = parts.reduce(function (a, b) { return a + b.v; }, 0);
    var a0 = -Math.PI / 2, gap = 0.018, html = "<desc id=\"donutDesc\">" + parts.map(function (s) { return s.k + " " + fmt(s.v); }).join(", ") + "</desc>";
    parts.forEach(function (s, i) {
      var sweep = s.v / total * Math.PI * 2; if (sweep <= 0) return;
      var a1 = a0 + sweep, g = Math.min(gap, sweep / 3), s0 = a0 + g / 2, s1 = a1 - g / 2;
      var large = (s1 - s0) > Math.PI ? 1 : 0;
      var p = function (r, a) { return (cx + r * Math.cos(a)).toFixed(2) + " " + (cy + r * Math.sin(a)).toFixed(2); };
      html += '<path class="seg" data-i="' + i + '" fill="' + COLORS[i] + '" d="M' + p(ro, s0) + " A" + ro + " " + ro + " 0 " + large + " 1 " + p(ro, s1) + " L" + p(ri, s1) + " A" + ri + " " + ri + " 0 " + large + " 0 " + p(ri, s0) + 'Z"><title>' + s.k + ": " + fmt(s.v) + " (" + pct(s.v / total) + ")</title></path>";
      a0 = a1;
    });
    html += '<text class="c-big" x="110" y="112" text-anchor="middle">' + pct(parts[0].v / total, 0) + '</text><text class="c-small" x="110" y="132" text-anchor="middle">you keep</text>';
    svg.innerHTML = html;
  }
  function legend(parts, total) {
    var tb = $("legend").tBodies[0];
    tb.innerHTML = parts.map(function (s, i) {
      return '<tr data-i="' + i + '"><td><span class="sw" style="background:' + COLORS[i] + '"></span>' + s.k + (s.sub ? ' <span class="sub">' + s.sub + "</span>" : "") + '</td><td class="amt">' + fmt(s.v) + '</td><td class="pct">' + pct(s.v / total) + "</td></tr>";
    }).join("") + '<tr class="total"><td>Salary' + (total !== num($("salary")) ? " + bonus" : "") + '</td><td class="amt">' + fmt(total) + '</td><td class="pct">100%</td></tr>';
  }
  function hover(i) {
    var svg = $("donut"); svg.classList.toggle("has-hover", i != null);
    svg.querySelectorAll(".seg").forEach(function (el) { el.classList.toggle("is-hover", el.getAttribute("data-i") == i); });
    $("legend").querySelectorAll("tr[data-i]").forEach(function (el) { el.classList.toggle("is-hover", el.getAttribute("data-i") == i); });
  }
  function hundred(parts, total) {
    var cells = [], counts = parts.map(function (s) { return Math.floor(s.v / total * 100); }), rem = 100 - counts.reduce(function (a, b) { return a + b; }, 0);
    var fr = parts.map(function (s, i) { return [s.v / total * 100 - counts[i], i]; }).sort(function (a, b) { return b[0] - a[0]; });
    for (var j = 0; j < rem; j++) counts[fr[j][1]]++;
    counts.forEach(function (c, i) { for (var k = 0; k < c; k++) cells.push('<i style="background:' + COLORS[i] + '"></i>'); });
    $("hundred").innerHTML = cells.join("");
    var txt = "Of every $100 you earn, you keep $" + counts[0] + ". Ottawa takes $" + counts[1] + ", Ontario $" + counts[2] + ", CPP $" + counts[3] + " and EI $" + counts[4] + ".";
    $("hundredTxt").textContent = txt; $("hundred").setAttribute("aria-label", txt);
  }

  function render() {
    var p = params({}), r = calc(p);
    var payN = p.freq;
    $("heroYear").textContent = fmt(r.net);
    $("heroMonth").textContent = fmt(r.net / 12);
    $("heroPay").textContent = fmt(r.net / payN);
    $("heroPayLbl").textContent = FREQ[payN];
    $("pinVal").textContent = fmt(r.net / 12) + " / month";
    $("periods").innerHTML = [["Year", 1], ["Month", 12], ["Every 2 weeks", 26], ["Week", 52]].map(function (x) {
      return '<div class="' + (x[1] === payN || (payN === 24 && x[1] === 12 && false) ? "is-on" : "") + '"><span class="k">' + x[0] + '</span><span class="v">' + fmt(r.net / x[1]) + "</span></div>";
    }).join("");
    var r2 = calc(params({ salary: p.salary + 1000 }));
    var lost = 1000 - (r2.net - r.net);
    $("plain1").textContent = "Your next $1,000 of pay loses about " + fmt(lost) + " to tax, CPP and EI.";
    var days = Math.round((r.tax + r.cpp + r.cpp2 + r.ei) / r.gross * 260);
    $("plain2").textContent = "You work roughly the first " + days + " workdays of the year to cover your tax, CPP and EI.";
    $("stTax").textContent = fmt(r.tax);
    $("stTaxP").textContent = "Federal " + fmt(r.fed) + " · Ontario " + fmt(r.on);
    $("stAvg").textContent = pct(r.tax / r.gross);
    var marg = calc(params({ salary: p.salary + 100 })).tax - r.tax;
    $("stMarg").textContent = pct(marg / 100, 2);

    var parts = [{ k: "You keep", v: r.net + p.rrsp + p.dues + p.rpp, sub: p.rrsp ? "incl. " + fmt(p.rrsp) + " RRSP" : "" },
                 { k: "Federal tax", v: r.fed }, { k: "Ontario tax", v: r.on, sub: r.health ? "incl. " + fmt(r.health) + " health premium" : "" },
                 { k: "CPP", v: r.cpp + r.cpp2, sub: r.cpp2 ? "incl. " + fmt(r.cpp2) + " CPP2" : "" }, { k: "EI", v: r.ei }];
    donut(parts); legend(parts, r.gross); hundred(parts, r.gross);

    // levers
    var rr = calc(params({ rrsp: p.rrsp + 5000 })), raise = calc(params({ salary: p.salary + 5000 }));
    var allBr = R.fed.br.map(function (b) { return b[0]; }).concat(R.on.br.map(function (b) { return b[0]; })).filter(isFinite).sort(function (a, b) { return a - b; });
    var next = allBr.filter(function (b) { return b > r.ti; })[0];
    var L = [
      { if: "Put $5,000 more into your RRSP", then: "Tax drops " + fmt(r.tax - rr.tax), up: true, why: "Your take-home falls only " + fmt(r.net - rr.net) + ", because the tax saving covers the rest.", act: function () { $("rrsp").value = Math.min(20000, p.rrsp + 5000); } },
      { if: "Get a $5,000 raise", then: "You keep " + fmt(raise.net - r.net), up: true, why: "That's " + fmt((raise.net - r.net) / 12) + " more a month. The other " + fmt(5000 - (raise.net - r.net)) + " goes to tax, CPP and EI.", act: function () { setSalary(p.salary + 5000); } },
      { if: "Get paid monthly instead", then: fmt(r.net / 12) + " per cheque", up: false, why: "Same yearly total. Fewer, bigger cheques: 12 instead of " + payN + ".", act: function () { $("f12").checked = true; } }
    ];
    $("levers").innerHTML = L.map(function (l, i) { return '<div class="om-lever"><span class="if">' + l.if + '</span><span class="then' + (l.up ? " up" : "") + '">' + l.then + '</span><span class="why">' + l.why + '</span><button class="try" type="button" data-l="' + i + '">Try it</button></div>'; }).join("");
    $("levers").querySelectorAll(".try").forEach(function (b) { b.onclick = function () { L[+b.dataset.l].act(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" }); }; });
    $("bracketNote").lastElementChild.textContent = next
      ? "Your taxable income is " + fmt(r.ti) + ". The next bracket starts at " + fmt(next) + ", " + fmt(next - r.ti) + " away. Only the dollars above it pay the higher rate."
      : "You're in the top bracket for both federal and Ontario tax.";

    // compare
    var offer = num($("offer")), rb = calc(params({ salary: offer }));
    $("cmpA").textContent = fmt(r.net); $("cmpAs").textContent = "on " + fmt(p.salary);
    $("cmpB").textContent = fmt(rb.net);
    var d = rb.net - r.net;
    $("cmpDelta").innerHTML = "The offer is " + fmt(Math.abs(offer - p.salary)) + (offer >= p.salary ? " more" : " less") + " on paper. You'd take home <strong>" + fmt(Math.abs(d)) + (d >= 0 ? " more" : " less") + "</strong> a year, or " + fmt(Math.abs(d) / 12) + " a month.";

    // worksheet
    var rows = [
      ["10100", "Employment income (salary + bonus)", r.gross], ["20700", "Workplace pension (RPP)", -p.rpp], ["20800", "RRSP deduction", -p.rrsp], ["21200", "Union dues", -p.dues],
      ["22215", "CPP enhanced + CPP2 deduction", -(r.cppEnh + r.cpp2)], ["26000", "Taxable income", r.ti, 1],
      ["", "Federal tax on brackets", r.fedGross], ["35000", "Federal credits (basic, employment, CPP, EI) × 14%", -r.fedCred], ["42000", "Net federal tax", r.fed, 1],
      ["", "Ontario tax on brackets", r.onGross], ["", "Ontario credits × 5.05%", -r.onCred], ["", "Ontario surtax", r.sur], ["", "Ontario tax reduction", -r.red], ["", "Ontario Health Premium", r.health], ["42800", "Ontario tax", r.on, 1],
      ["30800", "CPP contributions (incl. CPP2)", r.cpp + r.cpp2], ["31200", "EI premiums", r.ei], ["", "Take-home pay", r.net, 1]
    ];
    $("sheet").tBodies[0].innerHTML = rows.map(function (x) { return '<tr class="' + (x[3] ? "sum" : "") + '"><td class="ln">' + (x[0] || "") + "</td><td>" + x[1] + '</td><td class="r">' + fmt(x[2], 2) + "</td></tr>"; }).join("");
    var ladder = R.fed.br.map(function (b, i) { var lo = i ? R.fed.br[i - 1][0] : 0, inB = Math.max(0, Math.min(r.ti, b[0]) - lo); return { lbl: "Federal", rate: b[1], amt: inB, w: inB / Math.max(1, r.ti), you: r.ti > lo && r.ti <= b[0] }; })
      .concat(R.on.br.map(function (b, i) { var lo = i ? R.on.br[i - 1][0] : 0, inB = Math.max(0, Math.min(r.ti, b[0]) - lo); return { lbl: "Ontario", rate: b[1], amt: inB, w: inB / Math.max(1, r.ti), you: r.ti > lo && r.ti <= b[0] }; }));
    $("ladder").innerHTML = '<span class="om-eyebrow">Your taxable income in each bracket</span>' + ladder.filter(function (x) { return x.amt > 0 || x.you; }).map(function (x) {
      return '<div class="row' + (x.you ? " is-you" : "") + '"><span class="rate">' + x.lbl.slice(0, 3) + " " + pct(x.rate, x.rate * 100 % 1 ? 2 : 0) + '</span><span class="bar"><i style="width:' + (x.w * 100).toFixed(1) + '%"></i></span><span class="amt">' + fmt(x.amt) + "</span></div>";
    }).join("");
    $("nx1").textContent = "See how much home " + fmt(p.salary) + " can get you approved for.";
    $("nx2").textContent = "At a " + pct(marg / 100, 2) + " marginal rate, see which one leaves you richer.";
    $("rrspOut").textContent = fmt(p.rrsp);
    setPct($("rrsp")); setPct($("salaryRange"));
    save(p);
  }
  function setSalary(v) { v = Math.max(0, Math.min(10000000, v)); $("salary").value = v.toLocaleString("en-CA"); $("salaryRange").value = Math.max(30000, Math.min(250000, v)); }
  function save(p) { try { localStorage.setItem("ontario-money-profile-v1", JSON.stringify({ v: 1, salary: p.salary, freq: p.freq, rrsp: p.rrsp })); } catch (e) {} }
  function load() { try { var s = JSON.parse(localStorage.getItem("ontario-money-profile-v1") || "null"); if (s && s.v === 1) { setSalary(s.salary); $("rrsp").value = s.rrsp; var f = $("f" + s.freq); if (f) f.checked = true; } } catch (e) {} }

  // events
  $("salary").addEventListener("input", function () { setSalary(num(this)); var el = this; requestAnimationFrame(function () { el.selectionStart = el.selectionEnd = el.value.length; }); render(); });
  $("salaryRange").addEventListener("input", function () { setSalary(+this.value); render(); });
  ["rrsp", "bonus", "dues", "rpp", "offer"].forEach(function (id) { $(id).addEventListener("input", render); });
  document.querySelectorAll('input[name="freq"]').forEach(function (el) { el.addEventListener("change", render); });
  $("clear").onclick = function () { try { localStorage.removeItem("ontario-money-profile-v1"); } catch (e) {} setSalary(75000); $("rrsp").value = 0; $("f26").checked = true; ["bonus", "dues", "rpp"].forEach(function (id) { $(id).value = 0; }); render(); };
  $("donut").addEventListener("mouseover", function (e) { var i = e.target.getAttribute && e.target.getAttribute("data-i"); hover(i); });
  $("donut").addEventListener("mouseleave", function () { hover(null); });
  $("legend").addEventListener("mouseover", function (e) { var tr = e.target.closest("tr[data-i]"); hover(tr ? tr.getAttribute("data-i") : null); });
  $("legend").addEventListener("mouseleave", function () { hover(null); });
  document.querySelectorAll(".om-chartswitch button").forEach(function (b) { b.onclick = function () {
    document.querySelectorAll(".om-chartswitch button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
    $("chartDonut").hidden = b.dataset.chart !== "donut"; $("chartHundred").hidden = b.dataset.chart !== "hundred"; }; });
  $("notify").addEventListener("submit", function (e) { e.preventDefault(); $("notifyMsg").hidden = false; });

  // mobile pinned answer
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { $("pin").classList.toggle("is-on", !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe($("answer"));

  // library swatches
  function sw(list, el) { $(el).innerHTML = list.map(function (s) { return '<div class="lib-sw"><i style="background:var(' + s[0] + ')"></i><div><b>' + s[1] + '</b><span>' + s[2] + '</span><code>' + s[0] + "</code></div></div>"; }).join(""); }
  sw([["--brand", "Lake", "Brand colour. Links, buttons, focus"], ["--keep", "Keep", "Money you keep"], ["--ink", "Ink", "Text"], ["--ink-2", "Ink 2", "Secondary text"], ["--bg", "Page", "Background"], ["--surface", "Card", "Cards and inputs"], ["--line", "Line", "Borders"], ["--warn", "Warning", "Status only"], ["--bad", "Problem", "Status only"]], "swUi");
  sw([["--s1", "1 · Keep", "Take-home"], ["--s2", "2 · Federal", "Federal tax"], ["--s3", "3 · Provincial", "Ontario tax"], ["--s4", "4 · CPP", "Pension"], ["--s5", "5 · EI", "Insurance"]], "swChart");

  // views
  function route() {
    var v = location.hash === "#library" ? "library" : "salary";
    $("view-salary").hidden = v !== "salary"; $("view-library").hidden = v !== "library";
    document.querySelectorAll(".rv-tabs a").forEach(function (a) { a.setAttribute("aria-current", a.dataset.view === v ? "true" : "false"); });
  }
  window.addEventListener("hashchange", function () { route(); window.scrollTo(0, 0); });
  load(); route(); render();
  window.__calc = calc;
})();
