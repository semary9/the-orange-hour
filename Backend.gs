//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));
/**
 * The Orange Hour: registration backend (Google Apps Script web app).
 *
 * The bound Google Sheet holds the talabat and Instashop guest list in the "Guests" tab.
 * Columns A to C (work email, full name, company) come from talabat. This script fills the rest.
 * Deploy as a web app: Execute as "Me", Who has access "Anyone".
 */

var CFG = {
  EVENT: 'The Orange Hour',
  SITE: 'https://theorangehour.notionmktg.ae',
  DEADLINE: '2026-12-11T16:00:00+04:00', // Thursday 10 December, Friday 16:00 Dubai, doors open (reopened on 10 Dec)
  TZ: 'Asia/Dubai', VENUE: 'Nikki Beach Club & Restaurant', MAP: 'https://maps.app.goo.gl/jbYpMDPREYqNTrvD8?g_st=iw', ALC: 'Alcoholic Package', SOFT: 'Soft Drinks Package',
  EVENT_DAY: '2026-12-11',
  GUESTS: 'Guests',
  LOG: 'Log',
  MAX_EMAILS_PER_GUEST: 8
};

var COL = { EMAIL: 1, NAME: 2, COMPANY: 3, REG_AT: 4, PHONE: 5, DRINKS: 6, CODE: 7, MAILED_AT: 8, MAILS: 9, IN_AT: 10, IN_BY: 11, TICKETS: 12, SOURCE: 13, NOTES: 14 };
var NCOL = 14;
var HEADERS = ['Work email', 'Full name', 'Company', 'Registered at', 'Mobile', 'Drinks', 'Pass code', 'Pass emailed at', 'Emails sent', 'Checked in at', 'Checked in by', 'Drink tickets', 'Source', 'Notes'];

/* ------------------------------------------------------------------ web app entry points */

/** The pages always POST. A GET here means a network or browser dropped the request body, so ask the page to try again. */
function doGet() {
  return json_({ ok: false, error: 'busy', hint: 'post_only' });
}

function doPost(e) {
  var p = {};
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  try {
    var routes = {
      lookup: lookup_, register: register_, resend: resend_, pass: pass_,
      login: login_, roster: roster_, sync: sync_, walkin: walkin_, stats: stats_
    };
    var fn = routes[p.action];
    if (!fn) return json_({ ok: false, error: 'unknown_action' });
    return json_(fn(p));
  } catch (err) {
    if (err && err.code === 'pin') return json_({ ok: false, error: 'pin' });
    var msg = String((err && err.message) || err);
    log_('error', p.action + ': ' + msg);
    var busy = /too many|Lock|timed out|Service invoked|try again|unavailable/i.test(msg);
    return json_({ ok: false, error: busy ? 'busy' : 'server' });
  }
}

/* ------------------------------------------------------------------ guest actions */

function lookup_(p) {
  var email = normEmail_(p.email);
  if (!validEmail_(email)) return { ok: true, status: 'invalid' };
  var data = readAll_();
  var i = findBy_(data.rows, COL.EMAIL, email);
  if (i < 0) return { ok: true, status: 'not_found' };
  var r = data.rows[i];
  if (r[COL.CODE - 1]) return { ok: true, status: 'registered', first: first_(r), company: company_(r) };
  if (isClosed_()) return { ok: true, status: 'closed' };
  return { ok: true, status: 'open', first: first_(r), name: String(r[COL.NAME - 1]), company: company_(r), band: band_(company_(r)) };
}

function register_(p) {
  var email = normEmail_(p.email);
  if (!validEmail_(email)) return { ok: true, status: 'invalid' };
  var drinks = p.drinks === 'yes' ? CFG.ALC : (p.drinks === 'no' ? CFG.SOFT : '');
  var phone = cleanPhone_(p.phone);
  if (!drinks) return { ok: false, error: 'drinks' };
  if (!phone) return { ok: false, error: 'phone' };
  if (isClosed_()) return { ok: true, status: 'closed' };

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  var rowNum, row;
  try {
    var data = readAll_();
    var i = findBy_(data.rows, COL.EMAIL, email);
    if (i < 0) return { ok: true, status: 'not_found' };
    if (data.rows[i][COL.CODE - 1]) return { ok: true, status: 'registered', first: first_(data.rows[i]) };
    var code = newCode_(data.rows);
    var now = new Date();
    rowNum = i + 2;
    data.sh.getRange(rowNum, COL.REG_AT, 1, 4).setValues([[now, phone, drinks, code]]);
    data.sh.getRange(rowNum, COL.SOURCE).setValue('Online');
    SpreadsheetApp.flush();
    row = data.rows[i].slice();
    row[COL.REG_AT - 1] = now; row[COL.PHONE - 1] = phone; row[COL.DRINKS - 1] = drinks; row[COL.CODE - 1] = code; row[COL.SOURCE - 1] = 'Online';
  } finally {
    lock.releaseLock();
  }
  var sent = sendPassSafe_(rowNum, row);
  return { ok: true, status: 'done', first: first_(row), sent: sent };
}

