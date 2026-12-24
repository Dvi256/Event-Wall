// The keepsake for the couple. From the notes on the wall it makes one ZIP file: a book (PDF, A4 on its side), every photo at
// full size, and every message as a picture to share. All of it is made inside this browser; nothing is sent anywhere.
window.WallKeepsake = (function () {
  'use strict';
  var FONT = "'Proxima Nova','Segoe UI','Jost',sans-serif";
  var DPI = 220, U = DPI / 25.4, W = Math.round(297 * U), H = Math.round(210 * U);
  var INK = '#0b1a4e', SOFT = '#5b6a94', PAPER = '#fbfaf6', LINE = '#cdd6e9', PALE = '#cfdefb', WHITE = '#ffffff';
  var m = function (v) { return Math.round(v * U); };                      // millimetres on the page

  // ---------- drawing ----------
  function sheet(w, h, ground) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var x = c.getContext('2d', { alpha: false });
    x.fillStyle = ground || PAPER;
    x.fillRect(0, 0, w, h);
    return { c: c, x: x, w: w, h: h, words: [] };
  }
  function breakLines(x, text, width) {
    var out = [];
    String(text).split(/\r?\n/).forEach(function (part) {
      var line = '';
      part.trim().split(/\s+/).forEach(function (word) {
        var next = line ? line + ' ' + word : word;
        if (x.measureText(next).width <= width) { line = next; return; }
        if (line) out.push(line);
        line = '';
        Array.from(word).forEach(function (letter) {                       // a word that is wider than the whole line
          if (line && x.measureText(line + letter).width > width) { out.push(line); line = ''; }
          line += letter;
        });
      });
      out.push(line);
    });
    while (out.length > 1 && !out[out.length - 1]) out.pop();
    return out;
  }
  // The largest letters with which a text fits, in lines of about the same length.
  function fitText(s, text, w, h, most, least, weight, lead) {
    var x = s.x, size = most, lines, widest, parts = String(text).split(/\s+/);
    for (;;) {
      x.font = weight + ' ' + size + 'px ' + FONT;
      lines = breakLines(x, text, w);
      widest = Math.max.apply(null, parts.map(function (word) { return x.measureText(word).width; }));
      if (lines.length * size * lead <= h && (size <= least || (widest <= w && (lines.length <= 7 || size <= least * 1.5))) || size <= least * .55) break;
      size *= .95;
    }
    // one short word alone on the last line: a little smaller, so that it moves up
    for (var k = 1; k <= 4 && lines.length > 2 && size > least && x.measureText(lines[lines.length - 1]).width < w * .22; k += 1) {
      x.font = weight + ' ' + size * (1 - .035 * k) + 'px ' + FONT;
      var other = breakLines(x, text, w);
      if (other.length < lines.length) { size *= 1 - .035 * k; lines = other; } else x.font = weight + ' ' + size + 'px ' + FONT;
    }
    widest = Math.max.apply(null, parts.map(function (word) { return x.measureText(word).width; }));
    if (lines.length > 1 && lines.length < 9 && widest <= w) {
      var lo = Math.min(w, Math.max(widest, w * .45)), hi = w;
      for (var i = 0; i < 9; i += 1) {
        var mid = (lo + hi) / 2;
        if (breakLines(x, text, mid).length <= lines.length) hi = mid; else lo = mid;
      }
      lines = breakLines(x, text, hi);
    }
    return { size: size, weight: weight, lead: lead, lines: lines, height: lines.length * size * lead };
  }
  function write(s, f, left, top, color, align) {
    var x = s.x;
    x.font = f.weight + ' ' + f.size + 'px ' + FONT;
    x.fillStyle = color;
    x.textAlign = align || 'left';
    x.textBaseline = 'alphabetic';
    f.lines.forEach(function (line, i) {
      var y = top + f.size * .82 + i * f.size * f.lead, wide = x.measureText(line).width;
      x.fillText(line, left, y);
      s.words.push({ t: line, x: align === 'center' ? left - wide / 2 : align === 'right' ? left - wide : left, y: y, size: f.size, w: wide });
    });
    x.textAlign = 'left';
    return top + f.height;
  }
  function say(s, text, left, top, size, weight, color, align, width) {    // one line; it gets smaller when it is too long
    s.x.font = weight + ' ' + size + 'px ' + FONT;
    var wide = s.x.measureText(text).width;
    if (width && wide > width) size *= width / wide;
    return write(s, { size: size, weight: weight, lead: 1.2, lines: [String(text)] }, left, top, color, align);
  }
  function silver(x, top, bottom) {
    var g = x.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(.42, '#eef3ff');
    g.addColorStop(.6, '#b7c6e8');
    g.addColorStop(1, '#f3f6ff');
    return g;
  }
  // Fills a box with a picture. fx, fy: which part stays when something has to be cut (0 = left or top, 1 = right or bottom).
  function fill(s, img, left, top, w, h, fx, fy) {
    var iw = img.width, ih = img.height, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    s.x.imageSmoothingQuality = 'high';
    s.x.drawImage(img, (iw - sw) * (fx == null ? .5 : fx), (ih - sh) * (fy == null ? .5 : fy), sw, sh, left, top, w, h);
  }
  function sea(s, art) {
    if (art.sea) return fill(s, art.sea, 0, 0, s.w, s.h);
    var g = s.x.createLinearGradient(0, 0, s.w, s.h);
    g.addColorStop(0, '#06195c');
    g.addColorStop(1, '#0b3a9b');
    s.x.fillStyle = g;
    s.x.fillRect(0, 0, s.w, s.h);
  }
  // A band of the diamond pattern. Its picture holds five stones that join with themselves.
  function band(s, art, left, top, length, thick, upright) {
    var x = s.x, img = art.diamonds;
    x.save();
    x.translate(left, top);
    if (upright) { x.translate(thick, 0); x.rotate(Math.PI / 2); }
    if (img) {
      var part = img.width / 5, n = Math.max(1, Math.round(length / (thick * part / img.height))), step = length / n;
      for (var i = 0; i < n; i += 1) x.drawImage(img, (i % 5) * part, 0, part, img.height, i * step, 0, step + 1, thick);
    } else { x.fillStyle = '#b9c6e2'; x.fillRect(0, thick * .4, length, thick * .2); }
    x.restore();
  }
  function stone(s, art, left, top, size) {
    var x = s.x, img = art.diamonds;
    if (!img) return;
    var part = img.width / 5, d = img.height * .62;
    x.save();
    x.beginPath();
    x.arc(left + size / 2, top + size / 2, size / 2, 0, 7);
    x.clip();
    x.drawImage(img, (part - d) / 2, (img.height - d) / 2, d, d, left, top, size, size);
    x.restore();
  }
  function print(s, img, left, top, w, h, border) {                        // a photo with a white border and a soft shadow
    var x = s.x;
    x.save();
    x.shadowColor = 'rgba(3,10,40,.45)';
    x.shadowBlur = border * 4;
    x.shadowOffsetY = border * 1.2;
    x.fillStyle = WHITE;
    x.fillRect(left - border, top - border, w + 2 * border, h + 2 * border);
    x.restore();
    fill(s, img, left, top, w, h, .5, upper(img));
  }
  // In a tall photo the faces are in the upper part, so that part stays when it has to be cut.
  function upper(img) { return img.height > img.width * 1.1 ? .14 : .35; }
  function card(s, left, top, w, h, round) {
    var x = s.x;
    x.save();
    x.shadowColor = 'rgba(3,10,40,.3)';
    x.shadowBlur = round * 2.5;
    x.shadowOffsetY = round * .6;
    x.fillStyle = '#fffdf7';
    x.beginPath();
    x.roundRect(left, top, w, h, round);
    x.fill();
    x.restore();
  }

  // ---------- one note ----------
  // The words (or the handwriting) of a note in a box, and the name below them. Returns the height that is used.
  function noteBlock(s, note, box, look) {
    var x = s.x, nameSize = look.name, gap = nameSize * .95, room = box.h - gap - nameSize * 1.25, used;
    var top = function (height) { return look.middle ? box.y + Math.max(0, (box.h - height - gap - nameSize * 1.25) / 2) : box.y; };
    var y;
    if (note.ink) {
      var pad = look.card ? nameSize * .9 : 0, k = Math.min((box.w - 2 * pad) / note.ink.width, (room - 2 * pad) / note.ink.height, look.inkMost || 3);
      var iw = note.ink.width * k, ih = note.ink.height * k, wide = look.card ? box.w : iw;
      used = ih + 2 * pad;
      y = top(used);
      if (look.card) card(s, box.x, y, wide, used, nameSize * .5);
      x.imageSmoothingQuality = 'high';
      x.drawImage(note.ink, look.card || look.align === 'center' ? box.x + (box.w - iw) / 2 : box.x, y + pad, iw, ih);
      if (note.text) s.words.push({ t: note.text, x: box.x, y: y + used, size: nameSize, w: box.w });
    } else {
      var words = note.text || '', f = fitText(s, words, box.w, room, look.most, look.least, words.length <= 120 ? 700 : 400, words.length <= 120 ? 1.22 : 1.36);
      used = f.height;
      y = top(used);
      write(s, f, look.align === 'center' ? box.x + box.w / 2 : box.x, y, look.color, look.align);
    }
    y += used + gap;
    var left = look.align === 'center' ? box.x + box.w / 2 : box.x;
    x.font = '400 ' + nameSize * .74 + 'px ' + FONT;
    var time = look.time && note.time ? note.time : '', timeWide = time ? x.measureText(time).width + nameSize * .6 : 0;
    say(s, note.name, left, y, nameSize, 700, look.nameColor, look.align, box.w - timeWide);
    if (time && look.align !== 'center') {
      x.font = '700 ' + nameSize + 'px ' + FONT;
      say(s, time, left + Math.min(box.w - timeWide, x.measureText(note.name).width) + nameSize * .6, y + nameSize * .21, nameSize * .74, 400, look.timeColor);
    }
    return y + nameSize * 1.25 - box.y;
  }
  var ON_PAPER = { most: m(12.5), least: m(4.6), name: m(5.4), color: INK, nameColor: '#1f4fc4', timeColor: SOFT, time: true, middle: true };
  var ON_SEA = { most: m(12.5), least: m(4.6), name: m(5.4), color: WHITE, nameColor: PALE, timeColor: '#a9c0ee', time: true, middle: true, card: true };
  function look(base, more) { return Object.assign({}, base, more); }

  // ---------- the pages of the book ----------
  function namesInLines(names) {
    var at = names.indexOf(' & ');
    return at > 0 ? [names.slice(0, at + 2), names.slice(at + 3)] : [names];
  }
  function coverPage(book) {
    var s = sheet(W, H, '#06195c'), x = s.x, left = m(187), wide = m(97), size = m(17), lines = namesInLines(book.names);
    if (book.art.cover) fill(s, book.art.cover, 0, 0, W, H); else { sea(s, book.art); left = m(30); wide = m(237); }
    x.font = '700 100px ' + FONT;
    lines.forEach(function (line) { size = Math.min(size, wide / x.measureText(line).width * 100); });
    var y = (H - (m(13) + size * 1.12 * lines.length + m(33))) / 2;
    x.shadowColor = 'rgba(0,6,40,.6)';
    x.shadowBlur = m(2.2);
    x.shadowOffsetY = m(.7);
    if (book.occasion) say(s, book.occasion, left, y, m(7.4), 400, PALE);
    y += m(13);
    lines.forEach(function (line) { say(s, line, left, y, size, 700, silver(x, y, y + size)); y += size * 1.12; });
    x.shadowColor = 'transparent';
    band(s, book.art, left, y + m(4.5), wide, m(97 / 16 / 1.5625));
    y += m(15);
    x.shadowColor = 'rgba(0,6,40,.6)';
    say(s, book.wishes + ' from your guests', left, y, m(6.6), 600, WHITE, 'left', wide);
    if (book.date) say(s, book.date, left, y + m(10), m(4.8), 400, PALE, 'left', wide);
    x.shadowColor = 'transparent';
    return s;
  }
  // Every photo on one page, in rows that fill it exactly.
  async function facesPage(book, photos) {
    var s = sheet(W, H, WHITE), x = s.x, panel = m(86), gap = m(1), left = panel + gap, wide = W - left, best = null;
    for (var rows = 1; rows <= Math.min(16, photos.length); rows += 1) {
      var sum = photos.reduce(function (a, p) { return a + p.w / p.h; }, 0), share = sum / rows, list = [[]], have = 0;
      photos.forEach(function (p) {
        if (have >= share * list.length - p.w / p.h / 2 && list.length < rows && list[list.length - 1].length) list.push([]);
        list[list.length - 1].push(p);
        have += p.w / p.h;
      });
      var tall = list.map(function (row) { return (wide - gap * (row.length - 1)) / row.reduce(function (a, p) { return a + p.w / p.h; }, 0); });
      var total = tall.reduce(function (a, v) { return a + v; }, 0) + gap * (list.length - 1), off = Math.abs(Math.log(total / H));
      if (!best || off < best.off) best = { off: off, list: list, tall: tall, k: (H - gap * (list.length - 1)) / (total - gap * (list.length - 1)) };
    }
    var y = 0;
    for (var r = 0; r < best.list.length; r += 1) {
      var h = best.tall[r] * best.k, px = left;
      for (var i = 0; i < best.list[r].length; i += 1) {
        var p = best.list[r][i], w = p.w / p.h * best.tall[r], img = await createImageBitmap(p.blob);
        fill(s, img, Math.round(px), Math.round(y), Math.ceil(w) + (i === best.list[r].length - 1 ? 2 : 0), Math.ceil(h) + 1, .5, upper(img));
        img.close();
        px += w + gap;
      }
      y += h + gap;
    }
    x.save();
    x.beginPath();
    x.rect(0, 0, panel, H);
    x.clip();
    sea(s, book.art);
    x.restore();
    band(s, book.art, panel - m(7.9), 0, H, m(7.9), true);
    var t = m(24), rowsOf = [[book.notes.length, book.notes.length === 1 ? book.wish : book.wishes.toLowerCase()], [photos.length, photos.length === 1 ? 'photo' : 'photos']];
    if (book.guests.length) rowsOf.push([book.guests.length, book.guests.length === 1 ? 'guest' : 'guests']);
    if (book.art.emblem) x.drawImage(book.art.emblem, m(13), m(14), m(46), m(46));
    t = m(76);
    rowsOf.forEach(function (row) {
      say(s, String(row[0]), m(16), t, m(21), 700, silver(x, t, t + m(21)));
      say(s, row[1], m(16), t + m(22), m(6.4), 400, WHITE);
      t += m(37);
    });
    return s;
  }
  function pageNumber(s, book, dark, leftSide) {
    say(s, String(s.no), leftSide ? m(12) : W - m(12), H - m(11), m(3.3), 400, dark ? '#a9c0ee' : SOFT, leftSide ? 'left' : 'right');
  }
  function enough(p, w, h) { return p.w / (w / DPI) >= 82 && p.h / (h / DPI) >= 82; }      // sharp enough at this size on paper
  // One note with its photo on a page of its own.
  function photoPage(book, note, img, turn) {
    var s, r = img.width / img.height, right = turn % 2 === 1, p = { w: img.width, h: img.height };
    if (r < .9 && enough(p, H * r, H)) {
      s = sheet(W, H);
      var w = Math.min(m(152), Math.round(H * r)), strip = m(7.9), at = right ? W - w : 0;
      fill(s, img, at, 0, w, H, .5, upper(img));
      band(s, book.art, right ? at - strip : w, 0, H, strip, true);
      noteBlock(s, note, { x: right ? m(20) : w + strip + m(16), y: m(22), w: W - w - strip - m(36), h: H - m(44) }, ON_PAPER);
      s.side = right;
      return s;
    }
    if (r > 1.25 && enough(p, W, W / r)) {
      s = sheet(W, H);
      var long = (note.text || '').length > 120 || !!note.ink, tall = Math.min(Math.round(W / r), m(long ? 128 : 144)), thick = m(297 / 24 / 1.5625);
      fill(s, img, 0, 0, W, tall, .5, .28);
      band(s, book.art, 0, tall, W, thick);
      noteBlock(s, note, { x: m(20), y: tall + thick + m(8), w: W - m(52), h: H - tall - thick - m(20) }, look(ON_PAPER, { most: m(10.5), least: m(4.4), name: m(5) }));
      return s;
    }
    s = sheet(W, H);
    sea(s, book.art);
    var most = 150, ph = Math.min(m(most), p.h / 82 * DPI, m(165) / r, p.w / 82 * DPI / r), pw = ph * r, x0 = right ? W - m(22) - pw : m(22), room = W - pw - m(22 + 16 + 22);
    print(s, img, x0, (H - ph) / 2, pw, ph, m(2.4));
    noteBlock(s, note, { x: right ? m(22) : x0 + pw + m(16), y: m(22), w: room, h: H - m(44) }, ON_SEA);
    s.dark = true;
    s.side = right;
    return s;
  }
  // Two or three notes with photos beside each other, for an evening with many photos.
  function columnsPage(book, notes, imgs) {
    var s = sheet(W, H), n = notes.length, gap = m(14), side = m(18), w = (W - 2 * side - gap * (n - 1)) / n, top = m(18), ph = n > 2 ? m(88) : m(102);
    notes.forEach(function (note, i) {
      var img = imgs[i], left = side + i * (w + gap), r = Math.max(.8, Math.min(w / ph, img.width / img.height)), iw = Math.min(w, ph * r), ih = iw / r;
      fill(s, img, left, top + ph - ih, iw, ih, .5, upper(img));
      noteBlock(s, note, { x: left, y: top + ph + m(9), w: w, h: H - top - ph - m(24) }, look(ON_PAPER, { middle: false, most: m(8), least: m(3.8), name: m(4.4) }));
    });
    return s;
  }
  // One to six notes without a photo.
  function wordsPage(book, notes, dark) {
    var s = sheet(W, H), n = notes.length, side = m(22), many = n > 4, top = m(many ? 20 : 24), gap = m(18), low = m(many ? 8 : 15), base = dark ? ON_SEA : ON_PAPER;
    if (dark) sea(s, book.art);
    s.dark = dark;
    if (n === 1) {
      if (dark && book.art.emblem) s.x.drawImage(book.art.emblem, W / 2 - m(21), m(16), m(42), m(42));
      noteBlock(s, notes[0], { x: m(46), y: m(dark ? 60 : 26), w: W - m(92), h: H - m(dark ? 84 : 52) }, look(base, { align: 'center', most: m(15), name: m(6), time: false }));
      return s;
    }
    var w = (W - 2 * side - gap) / 2, h = many ? (H - 2 * top - 2 * low) / 3 : (H - 2 * top - low) / 2, full = H - 2 * top;
    var boxes = n === 2 ? [[0, 0, full], [1, 0, full]] : n === 3 ? [[0, 0, full], [1, 0, h], [1, h + low, h]] :
      [[0, 0, h], [1, 0, h], [0, h + low, h], [1, h + low, h], [0, 2 * (h + low), h], [1, 2 * (h + low), h]];
    notes.forEach(function (note, i) {
      var b = boxes[i], left = side + b[0] * (w + gap), y = top + b[1];
      s.x.strokeStyle = dark ? 'rgba(207,222,251,.4)' : LINE;
      s.x.lineWidth = m(.3);
      s.x.beginPath();
      s.x.moveTo(left + m(10), y + m(3.2));
      s.x.lineTo(left + w, y + m(3.2));
      s.x.stroke();
      stone(s, book.art, left, y, m(6.4));
      var head = m(many ? 10 : 12);
      noteBlock(s, note, { x: left, y: y + head, w: w, h: b[2] - head }, look(base, { middle: b[2] === full, most: m(b[2] === full ? 12 : many ? 8 : 9.6), least: m(many ? 3.7 : 4), name: m(many ? 4.4 : 4.8) }));
    });
    return s;
  }
  function quizPage(book) {
    var s = sheet(W, H), x = s.x, y = m(34), rows = book.board.slice(0, 5);
    sea(s, book.art);
    s.dark = true;
    if (book.art.emblem) x.drawImage(book.art.emblem, m(30), m(66), m(78), m(78));
    say(s, 'The quiz', m(132), y, m(15), 700, silver(x, y, y + m(15)));
    say(s, 'The guests who answered best', m(132), y + m(18), m(5.4), 400, PALE);
    y += m(37);
    rows.forEach(function (row, i) {
      say(s, String(i + 1), m(132), y, m(12), 700, silver(x, y, y + m(12)));
      say(s, row.name, m(150), y - m(.4), m(7), 700, WHITE, 'left', m(125));
      say(s, (book.questions ? row.correct + ' of ' + book.questions + ' right' : row.correct + ' right') + ' \u00b7 ' + Number(row.points || 0).toLocaleString('en-GB') + ' points', m(150), y + m(8.4), m(4.3), 400, PALE);
      y += m(20);
    });
    return s;
  }
  function namesPages(book) {
    var names = book.guests, pages = [], best = null;
    [[3, 5.2], [4, 4.5], [4, 4], [5, 3.6], [5, 3.2]].forEach(function (way) {
      var line = m(way[1]) * 1.5, rows = Math.floor((H - m(56) - m(20)) / line), per = rows * way[0], count = Math.ceil(names.length / per);
      if (!best || count < best.count) best = { columns: way[0], size: m(way[1]), line: line, per: per, count: count };
    });
    var columns = best.columns, size = best.size, line = best.line, per = Math.ceil(names.length / best.count / columns) * columns;
    for (var a = 0; a < names.length; a += per) {
      var s = sheet(W, H), part = names.slice(a, a + per), high = Math.ceil(part.length / columns), wide = (W - m(44)) / columns;
      say(s, 'Your guests', m(22), m(22), m(13), 700, INK);
      say(s, 'Everyone who signed in or wrote to you', m(22), m(37.5), m(4.8), 400, SOFT);
      part.forEach(function (name, i) { say(s, name, m(22) + Math.floor(i / high) * wide, m(56) + (i % high) * line, size, 400, INK, 'left', wide - m(5)); });
      pages.push(s);
    }
    return pages;
  }
  function lastPage(book) {
    var s = sheet(W, H), y;
    sea(s, book.art);
    s.dark = true;
    if (book.art.emblem) s.x.drawImage(book.art.emblem, W / 2 - m(44), m(38), m(88), m(88));
    y = m(136);
    say(s, book.names, W / 2, y, m(10), 700, silver(s.x, y, y + m(10)), 'center', W - m(60));
    if (book.date) say(s, book.date, W / 2, y + m(15), m(5), 400, PALE, 'center');
    return s;
  }

  // ---------- one message as a picture to share ----------
  function shareCard(book, note, img) {
    var w = 1080, h = 1350, s = sheet(w, h), x = s.x, foot = 104, side = 76, thick = Math.round(1080 / 12 / 1.5625), top;
    sea(s, book.art);
    var style = { most: 74, least: 34, name: 42, color: WHITE, nameColor: PALE, align: 'left', middle: true, card: true, inkMost: 2 };
    if (img) {
      var r = img.width / img.height, long = (note.text || '').length > 120, ph = Math.round(Math.max(600, Math.min(long ? 740 : 850, w / r)));
      fill(s, img, 0, 0, w, ph, .5, upper(img));
      band(s, book.art, 0, ph, w, thick);
      top = ph + thick + 34;
    } else {
      band(s, book.art, 0, 0, w, thick);
      if (book.art.emblem) x.drawImage(book.art.emblem, w / 2 - 125, thick + 34, 250, 250);
      style = Object.assign(style, { align: 'center', most: 92, name: 46 });
      top = thick + 300;
    }
    noteBlock(s, note, { x: side, y: top, w: w - 2 * side, h: h - foot - top - 14 }, style);
    x.fillStyle = 'rgba(207,222,251,.35)';
    x.fillRect(side, h - foot, w - 2 * side, 2);
    say(s, book.names + (book.occasion ? ' \u00b7 ' + book.occasion : ''), w / 2, h - foot + 34, 27, 600, PALE, 'center', w - 2 * side);
    return s;
  }

  // ---------- files ----------
  var enc = new TextEncoder();
  function jpg(s, quality) {
    return new Promise(function (done, fail) {
      s.c.toBlob(function (blob) {
        s.c.width = s.c.height = 0;                                        // gives the memory back at once
        if (blob) blob.arrayBuffer().then(function (b) { done(new Uint8Array(b)); }, fail); else fail(new Error('A page could not be drawn.'));
      }, 'image/jpeg', quality);
    });
  }
  var EXTRA = { 0x20ac: 128, 0x2026: 133, 0x2018: 145, 0x2019: 146, 0x201c: 147, 0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151 };
  function pdfWords(s, w, h) {                                             // the words again, unseen, so that the book can be searched and copied
    var x = document.createElement('canvas').getContext('2d'), k = 72 / DPI, out = '';
    s.words.forEach(function (word) {
      var t = '';
      Array.from(word.t.normalize('NFC')).forEach(function (letter) {
        var code = letter.codePointAt(0), b = EXTRA[code] || (code >= 32 && code < 127 || code >= 160 && code < 256 ? code : 0);
        if (b) t += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b > 126 ? '\\' + ('00' + b.toString(8)).slice(-3) : String.fromCharCode(b);
      });
      if (!t.trim()) return;
      x.font = word.size + 'px Arial, Helvetica, sans-serif';
      var wide = x.measureText(word.t).width || 1;
      out += 'BT 3 Tr /F1 ' + (word.size * k).toFixed(2) + ' Tf ' + Math.max(20, Math.min(300, 100 * word.w / wide)).toFixed(1) + ' Tz ' + (word.x * k).toFixed(2) + ' ' + (h - word.y * k).toFixed(2) + ' Td (' + t + ') Tj ET\n';
    });
    return out;
  }
  function pdf(pages, title) {
    var parts = [], at = 0, starts = [], w = 841.89, h = 595.28;
    var add = function (v) { v = typeof v === 'string' ? enc.encode(v) : v; parts.push(v); at += v.length; };
    var object = function (n, body, data) {
      starts[n] = at;
      add(n + ' 0 obj\n' + body);
      if (data) { add('\nstream\n'); add(data); add('\nendstream'); }
      add('\nendobj\n');
    };
    var wide = 'FEFF' + Array.from({ length: title.length }, function (_, i) { return ('000' + title.charCodeAt(i).toString(16)).slice(-4); }).join('');
    add('%PDF-1.4\n');
    add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, '<< /Type /Catalog /Pages 2 0 R /PageLayout /SinglePage /ViewerPreferences << /DisplayDocTitle true >> >>');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map(function (_, i) { return 5 + i * 3 + ' 0 R'; }).join(' ') + '] >>');
    object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    object(4, '<< /Title <' + wide + '> >>');
    pages.forEach(function (p, i) {
      var n = 5 + i * 3, content = enc.encode('q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im Do Q\n' + p.words);
      object(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /Im ' + (n + 1) + ' 0 R >> /Font << /F1 3 0 R >> >> /Contents ' + (n + 2) + ' 0 R >>');
      object(n + 1, '<< /Type /XObject /Subtype /Image /Width ' + W + ' /Height ' + H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpg.length + ' >>', p.jpg);
      object(n + 2, '<< /Length ' + content.length + ' >>', content);
    });
    var from = at, count = 5 + pages.length * 3;
    add('xref\n0 ' + count + '\n0000000000 65535 f \n' + starts.slice(1).map(function (v) { return ('000000000' + v).slice(-10) + ' 00000 n \n'; }).join(''));
    add('trailer\n<< /Size ' + count + ' /Root 1 0 R /Info 4 0 R >>\nstartxref\n' + from + '\n%%EOF\n');
    return joined(parts, at);
  }
  function joined(parts, size) {
    var out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  var table = null;
  function crc(data) {
    if (!table) {
      table = new Uint32Array(256);
      for (var n = 0; n < 256; n += 1) { var c = n; for (var k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    }
    var v = 0xffffffff;
    for (var i = 0; i < data.length; i += 1) v = table[(v ^ data[i]) & 255] ^ (v >>> 8);
    return (v ^ 0xffffffff) >>> 0;
  }
  function zip(files) {                                                    // the pictures are small already, so nothing is squeezed again
    var now = new Date(), day = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate(), hour = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
    var body = [], list = [], at = 0, listed = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), sum = crc(f.data), head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
      var common = function (v, o) {
        v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, hour, true); v.setUint16(o + 8, day, true);
        v.setUint32(o + 10, sum, true); v.setUint32(o + 14, f.data.length, true); v.setUint32(o + 18, f.data.length, true); v.setUint16(o + 22, name.length, true);
      };
      head.setUint32(0, 0x04034b50, true);
      common(head, 4);
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      common(entry, 6);
      entry.setUint32(42, at, true);
      body.push(head.buffer, name, f.data);
      list.push(entry.buffer, name);
      at += 30 + name.length + f.data.length;
      listed += 46 + name.length;
    });
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, listed, true);
    end.setUint32(16, at, true);
    return new Blob(body.concat(list, [end.buffer]), { type: 'application/zip' });
  }
  function fileName(text) {
    return String(text).replace(/[\u0000-\u001f<>:"\/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'A guest';
  }

  // ---------- pictures ----------
  async function get(src) {
    var r = await fetch(src);
    if (!r.ok) throw new Error('status ' + r.status);
    return r.blob();
  }
  async function picture(src) { return src ? createImageBitmap(await get(src)).catch(function () { return null; }) : null; }
  // A drawn note is cut to the part that is written on.
  async function handwriting(src) {
    var blob = await get(src), img;
    if (/svg/.test(blob.type)) {
      img = new Image();
      img.src = src;
      await img.decode();
    } else img = await createImageBitmap(blob);
    var w = img.width, h = img.height, k = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    var d = x.getImageData(0, 0, c.width, c.height).data, x0 = c.width, x1 = -1, y0 = c.height, y1 = -1;
    for (var i = 3, n = 0; i < d.length; i += 4, n += 1) {
      if (d[i] < 12) continue;
      var px = n % c.width, py = (n - px) / c.width;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    if (x1 < 0) return null;
    var pad = 8, out = document.createElement('canvas');
    out.width = x1 - x0 + 1 + 2 * pad;
    out.height = y1 - y0 + 1 + 2 * pad;
    out.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
    return out;
  }

  // ---------- all of it ----------
  // want: { names, date, occasion, wedding, notes: [{ name, ts, text, ink, selfie }], guests: [names], board, questions, art: { cover, sea, diamonds, emblem },
  //         parts: { book, photos, cards }, step(done, all, words), stopped() }
  async function make(want) {
    var parts = want.parts, notes = want.notes, files = [], missing = 0, done = 0;
    var withPhoto = notes.filter(function (n) { return n.selfie; }).length, all = notes.length * (1 + (parts.book ? 1 : 0) + (parts.cards ? 1 : 0)) + 6;
    var step = async function (words, n) {
      done += n || 1;
      want.step(Math.min(done, all), all, words);
      await new Promise(function (r) { setTimeout(r, 0); });
      if (want.stopped()) throw Object.assign(new Error('Stopped.'), { stopped: true });
    };
    await Promise.all(['400', '600', '700'].map(function (weight) { return document.fonts.load(weight + ' 40px Jost').catch(function () {}); }));
    var art = {}, keys = Object.keys(want.art || {});
    await Promise.all(keys.map(function (key) { return picture(want.art[key]).then(function (img) { art[key] = img; }, function () { art[key] = null; }); }));
    var wedding = want.wedding !== false;
    var book = { names: want.names || 'Our celebration', date: want.date || '', occasion: want.occasion || '', wish: wedding ? 'wish' : 'message', wishes: wedding ? 'Wishes' : 'Messages',
      guests: want.guests || [], board: want.board || [], questions: want.questions || 0, notes: notes, art: art };

    // the photos and the handwriting, six at a time
    var items = notes.map(function (n) {
      var d = new Date(n.ts), two = function (v) { return ('0' + v).slice(-2); };
      return { name: String(n.name || 'A guest').trim() || 'A guest', text: String(n.text || '').trim(), time: isNaN(d.getTime()) ? '' : two(d.getHours()) + ':' + two(d.getMinutes()), from: n };
    }), next = 0;
    await Promise.all([1, 2, 3, 4, 5, 6].map(async function () {
      while (next < items.length) {
        var it = items[next];
        next += 1;
        if (it.from.selfie) {
          try {
            var blob = await get(it.from.selfie), img = await createImageBitmap(blob);
            it.photo = { blob: blob, w: img.width, h: img.height };
            img.close();
          } catch (err) { missing += 1; }
        }
        if (it.from.ink) { try { it.ink = await handwriting(it.from.ink); } catch (err) { missing += 1; } }
        await step('Collecting the photos');
      }
    }));
    var photos = items.filter(function (it) { return it.photo; }).map(function (it) { return it.photo; });

    if (parts.book) {
      var pages = [], keep = async function (s) {
        s.no = pages.length + 1;
        if (s.numbered) pageNumber(s, book, s.dark, s.side);
        var words = pdfWords(s, 841.89, 595.28);
        pages.push({ words: words, jpg: await jpg(s, .9) });
      };
      var numbered = function (s) { s.numbered = true; return s; };
      await keep(coverPage(book));
      if (photos.length >= 6) await keep(await facesPage(book, photos));
      await step('Page ' + pages.length);
      var side = photos.length <= 40 ? 1 : photos.length <= 150 ? 2 : 3, waiting = [], group = [], turn = 0, wordPages = 0, sets = 0;
      var share = items.length - photos.length > 24 ? 6 : 4;
      var words = async function (list) { wordPages += 1; await keep(numbered(wordsPage(book, list, wordPages % 3 === 2 || list.length === 1))); };
      var shown = async function (list) {
        var imgs = await Promise.all(list.map(function (it) { return createImageBitmap(it.photo.blob); }));
        if (list.length === 1) { await keep(numbered(photoPage(book, list[0], imgs[0], turn))); turn += 1; } else await keep(numbered(columnsPage(book, list, imgs)));
        imgs.forEach(function (img) { img.close(); });
        sets += 1;
      };
      for (var i = 0; i < items.length; i += 1) {
        if (items[i].photo) group.push(items[i]); else waiting.push(items[i]);
        if (group.length >= (side > 1 && sets % 6 === 5 ? 1 : side)) await shown(group.splice(0));
        if (waiting.length === share) await words(waiting.splice(0));
        await step('Page ' + pages.length);
      }
      while (group.length) await shown(group.splice(0, side));
      if (waiting.length) await words(waiting.splice(0));
      if (book.board.length) await keep(numbered(quizPage(book)));
      var lists = book.guests.length ? namesPages(book) : [];
      for (var n = 0; n < lists.length; n += 1) await keep(numbered(lists[n]));
      await keep(lastPage(book));
      files.push({ name: '1 Keepsake book.pdf', data: pdf(pages, book.names + ' - ' + book.wishes + ' from your guests') });
      await step('The book is ready', 3);
    }
    var label = function (at, it, end) { return ('00' + (at + 1)).slice(-Math.max(3, String(items.length).length)) + ' ' + fileName(it.name) + end; };
    if (parts.photos) {
      for (var p = 0; p < items.length; p += 1) {
        if (!items[p].photo) continue;
        var type = /png/.test(items[p].photo.blob.type) ? '.png' : /webp/.test(items[p].photo.blob.type) ? '.webp' : '.jpg';
        files.push({ name: '2 Photos/' + label(p, items[p], type), data: new Uint8Array(await items[p].photo.blob.arrayBuffer()) });
      }
    }
    if (parts.cards) {
      for (var c = 0; c < items.length; c += 1) {
        var img = items[c].photo ? await createImageBitmap(items[c].photo.blob) : null;
        files.push({ name: '3 Message pictures/' + label(c, items[c], '.jpg'), data: await jpg(shareCard(book, items[c], img), .9) });
        if (img) img.close();
        await step('Message picture ' + (c + 1) + ' of ' + items.length);
      }
    }
    var folder = 'Keepsake - ' + fileName(book.names);
    files.forEach(function (f) { f.name = folder + '/' + f.name; });
    want.step(all, all, 'Ready');
    return { blob: zip(files), name: folder + '.zip', pages: pages ? pages.length : 0, photos: photos.length, asked: withPhoto, notes: items.length, missing: missing };
  }
  return { make: make };
})();
