// Client-side valuation verifier and interactive sensitivity engine (mirrors lib/model.ts).
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function evaluateSensitivity(row, model, overrides) {
    var cfg = overrides || {};
    var compsScale = typeof cfg.compsScale === 'number' ? cfg.compsScale : 1.0;
    var growthWeight = typeof cfg.growthWeight === 'number' ? cfg.growthWeight : 1.0;
    var maturityWeight = typeof cfg.maturityWeight === 'number' ? cfg.maturityWeight : 1.0;
    var curatorCapture = typeof cfg.curatorCapture === 'number' ? cfg.curatorCapture : null;
    var v = row.valuation;
    var catMult = v.category_multiple * compsScale;
    var capture = curatorCapture !== null && v.category_family === 'Curation & Allocation' ? curatorCapture : v.capture_factor;
    var adjGrowth = clamp(1.0 + (v.growth_multiplier - 1.0) * growthWeight, 0.65, 1.55);
    var adjMaturity = clamp(1.0 + (v.maturity_multiplier - 1.0) * maturityWeight, 0.65, 1.25);
    var effMult = catMult * capture * adjGrowth * adjMaturity * v.chain_multiplier * v.sibling_multiplier;
    var implied = Math.max(1, Math.round(v.effective_tvl_usd * effMult));
    return {
      implied_value_usd: implied,
      effective_multiple: effMult,
      delta_pct: row.implied_value_usd > 0 ? ((implied - row.implied_value_usd) / row.implied_value_usd) * 100 : 0,
    };
  }

  function auditRowFormula(row) {
    var v = row.valuation;
    var reconstructed = Math.max(
      1,
      Math.round(v.effective_tvl_usd * v.category_multiple * v.capture_factor * v.growth_multiplier * v.maturity_multiplier * v.chain_multiplier * v.sibling_multiplier),
    );
    var absDiff = Math.abs(reconstructed - row.implied_value_usd);
    return {
      reconstructed_usd: reconstructed,
      reported_usd: row.implied_value_usd,
      matches: absDiff <= 5 || (row.implied_value_usd > 0 && absDiff / row.implied_value_usd <= 0.001),
      formula_line: fmtCompact(v.effective_tvl_usd) + ' eff.TVL x ' + (v.category_multiple * 100).toFixed(1) + '% comps x ' +
        v.capture_factor.toFixed(2) + ' cap x ' + v.growth_multiplier.toFixed(2) + ' 7d x ' +
        v.maturity_multiplier.toFixed(2) + ' age x ' + v.chain_multiplier.toFixed(2) + ' ch' +
        (v.sibling_multiplier < 1 ? ' x ' + v.sibling_multiplier.toFixed(2) + ' sib' : '') + ' = ' + fmtCompact(row.implied_value_usd),
    };
  }

  function auditScoreFormula(row, weights) {
    var f = row.score_factors;
    var w = weights || { scale: 0.25, momentum: 0.2, sector: 0.2, maturity: 0.15, readiness: 0.2 };
    var weighted = Math.round(f.scale * w.scale + f.momentum * w.momentum + f.sector * w.sector + f.maturity * w.maturity + f.readiness * w.readiness);
    return { weighted_score: weighted, reported_score: row.radar_score, matches: Math.abs(weighted - row.radar_score) <= 1 };
  }

  function fmtCompact(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }

  function fmtPct(n, signed) {
    if (n == null || !isFinite(n)) return 'n/a';
    var p = signed && n > 0 ? '+' : '';
    return Math.abs(n) >= 100 ? p + Math.round(n) + '%' : p + n.toFixed(1) + '%';
  }

  function fmtAge(days) {
    if (days == null) return 'Unlisted';
    return days >= 365 ? (days / 365).toFixed(1) + 'y (' + days + 'd)' : days + 'd';
  }

  global.RadarModelAudit = {
    evaluateSensitivity: evaluateSensitivity,
    auditRowFormula: auditRowFormula,
    auditScoreFormula: auditScoreFormula,
    fmtCompact: fmtCompact,
    fmtPct: fmtPct,
    fmtAge: fmtAge,
  };
})(window);