function resend_(p) {
  var email = normEmail_(p.email);
  if (!validEmail_(email)) return { ok: true, status: 'invalid' };
  var data = readAll_();
  var i = findBy_(data.rows, COL.EMAIL, email);
  if (i < 0 || !data.rows[i][COL.CODE - 1]) return { ok: true, status: 'not_registered' };
  var cache = CacheService.getScriptCache();
  if (cache.get('rs:' + email)) return { ok: true, status: 'wait' };
  if (Number(data.rows[i][COL.MAILS - 1] || 0) >= CFG.MAX_EMAILS_PER_GUEST) return { ok: true, status: 'limit' };
  cache.put('rs:' + email, '1', 60);
  var sent = sendPassSafe_(i + 2, data.rows[i]);
  return { ok: true, status: sent ? 'sent' : 'queued' };
}

function pass_(p) {
  var code = normCode_(p.code);
  if (!code) return { ok: true, status: 'not_found' };
  var data = readAll_();
  var i = findBy_(data.rows, COL.CODE, code);
  if (i < 0) return { ok: true, status: 'not_found' };
  var r = data.rows[i];
  return { ok: true, status: 'ok', code: code, name: String(r[COL.NAME - 1]), first: first_(r), company: company_(r), band: band_(company_(r)), drinks: alc_(r[COL.DRINKS - 1]) };
}

/* ------------------------------------------------------------------ staff actions */

function login_(p) {
  var role = staff_(p, ['usher', 'hr', 'lead']);
  return { ok: true, role: role, deadline: CFG.DEADLINE };
}

/** Everything a gate phone needs to work offline. Company: t = talabat, i = Instashop. */
function roster_(p) {
  var role = staff_(p, ['usher', 'hr', 'lead']);
  var data = readAll_();
  var list = [];
  for (var i = 0; i < data.rows.length; i++) {
    var r = data.rows[i];
    if (!r[COL.EMAIL - 1] && !r[COL.NAME - 1]) continue;
    list.push(guestOut_(r));
  }
  return { ok: true, role: role, now: Date.now(), guests: list };
}

/**
 * Check-ins from a gate phone, online or replayed from its offline queue.
 * items: [{k: code, t: millis}]. The earliest check-in wins. Returns other phones' changes since `since`.
 */
function sync_(p) {
  staff_(p, ['usher', 'hr', 'lead']);
  var device = cleanText_(p.device, 40) || 'Gate';
  var items = (p.items || []).slice(0, 200);
  var results = [];
  var data;
  if (items.length) {
    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      data = readAll_();
      var now = Date.now();
      for (var n = 0; n < items.length; n++) {
        var code = normCode_(items[n].k);
        var i = code ? findBy_(data.rows, COL.CODE, code) : -1;
        if (i < 0) { results.push({ k: items[n].k, r: 'unknown' }); continue; }
        var r = data.rows[i];
        if (r[COL.IN_AT - 1]) {
          results.push({ k: code, r: 'already', t: toMs_(r[COL.IN_AT - 1]), b: String(r[COL.IN_BY - 1] || '') });
          continue;
        }
        var t = Math.min(Number(items[n].t) || now, now);
        var at = new Date(t);
        var tickets = alc_(r[COL.DRINKS - 1]) ? 2 : 0;
        data.sh.getRange(i + 2, COL.IN_AT, 1, 3).setValues([[at, device, tickets]]);
        r[COL.IN_AT - 1] = at; r[COL.IN_BY - 1] = device; r[COL.TICKETS - 1] = tickets;
        results.push({ k: code, r: 'ok', t: t, b: device });
      }
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  } else {
    data = readAll_();
  }
  var since = Number(p.since) || 0;
  var updates = [];
  for (var j = 0; j < data.rows.length; j++) {
    var row = data.rows[j];
    var changed = Math.max(toMs_(row[COL.IN_AT - 1]), toMs_(row[COL.REG_AT - 1]));
    if (since && changed >= since - 2000) updates.push(guestOut_(row));
  }
  var inCount = 0, regCount = 0;
  for (var m = 0; m < data.rows.length; m++) {
    if (data.rows[m][COL.CODE - 1]) regCount++;
    if (data.rows[m][COL.IN_AT - 1]) inCount++;
  }
  return { ok: true, results: results, updates: updates, now: Date.now(), inCount: inCount, regCount: regCount };
}

