// === テキストから予定情報を自動抽出するエンジン ===

const Extractor = (() => {

  // 今年をデフォルトに
  const THIS_YEAR = new Date().getFullYear();

  // === 日付パターン ===
  const DATE_PATTERNS = [
    // 2024年4月5日, 2024/4/5, 2024-04-05
    { re: /(\d{4})[年\/\-](\d{1,2})[月\/\-](\d{1,2})日?/g, parse: (m) => ({ y: +m[1], m: +m[2], d: +m[3] }) },
    // 4月5日, 4/5
    { re: /(\d{1,2})[月\/](\d{1,2})日?/g, parse: (m) => ({ y: THIS_YEAR, m: +m[1], d: +m[2] }) },
    // 令和6年4月5日
    { re: /令和(\d{1,2})年(\d{1,2})月(\d{1,2})日/g, parse: (m) => ({ y: 2018 + +m[1], m: +m[2], d: +m[3] }) },
  ];

  // === 時刻パターン ===
  const TIME_PATTERNS = [
    // 14:00, 14時00分, 14時
    { re: /(\d{1,2})[時:](\d{2})分?/g, parse: (m) => ({ h: +m[1], min: +m[2] }) },
    { re: /(\d{1,2})時(?!\d)/g, parse: (m) => ({ h: +m[1], min: 0 }) },
    // 午後2時, 午前10時
    { re: /午後(\d{1,2})[時:]?(\d{0,2})/g, parse: (m) => ({ h: +m[1] + (+m[1] < 12 ? 12 : 0), min: +m[2] || 0 }) },
    { re: /午前(\d{1,2})[時:]?(\d{0,2})/g, parse: (m) => ({ h: +m[1], min: +m[2] || 0 }) },
  ];

  // === 時間範囲パターン（開始〜終了） ===
  const TIME_RANGE_PATTERNS = [
    // 14:00〜17:00, 14:00-17:00, 14:00～17:00
    /(\d{1,2})[時:](\d{2})分?\s*[〜～\-–—]\s*(\d{1,2})[時:](\d{2})分?/g,
    // 14時〜17時
    /(\d{1,2})時\s*[〜～\-–—]\s*(\d{1,2})時/g,
  ];

  // === 場所パターン ===
  const LOCATION_PATTERNS = [
    /(?:場所|会場|開催場所|ところ|於|at)\s*[：:]\s*(.+)/gi,
    /(?:場所|会場|開催場所|ところ)\s+(.+)/gi,
    /(?:＠|@)\s*(.+)/g,
  ];

  // === 料金パターン ===
  const PRICE_PATTERNS = [
    /(?:料金|参加費|入場料|会費|受講料|費用|価格)\s*[：:]\s*(.+)/gi,
    /(無料|¥[\d,]+|￥[\d,]+|\d{1,3}(?:,\d{3})*円)/g,
  ];

  // === 申込期限パターン ===
  const DEADLINE_PATTERNS = [
    /(?:申込期限|〆切|締切|締め切り|申込締切|応募期限|申し込み期限)\s*[：:]\s*(.+)/gi,
  ];

  // === URL抽出 ===
  const URL_PATTERN = /https?:\/\/[^\s<>\"'）)」\]]+/g;

  // === タイトル推定 ===
  function guessTitle(text) {
    const lines = text.split(/\n/).map(l => l.trim()).filter(l => l.length > 0);

    // 「件名：」「タイトル：」「イベント名：」を探す
    for (const line of lines) {
      const m = line.match(/(?:件名|タイトル|イベント名|演題|テーマ|題目)\s*[：:]\s*(.+)/);
      if (m) return m[1].trim();
    }

    // 最初の短い行（〜50文字）をタイトルとする
    for (const line of lines) {
      // URLだけの行、日付だけの行はスキップ
      if (/^https?:\/\//.test(line)) continue;
      if (/^\d{4}[年\/]/.test(line) && line.length < 15) continue;
      if (line.length <= 50 && line.length >= 2) {
        // 「場所：」「日時：」などラベル行はスキップ
        if (/^(?:場所|日時|時間|料金|会場|参加費|申込|URL|http)/i.test(line)) continue;
        return line;
      }
    }

    // フォールバック：最初の20文字
    const first = lines[0] || '（タイトル未定）';
    return first.length > 20 ? first.slice(0, 20) + '…' : first;
  }

  // === メイン抽出関数 ===
  function extract(text) {
    if (!text || !text.trim()) return [];

    // まず全体からの情報抽出を試みる
    const result = extractSingle(text);

    // 複数イベントが含まれているか判定（区切り線で分割）
    const blocks = text.split(/(?:\n\s*[-=─━]{3,}\s*\n|\n\s*\n\s*\n)/);
    if (blocks.length > 1) {
      const multiResults = [];
      for (const block of blocks) {
        if (block.trim().length < 10) continue;
        const r = extractSingle(block);
        if (r.dates.length > 0) {
          multiResults.push(r);
        }
      }
      if (multiResults.length > 1) {
        return multiResults.map(r => buildEvent(r, text));
      }
    }

    // 単一イベント
    if (result.dates.length > 0 || result.title) {
      return [buildEvent(result, text)];
    }

    return [];
  }

  function extractSingle(text) {
    return {
      title: guessTitle(text),
      dates: extractDates(text),
      times: extractTimes(text),
      timeRanges: extractTimeRanges(text),
      locations: extractLocations(text),
      prices: extractPrices(text),
      deadlines: extractDeadlines(text),
      urls: extractUrls(text),
    };
  }

  function extractDates(text) {
    const results = [];
    for (const pat of DATE_PATTERNS) {
      pat.re.lastIndex = 0;
      let m;
      while ((m = pat.re.exec(text)) !== null) {
        const d = pat.parse(m);
        // 妥当性チェック
        if (d.m >= 1 && d.m <= 12 && d.d >= 1 && d.d <= 31) {
          results.push(d);
        }
      }
    }
    // 重複除去
    const seen = new Set();
    return results.filter(d => {
      const key = `${d.y}-${d.m}-${d.d}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function extractTimes(text) {
    const results = [];
    for (const pat of TIME_PATTERNS) {
      pat.re.lastIndex = 0;
      let m;
      while ((m = pat.re.exec(text)) !== null) {
        const t = pat.parse(m);
        if (t.h >= 0 && t.h <= 23 && t.min >= 0 && t.min <= 59) {
          results.push(t);
        }
      }
    }
    return results;
  }

  function extractTimeRanges(text) {
    const results = [];
    // パターン1: 14:00〜17:00
    const re1 = /(\d{1,2})[時:](\d{2})分?\s*[〜～\-–—]\s*(\d{1,2})[時:](\d{2})分?/g;
    let m;
    while ((m = re1.exec(text)) !== null) {
      results.push({
        startH: +m[1], startM: +m[2],
        endH: +m[3], endM: +m[4]
      });
    }
    // パターン2: 14時〜17時
    const re2 = /(\d{1,2})時\s*[〜～\-–—]\s*(\d{1,2})時/g;
    while ((m = re2.exec(text)) !== null) {
      results.push({
        startH: +m[1], startM: 0,
        endH: +m[2], endM: 0
      });
    }
    return results;
  }

  function extractLocations(text) {
    const results = [];
    for (const re of LOCATION_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const loc = m[1].trim().replace(/[\n\r].*/s, '');
        if (loc.length > 0 && loc.length < 100) {
          results.push(loc);
        }
      }
    }
    return [...new Set(results)];
  }

  function extractPrices(text) {
    const results = [];
    for (const re of PRICE_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const price = (m[1] || m[0]).trim().replace(/[\n\r].*/s, '');
        if (price.length > 0) results.push(price);
      }
    }
    return [...new Set(results)];
  }

  function extractDeadlines(text) {
    const results = [];
    for (const re of DEADLINE_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const dl = m[1].trim();
        // この中から日付を抽出
        const dates = extractDates(dl);
        if (dates.length > 0) {
          results.push(dates[0]);
        }
      }
    }
    return results;
  }

  function extractUrls(text) {
    const m = text.match(URL_PATTERN);
    return m ? [...new Set(m)] : [];
  }

  // === 抽出結果からイベントオブジェクトを構築 ===
  function buildEvent(info, fullText) {
    const ev = {
      title: info.title || '（タイトル未定）',
      location: info.locations[0] || '',
      price: info.prices[0] || '',
      url: info.urls[0] || '',
      memo: '',
      start: '',
      end: '',
      deadline: '',
    };

    // 日付 + 時刻を組み合わせる
    if (info.dates.length > 0) {
      const date = info.dates[0];

      if (info.timeRanges.length > 0) {
        const tr = info.timeRanges[0];
        ev.start = toDatetimeLocal(date.y, date.m, date.d, tr.startH, tr.startM);
        ev.end = toDatetimeLocal(date.y, date.m, date.d, tr.endH, tr.endM);
      } else if (info.times.length >= 2) {
        ev.start = toDatetimeLocal(date.y, date.m, date.d, info.times[0].h, info.times[0].min);
        ev.end = toDatetimeLocal(date.y, date.m, date.d, info.times[1].h, info.times[1].min);
      } else if (info.times.length === 1) {
        ev.start = toDatetimeLocal(date.y, date.m, date.d, info.times[0].h, info.times[0].min);
      } else {
        ev.start = toDatetimeLocal(date.y, date.m, date.d, 0, 0);
      }

      // 2つ目の日付がある場合は期間の終了日として使う
      if (info.dates.length > 1 && !ev.end) {
        const date2 = info.dates[1];
        ev.end = toDatetimeLocal(date2.y, date2.m, date2.d, 0, 0);
      }
    }

    // 申込期限
    if (info.deadlines.length > 0) {
      const dl = info.deadlines[0];
      ev.deadline = toDatetimeLocal(dl.y, dl.m, dl.d, 23, 59);
    }

    return ev;
  }

  function toDatetimeLocal(y, m, d, h, min) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // === PDF テキスト抽出 ===
  async function extractPdfText(file) {
    if (!window.pdfjsLib) {
      throw new Error('PDF.js が読み込まれていません。インターネット接続を確認してください。');
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join(' ');
      fullText += pageText + '\n';
    }

    return fullText;
  }

  return { extract, extractPdfText };
})();
