// TOKEN RADAR // Offline Interactive Research Terminal (Zero Network)
(function () {
  'use strict';

  var DATA = window.__RADAR_DATA__;
  var AUDIT = window.RadarModelAudit;
  var ROOT = document.getElementById('app');
  if (!DATA || !Array.isArray(DATA.rows)) {
    ROOT.innerHTML = '<div class="noscript-box">Error: offline snapshot payload (../data.js) not loaded.</div>';
    return;
  }

  var state = {
    tab: 'board',
    query: '',
    universe: 'all',
    category: 'ALL',
    status: 'ALL',
    scoreBand: 'ALL',
    riskFilter: 'ALL',
    sortKey: 'rank',
    sortDir: 'asc',
    page: 1,
    pageSize: 10,
    selectedSlug: DATA.rows[0] ? DATA.rows[0].slug : '',
    compQuery: '',
    sandbox: { compsScale: 1.0, growthWeight: 1.0, maturityWeight: 1.0, curatorCapture: 0.45 },
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function scoreCls(s) { return s >= 74 ? 'score-hi' : s >= 58 ? 'score-mid' : 'score-lo'; }
  function statusCls(st) { return st === 'Ready Now' ? 'status-ready' : st === 'Early Watch' ? 'status-early' : 'status-cautious'; }

  function hasActiveFilters() {
    return state.query.trim() !== '' || state.universe !== 'all' || state.category !== 'ALL' ||
      state.status !== 'ALL' || state.scoreBand !== 'ALL' || state.riskFilter !== 'ALL';
  }

  function getFilteredRows() {
    var q = state.query.trim().toLowerCase();
    var out = DATA.rows.filter(function (r) {
      if (state.universe === 'watchlist' && !r.is_watchlist) return false;
      if (state.universe === 'early' && r.is_watchlist) return false;
      if (state.category !== 'ALL' && r.category !== state.category) return false;
      if (state.status !== 'ALL' && r.farm_status !== state.status) return false;
      if (state.scoreBand === '75' && r.radar_score < 75) return false;
      if (state.scoreBand === '65' && r.radar_score < 65) return false;
      if (state.scoreBand === '55' && r.radar_score < 55) return false;
      if (state.scoreBand === 'lt60' && r.radar_score >= 60) return false;
      if (state.riskFilter === 'LOW' && r.risk_tier !== 'LOW') return false;
      if (state.riskFilter === 'HIGH' && r.risk_tier !== 'HIGH') return false;
      if (state.riskFilter === 'lowmed' && r.risk_tier === 'HIGH') return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.sector_family + ' ' +
          r.chains.join(' ') + ' ' + r.primary_signal + ' ' + r.next_action).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var dir = state.sortDir === 'asc' ? 1 : -1;
    out.sort(function (a, b) {
      var d = 0;
      if (state.sortKey === 'rank') d = a.rank - b.rank;
      else if (state.sortKey === 'name') d = cmpStr(a.name.toLowerCase(), b.name.toLowerCase());
      else if (state.sortKey === 'category') d = cmpStr(a.category, b.category);
      else if (state.sortKey === 'score') d = a.radar_score - b.radar_score;
      else if (state.sortKey === 'implied') d = a.implied_value_usd - b.implied_value_usd;
      else if (state.sortKey === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (state.sortKey === 'change7d') d = (a.change_7d == null ? -9999 : a.change_7d) - (b.change_7d == null ? -9999 : b.change_7d);
      return d !== 0 ? d * dir : a.rank - b.rank;
    });
    return out;
  }

  function findRow(slug) {
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i];
    return DATA.rows[0] || null;
  }

  function getCategories() {
    var m = {};
    for (var i = 0; i < DATA.rows.length; i++) m[DATA.rows[i].category] = (m[DATA.rows[i].category] || 0) + 1;
    return Object.keys(m).map(function (c) { return { name: c, count: m[c] }; })
      .sort(function (a, b) { return b.count - a.count || cmpStr(a.name, b.name); });
  }

  function miniBarsHtml(f) {
    var vals = [f.scale, f.momentum, f.sector, f.maturity, f.readiness];
    return '<span class="mini-bars" aria-hidden="true">' + vals.map(function (v) {
      return '<span class="' + (v >= 72 ? 'on-hi' : v >= 52 ? 'on-mid' : 'on-lo') + '"></span>';
    }).join('') + '</span>';
  }

  function stepCardHtml(st, full) {
    return `<div class="step-card"><div class="step-head"><span class="step-phase">${esc(st.phase)} ${full ? '//' : '·'} ${esc(st.title)}</span><span class="risk-pill risk-${st.risk}">${st.risk}${full ? ' RISK' : ''}</span></div><p class="step-body">${esc(st.action)}</p><div class="step-meta"><span><strong>COST:</strong> ${esc(st.cost)}</span><span><strong>TIME:</strong> ${esc(st.time)}</span></div></div>`;
  }

  function tierLabel(r) {
    return r.is_watchlist ? 'WATCHLIST >=$50M' : r.tvl_usd >= DATA.floor_usd ? 'EXTENDED >=$50M' : 'EARLY <$50M';
  }

  function factorBarsHtml(f) {
    var rows = [['Scale (25%)', f.scale], ['Activity* (20%)', f.momentum], ['Sector (20%)', f.sector], ['Maturity (15%)', f.maturity], ['Readiness (20%)', f.readiness]];
    return '<div class="factor-list">' + rows.map(function (it) {
      var cls = it[1] >= 74 ? '' : it[1] >= 56 ? ' mid' : ' lo';
      return `<div class="factor-row"><span>${esc(it[0])}</span><div class="factor-track"><div class="factor-fill${cls}" style="width:${it[1]}%"></div></div><span class="num right">${it[1]}</span></div>`;
    }).join('') + '</div>';
  }

  function renderHeader() {
    var a = DATA.audit;
    return `<header class="cmd-header">
      <div class="brand-group">
        <svg class="radar-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="none" stroke="#1c2f24" stroke-width="1.5"/>
          <circle cx="12" cy="12" r="6" fill="none" stroke="#2d4c39" stroke-width="1"/>
          <line x1="12" y1="2" x2="12" y2="22" stroke="#1c2f24" stroke-width="1"/>
          <line x1="2" y1="12" x2="22" y2="12" stroke="#1c2f24" stroke-width="1"/>
          <path d="M12 12 L19.5 6.5 A9.5 9.5 0 0 0 12 2.5 Z" fill="#34e882" fill-opacity="0.28"/>
          <line x1="12" y1="12" x2="19.5" y2="6.5" stroke="#34e882" stroke-width="1.6"/>
          <circle cx="16" cy="9" r="1.5" fill="#34e882"/><circle cx="12" cy="12" r="1.6" fill="#ddebe2"/>
        </svg>
        <div>
          <h1 class="brand-title">TOKEN RADAR <span class="brand-slash">//</span> LAUNCH TERMINAL</h1>
          <div class="brand-sub">Pre-Token Comps Valuation &amp; Farm Desk · ${esc(DATA.model.version)}</div>
        </div>
      </div>
      <nav class="nav-tabs" role="tablist" aria-label="Terminal views">
        <button class="tab-btn" role="tab" data-tab="board" aria-selected="${state.tab === 'board'}">Radar Board <span class="tab-count">${a.ranked_total}</span></button>
        <button class="tab-btn" role="tab" data-tab="detail" aria-selected="${state.tab === 'detail'}">Protocol Dossier</button>
        <button class="tab-btn" role="tab" data-tab="comps" aria-selected="${state.tab === 'comps'}">Live Comps <span class="tab-count">${a.live_token_with_mcap}</span></button>
        <button class="tab-btn" role="tab" data-tab="method" aria-selected="${state.tab === 'method'}">Methodology &amp; Sandbox</button>
      </nav>
      <div class="snap-pill"><span class="led" aria-hidden="true"></span>SEALED ${esc(DATA.as_of)} · OFFLINE</div>
    </header>`;
  }

  function renderKpiStrip(rows) {
    var a = DATA.audit, tvl = 0, imp = 0, ready = 0, wl = 0, mults = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      tvl += r.tvl_usd; imp += r.implied_value_usd;
      if (r.farm_status === 'Ready Now') ready++;
      if (r.is_watchlist) wl++;
      mults.push(r.valuation.effective_multiple);
    }
    mults.sort(function (x, y) { return x - y; });
    var med = mults.length ? mults[Math.floor(mults.length / 2)] : 0;
    var flt = hasActiveFilters();
    return `<section class="kpi-strip" aria-label="Watchlist telemetry">
      <div class="kpi-cell"><div class="kpi-label">Watchlist Coverage</div><div class="kpi-val accent">${a.watchlist_covered}/${a.watchlist_total} <span class="kpi-sub">100% floor &gt;=$50M</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">${flt ? 'Filtered Matches' : 'Ranked Pre-Token'}</div><div class="kpi-val">${rows.length} <span class="kpi-sub">${wl} WL · ${rows.length - wl} early</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">Implied Launch Pool</div><div class="kpi-val accent">${AUDIT.fmtCompact(imp)} <span class="kpi-sub">comps-calibrated</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">Tracked Pre-Token TVL</div><div class="kpi-val">${AUDIT.fmtCompact(tvl)} <span class="kpi-sub">${flt ? 'filtered subset' : 'clean universe'}</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">Ready-Now Targets</div><div class="kpi-val amber">${ready} <span class="kpi-sub">of ${rows.length} shown</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">Median Eff. Multiple</div><div class="kpi-val">${(med * 100).toFixed(1)}% <span class="kpi-sub">live med ${(DATA.model.global_live_median * 100).toFixed(1)}%</span></div></div>
    </section>`;
  }

  function renderFilterBar(matchCount) {
    var cats = getCategories(), active = hasActiveFilters(), chips = [];
    if (state.universe !== 'all') chips.push('UNIVERSE: ' + state.universe.toUpperCase());
    if (state.category !== 'ALL') chips.push('CATEGORY: ' + state.category);
    if (state.status !== 'ALL') chips.push('STATUS: ' + state.status);
    if (state.scoreBand !== 'ALL') chips.push('SCORE: ' + (state.scoreBand === 'lt60' ? '< 60' : '>= ' + state.scoreBand));
    if (state.riskFilter !== 'ALL') chips.push('RISK: ' + state.riskFilter.toUpperCase());
    if (state.query.trim()) chips.push('QUERY: "' + state.query.trim() + '"');

    return `<section class="filter-bar" aria-label="Board filters">
      <div class="search-wrap">
        <input id="search-input" class="search-input" type="search" value="${esc(state.query)}" placeholder="Search protocol, chain, category..." aria-label="Search protocols">
        <span class="kbd-hint">/</span>
      </div>
      <div class="seg-group" role="group" aria-label="Universe scope">
        <button class="seg-btn" data-uni="all" aria-pressed="${state.universe === 'all'}">ALL (${DATA.audit.ranked_total})</button>
        <button class="seg-btn" data-uni="watchlist" aria-pressed="${state.universe === 'watchlist'}">WATCHLIST (${DATA.audit.watchlist_covered})</button>
        <button class="seg-btn" data-uni="early" aria-pressed="${state.universe === 'early'}">EARLY (${DATA.audit.early_total})</button>
      </div>
      <select id="cat-select" class="ctrl-select" aria-label="Filter by category">
        <option value="ALL">Category: All (${cats.length})</option>
        ${cats.map(function (c) { return `<option value="${esc(c.name)}"${state.category === c.name ? ' selected' : ''}>${esc(c.name)} (${c.count})</option>`; }).join('')}
      </select>
      <select id="status-select" class="ctrl-select" aria-label="Filter by farm status">
        <option value="ALL"${state.status === 'ALL' ? ' selected' : ''}>Farm Status: All</option>
        <option value="Ready Now"${state.status === 'Ready Now' ? ' selected' : ''}>Ready Now</option>
        <option value="Early Watch"${state.status === 'Early Watch' ? ' selected' : ''}>Early Watch</option>
        <option value="Cautious"${state.status === 'Cautious' ? ' selected' : ''}>Cautious</option>
      </select>
      <select id="score-select" class="ctrl-select" aria-label="Filter by score range">
        <option value="ALL"${state.scoreBand === 'ALL' ? ' selected' : ''}>Score: All (0-100)</option>
        <option value="75"${state.scoreBand === '75' ? ' selected' : ''}>Score &gt;= 75 (High)</option>
        <option value="65"${state.scoreBand === '65' ? ' selected' : ''}>Score &gt;= 65 (Strong)</option>
        <option value="55"${state.scoreBand === '55' ? ' selected' : ''}>Score &gt;= 55</option>
        <option value="lt60"${state.scoreBand === 'lt60' ? ' selected' : ''}>Score &lt; 60 (Spec)</option>
      </select>
      <select id="risk-select" class="ctrl-select" aria-label="Filter by risk tier">
        <option value="ALL"${state.riskFilter === 'ALL' ? ' selected' : ''}>Risk: Any</option>
        <option value="lowmed"${state.riskFilter === 'lowmed' ? ' selected' : ''}>Risk: Low &amp; Med</option>
        <option value="LOW"${state.riskFilter === 'LOW' ? ' selected' : ''}>Risk: Low Only</option>
        <option value="HIGH"${state.riskFilter === 'HIGH' ? ' selected' : ''}>Risk: High Only</option>
      </select>
      <button id="reset-btn" class="reset-btn${active ? ' has-filters' : ''}">Reset</button>
    </section>
    ${active ? `<div class="active-filter-strip"><span>ACTIVE FILTERS (${matchCount} matching):</span>${chips.map(function (c) { return `<span class="filter-chip">${esc(c)}</span>`; }).join('')}</div>` : ''}`;
  }

  function sortTh(key, label, right) {
    var on = state.sortKey === key;
    var arr = on ? (state.sortDir === 'asc' ? '▲' : '▼') : '↕';
    var aria = on ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
    return `<th class="${right ? 'right' : ''}" aria-sort="${aria}"><button class="sort-btn${on ? ' active' : ''}" data-sort="${key}">${esc(label)} <span aria-hidden="true">${arr}</span></button></th>`;
  }

  function renderSideInspector(row) {
    if (!row) return '<aside class="side-inspector"><div class="empty-state">Select a row to inspect valuation evidence and farm plan.</div></aside>';
    var fa = AUDIT.auditRowFormula(row);
    var ch = row.chains.slice(0, 4).join(', ') + (row.chains.length > 4 ? ' +' + (row.chains.length - 4) : '');
    return `<aside class="side-inspector" aria-label="Selected protocol inspector">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">#${row.rank} ${esc(row.name)}</h2>
          <div class="panel-sub"><span class="tier-tag ${row.is_watchlist ? 'wl' : 'er'}">${row.is_watchlist ? 'WATCHLIST' : 'EARLY'}</span> ${esc(row.category)} · ${esc(AUDIT.fmtAge(row.age_days))}</div>
        </div>
        <button class="btn-sm primary" id="open-dossier-btn">Full Dossier →</button>
      </div>
      <div class="val-band-box">
        <div class="val-band-grid">
          <div><div class="band-lbl">Bear / Low</div><div class="band-num">${AUDIT.fmtCompact(row.implied_low_usd)}</div></div>
          <div><div class="band-lbl">Implied Launch</div><div class="band-num base">${AUDIT.fmtCompact(row.implied_value_usd)}</div></div>
          <div><div class="band-lbl">Bull / High</div><div class="band-num">${AUDIT.fmtCompact(row.implied_high_usd)}</div></div>
        </div>
        <div class="formula-trace">${esc(fa.formula_line)}</div>
      </div>
      <div class="sec-block">
        <h3 class="sec-title"><span>5-Factor Radar Score</span><span class="num">${row.radar_score} / 100</span></h3>
        ${factorBarsHtml(row.score_factors)}
      </div>
      <div class="sec-block">
        <h3 class="sec-title"><span>Snapshot Evidence &amp; Risk</span><span class="risk-pill risk-${row.risk_tier}">${row.risk_tier} RISK</span></h3>
        <div class="panel-sub" style="margin:0 0 5px">Chains (${row.chains.length}): ${esc(ch)} · TVL ${AUDIT.fmtCompact(row.tvl_usd)} (${AUDIT.fmtPct(row.change_7d, true)} 7d)</div>
        <ul class="risk-list">${row.risk_flags.slice(0, 2).map(function (rf) { return `<li class="risk-item">${esc(rf)}</li>`; }).join('')}</ul>
      </div>
      <div class="sec-block">
        <h3 class="sec-title"><span>Farm Plan Preview (2 of ${row.farm_plan.length})</span><span class="status-pill ${statusCls(row.farm_status)}">${esc(row.farm_status)}</span></h3>
        <div class="step-list">${row.farm_plan.slice(0, 2).map(function (st) { return stepCardHtml(st, false); }).join('')}</div>
      </div>
    </aside>`;
  }

  function renderBoardView() {
    var filtered = getFilteredRows();
    var totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.pageSize;
    var slice = filtered.slice(start, start + state.pageSize);
    var selected = null;
    for (var i = 0; i < filtered.length; i++) if (filtered[i].slug === state.selectedSlug) { selected = filtered[i]; break; }
    if (!selected && filtered.length) { selected = filtered[0]; state.selectedSlug = selected.slug; }

    var body = slice.length === 0
      ? `<tr><td colspan="8" class="empty-state">No protocols match active filters. Click Reset to view all ${DATA.audit.ranked_total} rows.</td></tr>`
      : slice.map(function (r) {
          var isSel = selected && r.slug === selected.slug;
          var ch = r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '');
          var chgCls = r.change_7d == null ? 'neu' : r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : 'neu';
          var sigCls = r.sibling_live_token || (r.change_7d != null && r.change_7d <= -12) ? ' warn'
            : (r.change_7d != null && r.change_7d >= 10) || r.valuation.effective_multiple >= 0.85 ? ' hot' : '';
          return `<tr data-slug="${esc(r.slug)}" class="${isSel ? 'selected' : ''}" aria-selected="${isSel}" tabindex="0">
            <td class="rank-cell"><span class="rank-num">#${r.rank}</span><span class="tier-tag ${r.is_watchlist ? 'wl' : 'er'}">${r.is_watchlist ? 'WL' : 'ER'}</span></td>
            <td><div class="proto-name">${esc(r.name)}${r.sibling_live_token ? ' <span class="risk-pill risk-MED">SIB</span>' : ''}</div><div class="proto-meta">${esc(ch)} · ${esc(AUDIT.fmtAge(r.age_days))}</div></td>
            <td><span class="cat-badge">${esc(r.category)}</span></td>
            <td class="right"><div class="score-wrap"><span class="score-num ${scoreCls(r.radar_score)}">${r.radar_score}</span>${miniBarsHtml(r.score_factors)}</div></td>
            <td class="right"><div class="val-main">${AUDIT.fmtCompact(r.implied_value_usd)}</div><div class="val-sub">${(r.valuation.effective_multiple * 100).toFixed(0)}% TVL</div></td>
            <td class="right"><div class="num">${AUDIT.fmtCompact(r.tvl_usd)}</div><div class="val-sub ${chgCls}">${AUDIT.fmtPct(r.change_7d, true)} 7d</div></td>
            <td><div class="signal-text${sigCls}">${esc(r.primary_signal)}</div><span class="status-pill ${statusCls(r.farm_status)}">${esc(r.farm_status)}</span></td>
            <td class="action-cell"><div class="action-line" title="${esc(r.next_action)}">${esc(r.next_action)}</div><span class="risk-pill risk-${r.risk_tier}">${r.risk_tier}</span></td>
          </tr>`;
        }).join('');

    return renderKpiStrip(filtered) + renderFilterBar(filtered.length) +
      `<main id="main-view" class="main-workspace" tabindex="-1">
        <section class="board-pane" aria-label="Ranked pre-token protocol board">
          <div class="table-scroll">
            <table class="radar-table">
              <thead><tr>
                ${sortTh('rank', 'Rank', false)}${sortTh('name', 'Protocol / Chains', false)}${sortTh('category', 'Category', false)}
                ${sortTh('score', 'Score', true)}${sortTh('implied', 'Implied Value', true)}${sortTh('tvl', 'TVL / 7d', true)}
                <th>Key Signal / Status</th><th>Next Farm Action</th>
              </tr></thead>
              <tbody>${body}</tbody>
            </table>
          </div>
          <div class="table-footer">
            <span>Showing ${filtered.length ? start + 1 : 0}-${Math.min(filtered.length, start + slice.length)} of ${filtered.length} protocols · Keys: ↑/↓ select · Enter dossier · / search</span>
            <div class="pager-btns">
              <button class="btn-sm" id="prev-page"${state.page <= 1 ? ' disabled' : ''}>← Prev</button>
              <span class="mono" style="padding:2px 6px">${state.page} / ${totalPages}</span>
              <button class="btn-sm" id="next-page"${state.page >= totalPages ? ' disabled' : ''}>Next →</button>
            </div>
          </div>
        </section>
        ${renderSideInspector(selected)}
      </main>`;
  }

  function renderFullDetailView() {
    var row = findRow(state.selectedSlug);
    if (!row) return '<main id="main-view" class="full-detail-view"><div class="empty-state">No protocol selected.</div></main>';
    var idx = DATA.rows.indexOf(row);
    var prev = idx > 0 ? DATA.rows[idx - 1] : null;
    var next = idx < DATA.rows.length - 1 ? DATA.rows[idx + 1] : null;
    var fa = AUDIT.auditRowFormula(row);
    var sa = AUDIT.auditScoreFormula(row, DATA.model.score_weights);

    return `<main id="main-view" class="full-detail-view" tabindex="-1">
      <div class="detail-topbar">
        <div>
          <div class="brand-sub" style="margin-bottom:3px">
            <span class="tier-tag ${row.is_watchlist ? 'wl' : 'er'}">${tierLabel(row)}</span>
            <span class="cat-badge">${esc(row.category)}</span>
            <span class="cat-badge">${esc(row.sector_family)}</span>
            <span class="status-pill ${statusCls(row.farm_status)}">${esc(row.farm_status)}</span>
            <span class="risk-pill risk-${row.risk_tier}">${row.risk_tier} RISK</span>
          </div>
          <h2 class="panel-title" style="font-size:19px">#${row.rank} ${esc(row.name)} <span class="mono" style="font-size:12px;color:var(--ink-mute)">(${esc(row.slug)})</span></h2>
        </div>
        <div class="pager-btns">
          <button class="btn-sm" id="back-board-btn">← Back to Board</button>
          <button class="btn-sm" id="prev-proto-btn"${prev ? '' : ' disabled'}>← #${prev ? prev.rank + ' ' + esc(prev.name.slice(0, 14)) : 'Start'}</button>
          <button class="btn-sm" id="next-proto-btn"${next ? '' : ' disabled'}>#${next ? next.rank + ' ' + esc(next.name.slice(0, 14)) : 'End'} →</button>
        </div>
      </div>
      <div class="metric-grid-4">
        <div class="metric-box"><div class="kpi-label">Implied Launch Value</div><div class="kpi-val accent">${AUDIT.fmtCompact(row.implied_value_usd)} <span class="kpi-sub">${AUDIT.fmtCompact(row.implied_low_usd)}–${AUDIT.fmtCompact(row.implied_high_usd)}</span></div></div>
        <div class="metric-box"><div class="kpi-label">Snapshot TVL &amp; 7d Delta</div><div class="kpi-val">${AUDIT.fmtCompact(row.tvl_usd)} <span class="kpi-sub ${row.change_7d != null && row.change_7d < 0 ? 'neg' : 'pos'}">${AUDIT.fmtPct(row.change_7d, true)} 7d</span></div></div>
        <div class="metric-box"><div class="kpi-label">Radar Readiness Score</div><div class="kpi-val ${row.radar_score >= 74 ? 'accent' : ''}">${row.radar_score} / 100 <span class="kpi-sub">${sa.matches ? 'VERIFIED' : 'CHECK'}</span></div></div>
        <div class="metric-box"><div class="kpi-label">Effective Multiple &amp; Age</div><div class="kpi-val">${(row.valuation.effective_multiple * 100).toFixed(1)}% <span class="kpi-sub">${esc(AUDIT.fmtAge(row.age_days))}</span></div></div>
      </div>
      <div class="detail-grid">
        <div class="detail-card">
          <div>
            <h3 class="sec-title"><span>Why Watch — Quantitative Snapshot Evidence</span><span class="mono">RECORDS NO TOKEN</span></h3>
            <ul class="bullet-list">${row.why_watch.map(function (b) { return `<li>${esc(b)}</li>`; }).join('')}</ul>
          </div>
          <div class="sec-block">
            <h3 class="sec-title"><span>Audited Valuation Decomposition</span><span class="mono">${fa.matches ? 'FORMULA PASS' : 'CHECK'}</span></h3>
            <div class="val-band-box">
              <div class="formula-trace" style="border-top:none;padding-top:0">${esc(fa.formula_line)}</div>
              <div class="panel-sub" style="margin-top:5px">Live Peers: ${row.valuation.category_comp_count} · Family Mult: ${(row.valuation.family_multiple * 100).toFixed(1)}% · Shrunk Cat: ${(row.valuation.category_multiple * 100).toFixed(1)}% · Capture: ${(row.valuation.capture_factor * 100).toFixed(0)}%</div>
            </div>
          </div>
          <div class="sec-block">
            <h3 class="sec-title"><span>5-Factor Score Breakdown</span><span class="mono">25 / 20 / 20 / 15 / 20</span></h3>
            ${factorBarsHtml(row.score_factors)}
            <div class="panel-sub" style="margin-top:4px">*Activity proxies 7d TVL velocity + chain breadth; fees/volume are absent from sealed snapshot.</div>
          </div>
          <div class="sec-block">
            <h3 class="sec-title"><span>Chain Footprint (${row.chains.length})</span><span class="mono">LISTED ${esc(row.listed_at || 'UNREPORTED')}</span></h3>
            <div class="chain-tags">${row.chains.map(function (c) { return `<span class="chain-tag">${esc(c)}</span>`; }).join('')}</div>
          </div>
          <div class="sec-block">
            <h3 class="sec-title"><span>Risk Profile &amp; Caution Flags</span><span class="risk-pill risk-${row.risk_tier}">${row.risk_tier} RISK</span></h3>
            <ul class="risk-list">${row.risk_flags.map(function (rf) { return `<li class="risk-item">${esc(rf)}</li>`; }).join('')}</ul>
          </div>
        </div>
        <div class="detail-card">
          <h3 class="sec-title"><span>Sequential Farm Playbook — Cost, Time &amp; Risk</span><span class="mono">${row.farm_plan.length} STEPS</span></h3>
          <div class="step-list">${row.farm_plan.map(function (st) { return stepCardHtml(st, true); }).join('')}</div>
          <div class="disclaimer-note"><strong>AUDIT NOTICE:</strong> DefiLlama snapshot (${esc(DATA.as_of)}) records no token (gecko_id, symbol, mcap_usd null), which is not proof a token does not exist or will launch. Implied value is a comps model estimate, not financial advice; no airdrop or return is guaranteed.</div>
        </div>
      </div>
    </main>`;
  }

  function renderCompsView() {
    var q = state.compQuery.trim().toLowerCase();
    var live = DATA.live_comps.filter(function (c) {
      return !q || (c.name + ' ' + c.slug + ' ' + (c.symbol || '') + ' ' + c.category + ' ' + c.family).toLowerCase().indexOf(q) !== -1;
    });
    return `<main id="main-view" class="subpage" tabindex="-1">
      <div class="detail-topbar">
        <div>
          <h2 class="panel-title">Live-Token Comps Universe (Strictly Separated From Pre-Token Board)</h2>
          <div class="panel-sub">${DATA.audit.live_token_total} live-token protocols kept off the pre-token board · ${DATA.audit.live_token_with_mcap} with mcap_usd calibrate empirical multiples (global median ${(DATA.model.global_live_median * 100).toFixed(1)}%)</div>
        </div>
        <input id="comp-search" class="search-input" style="max-width:250px" type="search" value="${esc(state.compQuery)}" placeholder="Filter live comps...">
      </div>
      <div class="two-col">
        <div class="detail-card">
          <h3 class="sec-title"><span>Empirical Category Multiples (Hierarchical Shrinkage)</span><span class="mono">k_fam=${DATA.model.family_shrinkage_k} · k_cat=${DATA.model.category_shrinkage_k}</span></h3>
          <div class="table-scroll" style="max-height:560px">
            <table class="radar-table">
              <thead><tr><th>Category</th><th>Family</th><th class="right">Live n</th><th class="right">Raw Med</th><th class="right">Shrunk</th><th class="right">Cap</th><th class="right">Eff. Mult</th><th class="right">Pre</th></tr></thead>
              <tbody>${DATA.category_comps.map(function (cc) {
                return `<tr><td class="mono">${esc(cc.category)}</td><td class="val-sub">${esc(cc.family)}</td><td class="right num">${cc.live_count}</td><td class="right num">${cc.raw_median != null ? (cc.raw_median * 100).toFixed(1) + '%' : '—'}</td><td class="right num">${(cc.shrunk_multiple * 100).toFixed(1)}%</td><td class="right num">${(cc.capture_factor * 100).toFixed(0)}%</td><td class="right num pos">${(cc.effective_multiple * 100).toFixed(1)}%</td><td class="right num">${cc.pre_token_count}</td></tr>`;
              }).join('')}</tbody>
            </table>
          </div>
        </div>
        <div class="detail-card">
          <h3 class="sec-title"><span>Live-Token Market Benchmarks</span><span class="mono">${live.length} SHOWN</span></h3>
          <div class="table-scroll" style="max-height:560px">
            <table class="radar-table">
              <thead><tr><th>Protocol</th><th>Category</th><th class="right">Market Cap</th><th class="right">TVL</th><th class="right">MCap/TVL</th></tr></thead>
              <tbody>${live.slice(0, 60).map(function (c) {
                return `<tr><td><div class="proto-name">${esc(c.name)}${c.symbol ? ' <span class="cat-badge">' + esc(c.symbol) + '</span>' : ''}</div></td><td><span class="cat-badge">${esc(c.category)}</span></td><td class="right num">${AUDIT.fmtCompact(c.mcap_usd)}</td><td class="right num">${AUDIT.fmtCompact(c.tvl_usd)}</td><td class="right num pos">${(c.mcap_tvl_ratio * 100).toFixed(1)}%</td></tr>`;
              }).join('')}</tbody>
            </table>
          </div>
        </div>
      </div>
    </main>`;
  }

  function renderMethodologyView() {
    var m = DATA.model, a = DATA.audit, sb = state.sandbox;
    var preview = DATA.rows.slice(0, 15).map(function (r) {
      var res = AUDIT.evaluateSensitivity(r, m, sb);
      return { row: r, implied: res.implied_value_usd, delta: res.delta_pct };
    }).sort(function (x, y) { return y.implied - x.implied || x.row.rank - y.row.rank; });

    return `<main id="main-view" class="subpage" tabindex="-1">
      <div class="two-col">
        <div class="detail-card">
          <h3 class="sec-title"><span>Auditable Valuation Formula &amp; Score Weights</span><span class="mono">${esc(m.version)}</span></h3>
          <div class="val-band-box"><div class="formula-trace" style="border-top:none;padding-top:0;color:var(--radar)">Implied Launch Value = EffectiveTVL × ShrunkCatMultiple × CaptureFactor × GrowthMult × MaturityMult × ChainMult × SiblingMult</div></div>
          <ul class="bullet-list">
            <li><strong>Effective TVL:</strong> Linear up to ${AUDIT.fmtCompact(m.tvl_concavity_threshold_usd)}; mild concavity (exp ${m.tvl_concavity_exponent}) above it so mega-curators do not linearly dominate native protocols.</li>
            <li><strong>Hierarchical Bayes Comps:</strong> Winsorizes live MCap/TVL to [${(m.winsor_min * 100).toFixed(0)}%, ${(m.winsor_max * 100).toFixed(0)}%], shrinks families toward global median (${(m.global_live_median * 100).toFixed(1)}%, k=${m.family_shrinkage_k}), then shrinks categories (&gt;=2 peers, k=${m.category_shrinkage_k}).</li>
            <li><strong>5-Factor Score Weights:</strong> Scale 25% · Activity Proxy (7d velocity + chains) 20% · Sector Comps 20% · Maturity 15% · Readiness 20%.</li>
            <li><strong>Sibling Detection:</strong> Slug-prefix rule excludes non-watchlist products of live-token ecosystems and applies a ${Math.round((1 - m.sibling_haircut) * 100)}% caution haircut on watchlist siblings.</li>
          </ul>
          <div class="sec-block">
            <h3 class="sec-title"><span>Snapshot Accounting Ledger (${a.total_protocols} Total)</span><span class="mono">100% ACCOUNTED</span></h3>
            <div class="metric-grid-4">
              <div class="metric-box"><div class="kpi-label">Ranked Pre-Token</div><div class="kpi-val accent">${a.ranked_total}</div></div>
              <div class="metric-box"><div class="kpi-label">Watchlist Floor</div><div class="kpi-val amber">${a.watchlist_covered}/${a.watchlist_total}</div></div>
              <div class="metric-box"><div class="kpi-label">Live-Token</div><div class="kpi-val">${a.live_token_total}</div></div>
              <div class="metric-box"><div class="kpi-label">Excluded</div><div class="kpi-val">${a.excluded_total}</div></div>
            </div>
            <div class="chain-tags" style="margin-top:8px">${Object.keys(a.excluded_by_reason).map(function (k) { return `<span class="chain-tag">${esc(k)}: ${a.excluded_by_reason[k]}</span>`; }).join('')}</div>
          </div>
          <div class="sec-block">
            <h3 class="sec-title"><span>Data Limitations</span><span class="mono">SEALED INPUT</span></h3>
            <ul class="risk-list">${m.data_limitations.map(function (d) { return `<li class="risk-item">${esc(d)}</li>`; }).join('')}</ul>
          </div>
        </div>
        <div class="detail-card">
          <h3 class="sec-title"><span>Interactive Valuation Sensitivity Sandbox</span><button class="btn-sm" id="reset-sandbox">Reset Defaults</button></h3>
          <div class="sandbox-controls">
            <label class="slider-field"><span>Comps Scale: <strong class="num">${sb.compsScale.toFixed(2)}x</strong></span><input type="range" id="sb-comps" min="0.5" max="1.5" step="0.05" value="${sb.compsScale}"></label>
            <label class="slider-field"><span>7d Growth Wt: <strong class="num">${sb.growthWeight.toFixed(2)}x</strong></span><input type="range" id="sb-growth" min="0" max="2" step="0.1" value="${sb.growthWeight}"></label>
            <label class="slider-field"><span>Maturity Wt: <strong class="num">${sb.maturityWeight.toFixed(2)}x</strong></span><input type="range" id="sb-mat" min="0" max="2" step="0.1" value="${sb.maturityWeight}"></label>
            <label class="slider-field"><span>Curator Cap: <strong class="num">${(sb.curatorCapture * 100).toFixed(0)}%</strong></span><input type="range" id="sb-cur" min="0.2" max="0.85" step="0.05" value="${sb.curatorCapture}"></label>
          </div>
          <div class="table-scroll">
            <table class="radar-table">
              <thead><tr><th>New #</th><th>Base</th><th>Protocol</th><th>Category</th><th class="right">Base Implied</th><th class="right">Sandbox</th><th class="right">Delta</th></tr></thead>
              <tbody>${preview.map(function (p, i) {
                var cls = p.delta > 0.5 ? 'pos' : p.delta < -0.5 ? 'neg' : 'neu';
                return `<tr><td class="num">#${i + 1}</td><td class="num val-sub">#${p.row.rank}</td><td class="proto-name">${esc(p.row.name)}</td><td><span class="cat-badge">${esc(p.row.category)}</span></td><td class="right num">${AUDIT.fmtCompact(p.row.implied_value_usd)}</td><td class="right num pos">${AUDIT.fmtCompact(p.implied)}</td><td class="right num ${cls}">${AUDIT.fmtPct(p.delta, true)}</td></tr>`;
              }).join('')}</tbody>
            </table>
          </div>
        </div>
      </div>
    </main>`;
  }

  function renderMethodologyStrip() {
    var a = DATA.audit;
    return `<footer class="method-strip" aria-label="Methodology audit strip">
      <div><strong>MODEL:</strong> <span class="accent">Implied = EffTVL × Shrink(CatComps) × Capture × 7d × Age × Chains × Sibling</span> · <strong>WEIGHTS:</strong> Scale 25% · Activity* 20% · Sector 20% · Maturity 15% · Readiness 20%</div>
      <div><strong>UNIVERSE:</strong> ${a.total_protocols} = ${a.ranked_total} pre-token (${a.watchlist_covered}/${a.watchlist_total} WL) + ${a.live_token_total} live + ${a.excluded_total} excluded · *Fees/vol absent from sealed snapshot; no airdrop promised.</div>
    </footer>`;
  }

  function render() {
    var body = state.tab === 'board' ? renderBoardView()
      : state.tab === 'detail' ? renderFullDetailView()
      : state.tab === 'comps' ? renderCompsView()
      : renderMethodologyView();
    ROOT.innerHTML = renderHeader() + body + renderMethodologyStrip();
    bindEvents();
  }

  function bindEvents() {
    ROOT.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.tab = btn.getAttribute('data-tab'); render(); });
    });
    var searchEl = document.getElementById('search-input');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        state.query = searchEl.value; state.page = 1; render();
        var ref = document.getElementById('search-input');
        if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
      });
    }
    ROOT.querySelectorAll('[data-uni]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.universe = btn.getAttribute('data-uni'); state.page = 1; render(); });
    });
    [['cat-select', 'category'], ['status-select', 'status'], ['score-select', 'scoreBand'], ['risk-select', 'riskFilter']].forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) el.addEventListener('change', function () { state[pair[1]] = el.value; state.page = 1; render(); });
    });
    var resetBtn = document.getElementById('reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      state.query = ''; state.universe = 'all'; state.category = 'ALL'; state.status = 'ALL';
      state.scoreBand = 'ALL'; state.riskFilter = 'ALL'; state.sortKey = 'rank'; state.sortDir = 'asc'; state.page = 1;
      render();
    });
    ROOT.querySelectorAll('[data-sort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-sort');
        if (state.sortKey === k) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = k; state.sortDir = (k === 'rank' || k === 'name' || k === 'category') ? 'asc' : 'desc'; }
        state.page = 1; render();
      });
    });
    ROOT.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { state.selectedSlug = tr.getAttribute('data-slug'); render(); });
      tr.addEventListener('dblclick', function () { state.selectedSlug = tr.getAttribute('data-slug'); state.tab = 'detail'; render(); });
    });
    var clickId = function (id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    clickId('prev-page', function () { state.page = Math.max(1, state.page - 1); render(); });
    clickId('next-page', function () { state.page += 1; render(); });
    clickId('open-dossier-btn', function () { state.tab = 'detail'; render(); });
    clickId('back-board-btn', function () { state.tab = 'board'; render(); });
    clickId('prev-proto-btn', function () {
      var idx = DATA.rows.indexOf(findRow(state.selectedSlug));
      if (idx > 0) { state.selectedSlug = DATA.rows[idx - 1].slug; render(); }
    });
    clickId('next-proto-btn', function () {
      var idx = DATA.rows.indexOf(findRow(state.selectedSlug));
      if (idx >= 0 && idx < DATA.rows.length - 1) { state.selectedSlug = DATA.rows[idx + 1].slug; render(); }
    });
    var compSearch = document.getElementById('comp-search');
    if (compSearch) compSearch.addEventListener('input', function () {
      state.compQuery = compSearch.value; render();
      var ref = document.getElementById('comp-search');
      if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
    });
    [['sb-comps', 'compsScale'], ['sb-growth', 'growthWeight'], ['sb-mat', 'maturityWeight'], ['sb-cur', 'curatorCapture']].forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) el.addEventListener('input', function () { state.sandbox[pair[1]] = parseFloat(el.value); render(); });
    });
    clickId('reset-sandbox', function () {
      state.sandbox = { compsScale: 1.0, growthWeight: 1.0, maturityWeight: 1.0, curatorCapture: 0.45 };
      render();
    });
  }

  document.addEventListener('keydown', function (ev) {
    var tag = document.activeElement ? document.activeElement.tagName : '';
    var typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (ev.key === '/' && !typing && state.tab === 'board') {
      ev.preventDefault();
      var s = document.getElementById('search-input');
      if (s) s.focus();
      return;
    }
    if (ev.key === 'Escape' && state.tab === 'detail') { state.tab = 'board'; render(); return; }
    if (!typing && state.tab === 'board' && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Enter')) {
      var rows = getFilteredRows();
      if (!rows.length) return;
      var cur = 0;
      for (var i = 0; i < rows.length; i++) if (rows[i].slug === state.selectedSlug) { cur = i; break; }
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        var nxt = Math.min(rows.length - 1, cur + 1);
        state.selectedSlug = rows[nxt].slug; state.page = Math.floor(nxt / state.pageSize) + 1; render();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        var prv = Math.max(0, cur - 1);
        state.selectedSlug = rows[prv].slug; state.page = Math.floor(prv / state.pageSize) + 1; render();
      } else if (ev.key === 'Enter') {
        ev.preventDefault(); state.tab = 'detail'; render();
      }
    }
  });

  window.__RADAR_UI__ = {
    openDetail: function (slug) { if (slug) state.selectedSlug = slug; state.tab = 'detail'; render(); },
    applyFilter: function (o) {
      if (!o) return;
      ['query', 'universe', 'category', 'status', 'scoreBand', 'riskFilter'].forEach(function (k) {
        if (o[k] !== undefined) state[k] = o[k];
      });
      state.tab = 'board'; state.page = 1; render();
    },
    setTab: function (t) { state.tab = t; render(); },
    getState: function () { return { tab: state.tab, selectedSlug: state.selectedSlug, filteredCount: getFilteredRows().length }; },
  };

  render();
})();