/**
 * At the gate. checkin: false registers someone on the list who never registered and emails their QR pass
 * (ushers, HR, lead); they are then scanned like everyone else. Without it, HR or the lead registers and
 * checks in on the spot, or (add: true) adds a person HR approves who is not on the list.
 */
function walkin_(p) {
  var role = staff_(p, ['usher', 'hr', 'lead']);
  var emailOnly = p.checkin === false && !p.add; // register and email the QR, the guest is scanned afterwards
  if (role === 'usher' && !emailOnly) throw { code: 'pin' }; // ushers can only register people already on the list
  var device = cleanText_(p.device, 40) || 'HR desk';
  var drinks = p.drinks === 'yes' ? CFG.ALC : (p.drinks === 'no' ? CFG.SOFT : '');
  if (!drinks) return { ok: false, error: 'drinks' };
  var phone = cleanPhone_(p.phone) || '';
  var mail = null, out;
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    out = (function () {
      var data = readAll_();
      var email = normEmail_(p.email);
      var i = email ? findBy_(data.rows, COL.EMAIL, email) : -1;
      var now = new Date();
      if (i < 0) {
        if (!p.add) return { ok: true, status: 'not_found' };
        var name = cleanText_(p.name, 80);
        if (!name) return { ok: false, error: 'name' };
        var company = /insta/i.test(String(p.company || '')) ? 'Instashop' : 'talabat';
        var code = newCode_(data.rows);
        var tickets = alc_(drinks) ? 2 : 0;
        var newRow = [email || '', name, company, now, phone, drinks, code, '', 0, now, device, tickets, 'Gate, added by HR', cleanText_(p.note, 200)];
        data.sh.appendRow(newRow);
        SpreadsheetApp.flush();
        return { ok: true, status: 'added', guest: guestOut_(newRow) };
      }
      var r = data.rows[i];
      if (r[COL.CODE - 1]) return { ok: true, status: 'registered', guest: guestOut_(r) };
      var code2 = newCode_(data.rows);
      if (emailOnly) {
        var src = 'Gate, registered by ' + (role === 'usher' ? 'usher' : 'HR') + ' on ' + device;
        data.sh.getRange(i + 2, COL.REG_AT, 1, 4).setValues([[now, phone, drinks, code2]]);
        data.sh.getRange(i + 2, COL.SOURCE).setValue(src);
        SpreadsheetApp.flush();
        r[COL.REG_AT - 1] = now; r[COL.PHONE - 1] = phone; r[COL.DRINKS - 1] = drinks; r[COL.CODE - 1] = code2; r[COL.SOURCE - 1] = src;
        mail = { rowNum: i + 2, row: r.slice() };
        return { ok: true, status: 'emailed', guest: guestOut_(r) };
      }
      var t2 = alc_(drinks) ? 2 : 0;
      data.sh.getRange(i + 2, COL.REG_AT, 1, 4).setValues([[now, phone, drinks, code2]]);
      data.sh.getRange(i + 2, COL.IN_AT, 1, 4).setValues([[now, device, t2, 'Gate, registered by HR']]);
      SpreadsheetApp.flush();
      r[COL.REG_AT - 1] = now; r[COL.PHONE - 1] = phone; r[COL.DRINKS - 1] = drinks; r[COL.CODE - 1] = code2;
      r[COL.IN_AT - 1] = now; r[COL.IN_BY - 1] = device; r[COL.TICKETS - 1] = t2;
      return { ok: true, status: 'checked_in', guest: guestOut_(r) };
    })();
  } finally {
    lock.releaseLock();
  }
  if (mail) out.sent = sendPassSafe_(mail.rowNum, mail.row);
  return out;
}

