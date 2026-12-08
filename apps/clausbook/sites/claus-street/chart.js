/* Claus Street: a thin wrapper around the vendored KLineChart (window.klinecharts). Themes it from the app's
 * palette via tok(), feeds it the engine's 2-second candles, and owns the Pro tools: chart type, EMA / BOLL /
 * VWAP on the price pane, VOL / RSI / MACD in their own panes, trendline and Fibonacci drawings, the dashed
 * Entry line, zoom presets, and event badges. Exposes window.ClausStreetChart.create(el, options). */
window.ClausStreetChart = (() => {
  const MAIN = 'candle_pane';
  const ON_MAIN = { EMA: true, BOLL: true, VWAP: true };
  const ZOOM_BARS = { '1m': 30, '3m': 90, all: 0 };
  let vwapRegistered = false;

  function registerVwap(kc) {
    if (vwapRegistered) return;
    vwapRegistered = true;
    kc.registerIndicator({
      name: 'VWAP',
      shortName: 'VWAP',
      series: 'price',
      precision: 2,
      figures: [{ key: 'vwap', title: 'VWAP: ', type: 'line' }],
      calc: list => {
        let pv = 0;
        let v = 0;
        return list.map(k => {
          const vol = k.volume || 0;
          pv += ((k.high + k.low + k.close) / 3) * vol;
          v += vol;
          return { vwap: v > 0 ? pv / v : k.close };
        });
      }
    });
  }

  function create(el, options) {
    const kc = window.klinecharts;
    const tok = options.tok;
    registerVwap(kc);

    const c = {
      up: tok('--cs-up'), down: tok('--cs-down'), ink: tok('--cs-ink'), muted: tok('--cs-muted'),
      line: tok('--cs-grid'), axis: tok('--cs-line'), brass: tok('--cs-brass'), panel: tok('--cs-panel'),
      cross: tok('--cs-cross'), areaTop: tok('--cs-area-top'), areaBottom: tok('--cs-area-bottom'),
      i1: tok('--cs-ind-1'), i2: tok('--cs-ind-2'), i3: tok('--cs-ind-3'), warn: tok('--cs-warn')
    };
    const font = tok('--cs-font-num') || 'monospace';

    const styles = {
      grid: {
        horizontal: { color: c.line, style: 'dashed', dashedValue: [2, 4] },
        vertical: { color: c.line, style: 'dashed', dashedValue: [2, 4] }
      },
      candle: {
        type: 'candle_solid',
        bar: {
          upColor: c.up, downColor: c.down, noChangeColor: c.muted,
          upBorderColor: c.up, downBorderColor: c.down, noChangeBorderColor: c.muted,
          upWickColor: c.up, downWickColor: c.down, noChangeWickColor: c.muted
        },
        area: {
          lineSize: 2, lineColor: c.brass, smooth: true,
          backgroundColor: [{ offset: 0, color: c.areaBottom }, { offset: 1, color: c.areaTop }],
          point: { show: true, color: c.brass, radius: 3, rippleColor: c.areaTop, rippleRadius: 8, animation: true }
        },
        priceMark: {
          high: { color: c.muted, textFamily: font },
          low: { color: c.muted, textFamily: font },
          last: {
            upColor: c.up, downColor: c.down, noChangeColor: c.muted,
            line: { style: 'dashed', dashedValue: [4, 4], size: 1 },
            text: { family: font, size: 12, weight: '600', color: c.panel, paddingLeft: 5, paddingRight: 5, paddingTop: 3, paddingBottom: 3 }
          }
        },
        tooltip: {
          showRule: 'follow_cross',
          title: { show: false },
          legend: { color: c.muted, size: 11, family: font }
        }
      },
      indicator: {
        ohlc: { upColor: c.up, downColor: c.down, noChangeColor: c.muted },
        bars: [{ upColor: c.up, downColor: c.down, noChangeColor: c.muted }],
        lines: [
          { color: c.i1, size: 1.5 }, { color: c.i2, size: 1.5 }, { color: c.i3, size: 1.5 },
          { color: c.brass, size: 1 }, { color: c.muted, size: 1 }
        ],
        lastValueMark: { show: false },
        tooltip: { title: { color: c.muted, size: 11, family: font }, legend: { color: c.muted, size: 11, family: font } }
      },
      xAxis: {
        axisLine: { color: c.axis },
        tickLine: { color: c.axis },
        tickText: { color: c.muted, family: font, size: 11 }
      },
      yAxis: {
        axisLine: { color: c.axis },
        tickLine: { color: c.axis },
        tickText: { color: c.muted, family: font, size: 11 }
      },
      separator: { size: 1, color: c.axis, activeBackgroundColor: c.line },
      crosshair: {
        horizontal: {
          line: { color: c.cross, style: 'dashed', dashedValue: [4, 3] },
          text: { color: c.panel, backgroundColor: c.brass, borderColor: c.brass, family: font, size: 11 }
        },
        vertical: {
          line: { color: c.cross, style: 'dashed', dashedValue: [4, 3] },
          text: { color: c.panel, backgroundColor: c.brass, borderColor: c.brass, family: font, size: 11 }
        }
      },
      overlay: {
        line: { color: c.brass, size: 1.5 },
        point: { color: c.brass, borderColor: c.panel, activeColor: c.brass, activeBorderColor: c.ink, radius: 4, activeRadius: 5 },
        polygon: { color: c.areaTop },
        text: { color: c.ink, family: font, size: 11 }
      }
    };

    const chart = kc.init(el, {
      styles,
      formatter: {
        formatDate: ({ timestamp, type }) => {
          const d = new Date(timestamp);
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          const ss = String(d.getSeconds()).padStart(2, '0');
          return type === 'xAxis' ? `${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
        }
      }
    });

    let ticker = null;
    let source = () => [];
    let push = null;
    let lastTs = 0;
    const active = {};
    let entryId = null;
    let zoomKey = '3m';

    chart.setDataLoader({
      getBars: ({ type, callback }) => {
        if (type === 'init') {
          const list = source(ticker).map(k => Object.assign({}, k));
          lastTs = list.length ? list[list.length - 1].timestamp : 0;
          callback(list, false);
        } else {
          callback([], false);
        }
      },
      subscribeBar: ({ callback }) => { push = callback; },
      unsubscribeBar: () => { push = null; }
    });
    chart.setPeriod({ type: 'second', span: 2 });

    function setTicker(id, getCandles, precision) {
      source = getCandles;
      if (ticker === id) return;
      ticker = id;
      chart.removeOverlay({ groupId: 'entry' });
      chart.removeOverlay({ groupId: 'drawings' });
      entryId = null;
      chart.setSymbol({ ticker: id, pricePrecision: precision == null ? 2 : precision, volumePrecision: 0 });
      applyZoom();
    }

    function update(candle) {
      if (!push || !candle) return;
      lastTs = candle.timestamp;
      push(Object.assign({}, candle));
    }

    function setType(type) {
      const map = { candle: 'candle_solid', area: 'area', ohlc: 'ohlc' };
      chart.setStyles({ candle: { type: map[type] || 'candle_solid' } });
    }

    function toggleIndicator(name) {
      if (active[name]) {
        chart.removeIndicator({ name });
        delete active[name];
        return false;
      }
      if (ON_MAIN[name]) {
        chart.createIndicator({ name, paneId: MAIN, precision: 2 }, true);
      } else {
        chart.createIndicator({ name, precision: name === 'VOL' ? 0 : 2 }, false, { height: 92, minHeight: 60 });
      }
      active[name] = true;
      return true;
    }

    function draw(name) {
      chart.createOverlay({ name, groupId: 'drawings' });
    }

    function clearDrawings() {
      chart.removeOverlay({ groupId: 'drawings' });
    }

    function setEntry(price) {
      if (price == null || !Number.isFinite(price)) {
        if (entryId) chart.removeOverlay({ id: entryId });
        entryId = null;
        return;
      }
      if (entryId) {
        chart.overrideOverlay({ id: entryId, points: [{ value: price }] });
        return;
      }
      entryId = chart.createOverlay({
        name: 'priceLine',
        groupId: 'entry',
        lock: true,
        points: [{ value: price }],
        styles: {
          line: { color: c.brass, style: 'dashed', dashedValue: [6, 4], size: 1.5 },
          text: { color: c.panel, backgroundColor: c.brass, borderColor: c.brass, family: font, size: 11, weight: '700' }
        }
      });
    }

    function badge(timestamp, value, text, kind) {
      chart.createOverlay({
        name: 'simpleAnnotation',
        groupId: 'badges',
        lock: true,
        extendData: text,
        points: [{ timestamp, value }],
        styles: {
          line: { color: kind === 'down' ? c.down : kind === 'warn' ? c.warn : c.up, style: 'dashed', dashedValue: [2, 2] },
          text: { color: c.panel, backgroundColor: kind === 'down' ? c.down : kind === 'warn' ? c.warn : c.up, family: font, size: 10, weight: '700', paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2, borderRadius: 2 }
        }
      });
    }

    function clearBadges() { chart.removeOverlay({ groupId: 'badges' }); }

    function applyZoom() {
      const bars = ZOOM_BARS[zoomKey];
      const width = el.clientWidth - 70;
      const count = bars || Math.max(30, source(ticker).length);
      if (width > 0) chart.setBarSpace(Math.max(1.5, Math.min(28, width / count)));
      chart.scrollToRealTime(0);
    }

    function zoom(key) {
      zoomKey = key;
      applyZoom();
    }

    function resize() {
      chart.resize();
      applyZoom();
    }

    function dispose() {
      kc.dispose(el);
    }

    chart.setOffsetRightDistance(36);

    return { setTicker, update, setType, toggleIndicator, draw, clearDrawings, setEntry, badge, clearBadges, zoom, resize, dispose, raw: chart };
  }

  return { create };
})();