/** Totals for the live dashboard. Drink choices only ever leave as totals. */
function stats_(p) {
  staff_(p, ['hr', 'lead']);
  var data = readAll_();
  var s = {
    invited: 0, registered: 0, drinkers: 0, arrived: 0, tickets: 0, walkins: 0, pendingEmails: 0,
    byCompany: { talabat: { invited: 0, registered: 0, arrived: 0 }, Instashop: { invited: 0, registered: 0, arrived: 0 } },
    slots: [], deadline: CFG.DEADLINE, now: Date.now()
  };
  var start = new Date(CFG.EVENT_DAY + 'T15:30:00+04:00').getTime();
  var slotMs = 15 * 60 * 1000;
  for (var k = 0; k < 34; k++) s.slots.push({ t: start + k * slotMs, talabat: 0, Instashop: 0 });
  for (var i = 0; i < data.rows.length; i++) {
    var r = data.rows[i];
    if (!r[COL.EMAIL - 1] && !r[COL.NAME - 1]) continue;
    var co = company_(r);
    s.invited++; s.byCompany[co].invited++;
    if (r[COL.CODE - 1]) {
      s.registered++; s.byCompany[co].registered++;
      if (alc_(r[COL.DRINKS - 1])) s.drinkers++;
      if (!r[COL.MAILED_AT - 1] && String(r[COL.SOURCE - 1]) === 'Online') s.pendingEmails++;
      if (/^Gate/.test(String(r[COL.SOURCE - 1]))) s.walkins++;
    }
    if (r[COL.IN_AT - 1]) {
      s.arrived++; s.byCompany[co].arrived++;
      s.tickets += Number(r[COL.TICKETS - 1] || 0);
      var idx = Math.floor((toMs_(r[COL.IN_AT - 1]) - start) / slotMs);
      if (idx >= 0 && idx < s.slots.length) s.slots[idx][co]++;
    }
  }
  return { ok: true, stats: s };
}

/* ------------------------------------------------------------------ pass email */

function sendPassSafe_(rowNum, row) {
  try {
    sendPass_(row);
    var sh = sheet_();
    var count = Number(row[COL.MAILS - 1] || 0) + 1;
    sh.getRange(rowNum, COL.MAILED_AT, 1, 2).setValues([[new Date(), count]]);
    row[COL.MAILS - 1] = count;
    return true;
  } catch (err) {
    log_('email', String(row[COL.EMAIL - 1]) + ': ' + String((err && err.message) || err));
    return false;
  }
}

function sendPass_(row) {
  var props = PropertiesService.getScriptProperties();
  var to = String(row[COL.EMAIL - 1]);
  var first = first_(row);
  var mail = buildPassEmail_({
    code: String(row[COL.CODE - 1]),
    name: String(row[COL.NAME - 1]),
    first: first,
    company: company_(row),
    band: band_(company_(row)),
    drinks: alc_(row[COL.DRINKS - 1]),
    email: to
  });
  var opts = { htmlBody: mail.html, name: CFG.EVENT, inlineImages: { qr: mail.qr } };
  var from = props.getProperty('FROM_ALIAS');
  var replyTo = props.getProperty('REPLY_TO');
  if (replyTo) opts.replyTo = replyTo;
  if (from) {
    try {
      opts.from = from;
      GmailApp.sendEmail(to, mail.subject, mail.text, opts);
      return;
    } catch (err) {
      log_('email', 'Alias ' + from + ' refused, sent from the account address instead: ' + err.message);
      delete opts.from;
    }
  }
  GmailApp.sendEmail(to, mail.subject, mail.text, opts);
}

/** Time trigger: retries any pass email that failed to send. */
function retryPendingEmails() {
  var data = readAll_();
  var sent = 0;
  for (var i = 0; i < data.rows.length && sent < 40; i++) {
    var r = data.rows[i];
    var src = String(r[COL.SOURCE - 1]);
    var due = src === 'Online' || (/^Gate, registered by (usher|HR) on /.test(src) && !r[COL.IN_AT - 1]);
    if (r[COL.CODE - 1] && !r[COL.MAILED_AT - 1] && due && r[COL.EMAIL - 1]) {
      if (sendPassSafe_(i + 2, r)) sent++;
    }
  }
  return sent;
}

/* ------------------------------------------------------------------ sheet menu and setup */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('The Orange Hour')
    .addItem('Resend pass to the selected guest', 'resendSelected')
    .addItem('Show totals', 'showTotals')
    .addSeparator()
    .addItem('Set up or repair', 'setup')
    .addToUi();
}

function resendSelected() {
  var ui = SpreadsheetApp.getUi();
  var sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== CFG.GUESTS) { ui.alert('Select a guest row in the Guests tab first.'); return; }
  var rowNum = sh.getActiveRange().getRow();
  if (rowNum < 2) { ui.alert('Select a guest row first.'); return; }
  var row = sh.getRange(rowNum, 1, 1, NCOL).getValues()[0];
  if (!row[COL.CODE - 1]) { ui.alert(row[COL.NAME - 1] + ' has not registered yet, so there is no pass to send.'); return; }
  var ok = sendPassSafe_(rowNum, row);
  ui.alert(ok ? 'Pass sent to ' + row[COL.EMAIL - 1] + '.' : 'The email could not be sent. See the Log tab.');
}

function showTotals() {
  var s = stats_({ pin: PropertiesService.getScriptProperties().getProperty('PIN_LEAD') }).stats;
  SpreadsheetApp.getUi().alert(
    'Invited: ' + s.invited + '\nRegistered: ' + s.registered + ' (talabat ' + s.byCompany.talabat.registered + ', Instashop ' + s.byCompany.Instashop.registered + ')' +
    '\nDrinkers: ' + s.drinkers + '\nArrived: ' + s.arrived + '\nDrink tickets handed out: ' + s.tickets + '\nEmails waiting to send: ' + s.pendingEmails);
}

/**
 * Run once from the editor (or the sheet menu). Creates the tabs and headers, remembers this sheet,
 * creates staff PINs if missing and adds the retry trigger. Safe to run again.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : (SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create(CFG.EVENT + ': guest list'));
  ss.setSpreadsheetTimeZone(CFG.TZ);
  props.setProperty('SHEET_ID', ss.getId());
  var sh = ss.getSheetByName(CFG.GUESTS) || ss.insertSheet(CFG.GUESTS, 0);
  sh.getRange(1, 1, 1, NCOL).setValues([HEADERS]).setFontWeight('bold').setBackground('#F2E8DD');
  sh.setFrozenRows(1);
  sh.getRange('E:E').setNumberFormat('@');
  sh.getRange('G:G').setNumberFormat('@');
  sh.getRange('D:D').setNumberFormat('ddd d mmm, HH:mm');
  sh.getRange('H:H').setNumberFormat('ddd d mmm, HH:mm');
  sh.getRange('J:J').setNumberFormat('ddd d mmm, HH:mm');
  if (!ss.getSheetByName(CFG.LOG)) ss.insertSheet(CFG.LOG).appendRow(['Time', 'Type', 'Detail']);
  ['PIN_USHER', 'PIN_HR', 'PIN_LEAD'].forEach(function (k) {
    if (!props.getProperty(k)) props.setProperty(k, String(100000 + Math.floor(Math.random() * 900000)));
  });
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'retryPendingEmails'; });
  if (!has) ScriptApp.newTrigger('retryPendingEmails').timeBased().everyMinutes(5).create();
  // staff PINs and status live in their own tab, so they never need to be sent around in chat
  var st = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  st.clear();
  st.getRange(1, 1, 8, 2).setValues([
    ['Staff PINs (keep private)', ''],
    ['Ushers (gate scanner)', props.getProperty('PIN_USHER')],
    ['HR desk (scanner, walk ins, live view)', props.getProperty('PIN_HR')],
    ['Team leads (everything)', props.getProperty('PIN_LEAD')],
    ['', ''],
    ['Passes are sent from', props.getProperty('FROM_ALIAS') || Session.getEffectiveUser().getEmail()],
    ['Emails this account can still send today', MailApp.getRemainingDailyQuota()],
    ['Set up last run', new Date()]
  ]);
  st.getRange('B2:B4').setNumberFormat('@');
  st.getRange('A1').setFontWeight('bold');
  st.setColumnWidth(1, 300);
  Logger.log('Set up done. Sheet: ' + ss.getUrl());
  return 'Set up done. Sheet: ' + ss.getUrl();
}

/* ------------------------------------------------------------------ helpers */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(CFG.GUESTS);
}

function readAll_() {
  var sh = sheet_();
  var n = sh.getLastRow() - 1;
  var rows = n > 0 ? sh.getRange(2, 1, n, NCOL).getValues() : [];
  return { sh: sh, rows: rows };
}

function findBy_(rows, col, value) {
  for (var i = 0; i < rows.length; i++) {
    var v = String(rows[i][col - 1] || '').trim();
    if (col === COL.EMAIL) v = v.toLowerCase();
    if (v && v === value) return i;
  }
  return -1;
}

function guestOut_(r) {
  return {
    e: String(r[COL.EMAIL - 1] || '').trim().toLowerCase(),
    n: String(r[COL.NAME - 1] || ''),
    c: company_(r) === 'Instashop' ? 'i' : 't',
    d: r[COL.CODE - 1] ? (alc_(r[COL.DRINKS - 1]) ? 1 : 0) : null,
    k: String(r[COL.CODE - 1] || ''),
    t: toMs_(r[COL.IN_AT - 1]),
    b: String(r[COL.IN_BY - 1] || '')
  };
}

function company_(r) {
  var c = String(r[COL.COMPANY - 1] || '').toLowerCase();
  var e = String(r[COL.EMAIL - 1] || '').toLowerCase();
  return (c.indexOf('insta') >= 0 || e.indexOf('@instashop') >= 0) ? 'Instashop' : 'talabat';
}

/** True for the Alcoholic Package. Also accepts the earlier 'Yes' value. */
function alc_(v) { v = String(v || '').toLowerCase(); return v === 'yes' || v.indexOf('alcoholic') === 0; }

function band_(company) { return company === 'Instashop' ? 'fuchsia' : 'orange'; }

function first_(r) {
  var n = String(r[COL.NAME - 1] || '').trim();
  return n ? n.split(/\s+/)[0] : 'there';
}

function normEmail_(s) { return String(s || '').trim().toLowerCase().slice(0, 120); }
function validEmail_(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }

function normCode_(s) {
  var c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.indexOf('OTC') === 0) c = c.slice(3);
  if (!/^[A-Z0-9]{8}$/.test(c)) return '';
  return 'OTC-' + c.slice(0, 4) + '-' + c.slice(4);
}

function newCode_(rows) {
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var used = {};
  for (var i = 0; i < rows.length; i++) if (rows[i][COL.CODE - 1]) used[rows[i][COL.CODE - 1]] = 1;
  for (var tries = 0; tries < 50; tries++) {
    var hex = Utilities.getUuid().replace(/-/g, '');
    var s = '';
    for (var j = 0; j < 8; j++) s += abc.charAt(parseInt(hex.substr(j * 3, 3), 16) % abc.length);
    var code = 'OTC-' + s.slice(0, 4) + '-' + s.slice(4);
    if (!used[code]) return code;
  }
  throw new Error('Could not create a unique pass code');
}

function cleanPhone_(s) {
  var raw = String(s || '').trim();
  var digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return (raw.charAt(0) === '+' ? '+' : '') + digits;
}

function cleanText_(s, max) { return String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 80); }

function toMs_(v) {
  if (!v) return 0;
  if (v instanceof Date) return v.getTime();
  var t = new Date(v).getTime();
  return isNaN(t) ? 0 : t;
}

function isClosed_() { return Date.now() >= new Date(CFG.DEADLINE).getTime(); }

function staff_(p, roles) {
  var props = PropertiesService.getScriptProperties();
  var pin = String((p && p.pin) || '').trim();
  var role = null;
  if (pin) {
    if (pin === props.getProperty('PIN_LEAD')) role = 'lead';
    else if (pin === props.getProperty('PIN_HR')) role = 'hr';
    else if (pin === props.getProperty('PIN_USHER')) role = 'usher';
  }
  if (!role || roles.indexOf(role) < 0) {
    Utilities.sleep(800);
    throw { code: 'pin' };
  }
  return role;
}

function log_(type, detail) {
  try {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(CFG.LOG);
    if (sh) sh.appendRow([new Date(), type, String(detail).slice(0, 500)]);
  } catch (e) { /* never let logging break a request */ }
}
/**
 * The pass email: HTML and plain text, with the QR code drawn here as a PNG and embedded inline,
 * so it does not depend on any outside image service.
 */

function buildPassEmail_(g) {
  var site = CFG.SITE;
  var passUrl = site + '/pass/#' + g.code;
  var bandName = g.band === 'fuchsia' ? 'Fuchsia' : 'Orange';
  var bandHex = g.band === 'fuchsia' ? '#D1127A' : '#FF5A00';
  var drinksLine = g.drinks ? CFG.ALC : CFG.SOFT;
  var calUrl = site + '/calendar/';
  var SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
  var SANS = "'DM Sans',Arial,Helvetica,sans-serif";
  var INK = '#3A2C23', BODY = '#5A4637', TAN = '#9A6A4A', LINE = '#E6D6C6', CARD = '#FBF7F1', SAND = '#F2E8DD';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  var subject = 'Your pass for The Orange Hour, ' + g.first;
  var text = [
    "You're in, " + g.first + '.',
    '',
    'Your personal pass for The Orange Hour: ' + g.code,
    'Open it here: ' + passUrl,
    '',
    'Friday 11 December, 16:00 to 23:30, ' + CFG.VENUE + ', Dubai.',
    'Map: ' + CFG.MAP,
    'Add to Calendar: ' + calUrl,
    'Show the QR code at the arch, with your screen brightness up.',
    '',
    g.name + ', ' + g.company + ', ' + bandName.toLowerCase() + ' wristband',
    'Drinks: ' + drinksLine + '.',
    '',
    'This pass is personal and lets one person in.',
    'See you on the sand,',
    'The People team'
  ].join('\n');

  var row = function (label, value) {
    return '<tr><td style="padding:10px 0;border-top:1px solid ' + LINE + ';font-family:' + SANS + ';font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:' + TAN + ';width:110px" valign="top">' + label + '</td>' +
      '<td style="padding:10px 0;border-top:1px solid ' + LINE + ';font-family:' + SANS + ';font-size:15px;line-height:1.5;color:' + INK + '">' + value + '</td></tr>';
  };

  var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + esc(subject) + '</title></head>' +
    '<body style="margin:0;padding:0;background:' + SAND + '">' +
    '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Your QR pass for Friday 11 December at ' + esc(CFG.VENUE) + '. Show it at the arch.</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + SAND + '" style="background:' + SAND + '"><tr><td align="center" style="padding:24px 12px 32px">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:560px;max-width:100%">' +

    '<tr><td align="center" bgcolor="#F7EADF" style="background:#F7EADF;border-radius:18px 18px 0 0;padding:30px 24px 22px">' +
    '<p style="margin:0 0 6px;font-family:' + SANS + ';font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:' + TAN + '">talabat &times; Instashop &nbsp;&middot;&nbsp; year end party</p>' +
    '<p style="margin:0;font-family:' + SERIF + ';font-size:44px;font-style:italic;line-height:1.05;color:' + INK + '">The Orange Hour</p>' +
    '</td></tr>' +

    '<tr><td align="center" bgcolor="' + CARD + '" style="background:' + CARD + ';padding:30px 28px 8px">' +
    '<p style="margin:0 0 4px;font-family:' + SERIF + ';font-size:32px;line-height:1.15;color:' + INK + '">You&rsquo;re in, ' + esc(g.first) + '.</p>' +
    '<p style="margin:0 0 22px;font-family:' + SANS + ';font-size:15px;line-height:1.6;color:' + BODY + '">Show this code at the arch on Friday, screen brightness up.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid ' + LINE + ';border-radius:16px;padding:14px">' +
    '<img src="cid:qr" width="220" height="220" alt="Your QR pass ' + g.code + '" style="display:block;width:220px;height:220px">' +
    '</td></tr></table>' +
    '<p style="margin:12px 0 0;font-family:' + SANS + ';font-size:15px;font-weight:700;letter-spacing:3px;color:' + INK + '">' + g.code + '</p>' +
    '</td></tr>' +

    '<tr><td bgcolor="' + CARD + '" style="background:' + CARD + ';padding:22px 36px 6px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
    row('Guest', esc(g.name) + '<br><span style="color:' + BODY + '">' + esc(g.company) + '</span>') +
    row('Wristband', '<span style="display:inline-block;width:12px;height:12px;border-radius:6px;background:' + bandHex + ';vertical-align:-1px"></span>&nbsp; ' + bandName) +
    row('Drinks', drinksLine) +
    row('When', 'Friday 11 December, 16:00 to 23:30') +
    row('Where', '<a href="' + CFG.MAP + '" target="_blank" style="color:' + INK + ';text-decoration:underline">' + esc(CFG.VENUE) + '</a>, Dubai') +
    '</table></td></tr>' +

    '<tr><td align="center" bgcolor="' + CARD + '" style="background:' + CARD + ';padding:22px 28px 6px">' +
    '<a href="' + passUrl + '" target="_blank" style="display:inline-block;background:' + INK + ';color:#FBF5EE;font-family:' + SANS + ';font-size:16px;font-weight:700;line-height:50px;height:50px;padding:0 40px;border-radius:25px;text-decoration:none">Open my pass</a>' +
    '<p style="margin:12px 0 0;font-family:' + SANS + ';font-size:13px;line-height:1.5;color:' + TAN + '">Opens a full screen version, handy at the gate.</p>' +
    '<p style="margin:16px 0 0"><a href="' + calUrl + '" target="_blank" style="display:inline-block;background:' + CARD + ';color:' + INK + ';border:1.5px solid ' + INK + ';font-family:' + SANS + ';font-size:15px;font-weight:700;line-height:44px;height:44px;padding:0 30px;border-radius:24px;text-decoration:none">Add to Calendar</a></p>' +
    '</td></tr>' +

    '<tr><td bgcolor="' + CARD + '" style="background:' + CARD + ';border-radius:0 0 18px 18px;padding:24px 36px 32px">' +
    '<p style="margin:0 0 16px;padding-top:18px;border-top:1px solid ' + LINE + ';font-family:' + SANS + ';font-size:13px;line-height:1.6;color:' + TAN + '">This pass is personal and lets one person in. Keep this email, or screenshot the code.</p>' +
    '<p style="margin:0;font-family:' + SANS + ';font-size:15px;color:' + BODY + '">See you on the sand,</p>' +
    '<p style="margin:2px 0 0;font-family:' + SERIF + ';font-size:22px;font-style:italic;color:' + INK + '">The People team</p>' +
    '</td></tr>' +

    '<tr><td align="center" style="padding:18px 20px 0;font-family:' + SANS + ';font-size:12px;line-height:1.6;color:' + TAN + '">Lost this email? Get it again at <a href="' + site + '" style="color:' + INK + '">' + site.replace('https://', '') + '</a></td></tr>' +
    '</table></td></tr></table></body></html>';

  return { subject: subject, text: text, html: html, qr: qrPngBlob_(g.code, 8, 'qr.png') };
}

/* ------------------------------------------------------------------ QR to PNG */

/** Draws a QR code as a 1-bit PNG. scale = pixels per module, with a 4 module quiet zone. */
function qrPngBlob_(text, scale, filename) {
  var bytes = qrPngBytes_(text, scale);
  var signed = bytes.map(function (b) { return b > 127 ? b - 256 : b; });
  return Utilities.newBlob(signed, 'image/png', filename || 'qr.png');
}

function qrPngBytes_(text, scale) {
  var qr = qrcode(0, 'M');
  qr.addData(text, 'Alphanumeric');
  qr.make();
  var count = qr.getModuleCount();
  var quiet = 4;
  var size = (count + quiet * 2) * scale;
  var rowBytes = Math.ceil(size / 8);
  var raw = [];
  for (var y = 0; y < size; y++) {
    raw.push(0); // filter: none
    var my = Math.floor(y / scale) - quiet;
    for (var bx = 0; bx < rowBytes; bx++) {
      var byte = 0;
      for (var bit = 0; bit < 8; bit++) {
        var x = bx * 8 + bit;
        var mx = Math.floor(x / scale) - quiet;
        var dark = x < size && mx >= 0 && my >= 0 && mx < count && my < count && qr.isDark(my, mx);
        // 1-bit greyscale: 1 = white, 0 = black
        if (!dark) byte |= (0x80 >> bit);
      }
      raw.push(byte);
    }
  }
  return pngEncode1bit_(size, size, raw);
}

function pngEncode1bit_(w, h, raw) {
  var out = [137, 80, 78, 71, 13, 10, 26, 10];
  var ihdr = u32_(w).concat(u32_(h), [1, 0, 0, 0, 0]); // bit depth 1, greyscale
  pngChunk_(out, 'IHDR', ihdr);
  pngChunk_(out, 'IDAT', zlibStored_(raw));
  pngChunk_(out, 'IEND', []);
  return out;
}

function zlibStored_(data) {
  var out = [0x78, 0x01];
  var pos = 0;
  while (pos < data.length || pos === 0) {
    var len = Math.min(65535, data.length - pos);
    var last = pos + len >= data.length ? 1 : 0;
    out.push(last, len & 255, (len >> 8) & 255, (~len) & 255, ((~len) >> 8) & 255);
    for (var i = 0; i < len; i++) out.push(data[pos + i]);
    pos += len;
    if (len === 0) break;
  }
  var a = 1, b = 0;
  for (var j = 0; j < data.length; j++) { a = (a + data[j]) % 65521; b = (b + a) % 65521; }
  return out.concat(u32_(((b << 16) | a) >>> 0));
}

function pngChunk_(out, type, data) {
  var t = [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)];
  var body = t.concat(data);
  Array.prototype.push.apply(out, u32_(data.length));
  Array.prototype.push.apply(out, body);
  Array.prototype.push.apply(out, u32_(crc32_(body)));
}

var CRC_TABLE_ = null;
function crc32_(bytes) {
  if (!CRC_TABLE_) {
    CRC_TABLE_ = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      CRC_TABLE_[n] = c >>> 0;
    }
  }
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE_[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function u32_(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
