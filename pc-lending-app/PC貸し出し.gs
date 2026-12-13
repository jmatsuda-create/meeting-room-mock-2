
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('共用ノートPCの貸し出し');
}

function loginBorrower(userId) {
  const context = borrower_(userId);
  return { name: context.employee.name };
}

function listLoanDevices(userId) {
  const context = borrower_(userId);
  const tables = loanTables_(context.book);
  const { today, latest } = dateLimits_();

  const busy = new Set(
    tables.lendings.rows.filter(isOpen_)
      .flatMap(row =>
        matchingLendingDevices_(tables.devices, row)
          .map(device => device.id)
      )
  );

  const devices = tables.devices.rows
    .filter(row =>
      row.status === 'AVAILABLE' &&
      (!context.deviceType || row.devices_type === context.deviceType) &&
      row.asset_no &&
      !busy.has(row.id)
    )
    .map(row => ({
      assetNo: row.asset_no,
      model: row.model_name
    }));

  return { devices, today, latest };
}

function previewLending(request) {
  const context = borrower_(request.userId);
  const input = validateLoan_(request);
  const tables = loanTables_(context.book);
  const device = eligibleDevice_(context, tables, input);

  return {
    ...input,
    userId: context.id,
    model: device.model_name,
    requestId: Utilities.getUuid()
  };
}

function lendDevices(assetNo, userId, dueDate, purpose) {
  const request = typeof assetNo === 'object' && assetNo !== null
    ? assetNo
    : {
        assetNo,
        userId,
        dueDate,
        purpose,
        requestId: Utilities.getUuid()
      };

  try {
    return logResult_('lendDevices', confirmLending_(request));
  } catch (error) {
    return logResult_('lendDevices', failure_(error));
  }
}

function failure_(error) {
  return {
    ok: false,
    message: error?.message || UPDATE_UNKNOWN_
  };
}

function confirmLending_(request) {
  const context = borrower_(request.userId);

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(request.requestId || '')) {
    throw new Error('確認画面からお申し込みください。');
  }

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(10000)) {
    throw new Error(UPDATE_FAILED_);
  }

  try {
    const tables = loanTables_(context.book);
    const existing = existingLoan_(context, tables, request);

    if (existing) return existing;

    const now = new Date();
    const input = validateLoan_(request, now);
    const device = eligibleDevice_(context, tables, input, now);

    saveLoan_(context, tables, device, input, request.requestId, now);

    return completion_(device.asset_no, input.dueDate);

  } finally {
    lock.releaseLock();
  }
}

// 通信障害後の貸出結果確認
function checkLendingResult(request) {
  const context = borrower_(request.userId);
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(10000)) {
    throw new Error('処理中です。少し待ってから貸出結果を確認してください。');
  }

  try {
    return existingLoan_(
      context,
      loanTables_(context.book),
      request
    );
  } finally {
    lock.releaseLock();
  }
}

function existingLoan_(context, tables, request) {
  const existing = tables.lendings.rows.find(row =>
    request.requestId &&
    (
      row.request_id === request.requestId ||
      (!row.request_id && row.id === request.requestId)
    )
  );

  if (existing) {
    const device = lendingDevice_(tables.devices, existing);
    const dueDate = sheetDate_(existing.due_date, context.book);

    if (
      existing.user_id !== context.id ||
      !device ||
      device.asset_no !== request.assetNo ||
      dueDate !== request.dueDate ||
      existing.purpose !== String(request.purpose || '').trim()
    ) {
      throw new Error('申請内容を確認できません。情報システム部へお問い合わせください。');
    }

    return completion_(device.asset_no, dueDate);
  }

  return null;
}

function borrower_(userId, denial = 'ご自身のアカウントでお申し込みください。') {
  const id = String(userId ?? '').trim();

  if (!id) throw new Error(denial);

  const settings = PropertiesService.getScriptProperties();
  const sheetId = settings.getProperty('SPREADSHEET_ID');
  const deviceType = settings.getProperty('LOAN_DEVICE_TYPE');

  if (!sheetId) {
    throw new Error('貸出システムの設定を情報システム部へお問い合わせください。');
  }

  const book = SpreadsheetApp.openById(sheetId);
  const employee = employee_(book, id);

  return { id, deviceType, book, employee };
}

function table_(book, name, required, optional = []) {
  const sheet = book.getSheetByName(name);

  if (!sheet) {
    throw new Error(name + ' シートが見つかりません。');
  }

  const values = sheet.getDataRange().getValues();

  const ids = sheet.getRange(
    1, 1, values.length, values[0].length
  ).getDisplayValues();

  const columns = {};

  for (const field of required) {
    const index = values[0].indexOf(field);

    if (index < 0 || index !== values[0].lastIndexOf(field)) {
      throw new Error(name + ' シートの見出し「' + field + '」を確認してください。');
    }

    columns[field] = index;
  }

  for (const field of optional) {
    const index = values[0].indexOf(field);

    if (index < 0) continue;

    if (index !== values[0].lastIndexOf(field)) {
      throw new Error(name + ' シートの見出し「' + field + '」を確認してください。');
    }

    columns[field] = index;
  }

  const idNotes = name === 'lendings'
    ? sheet.getRange(1, columns.id + 1, values.length, 1).getNotes()
    : null;

  const rows = values.slice(1).flatMap((raw, index) => {
    const id = ids[index + 1][columns.id];

    if (!id) return [];

    const row = { raw, sheetRow: index + 2 };

    for (const field of Object.keys(columns)) {
      row[field] = ['id', 'devices_id', 'user_id', 'asset_no'].includes(field)
        ? ids[index + 1][columns[field]]
        : raw[columns[field]];
    }

    if (idNotes) {
      const match = String(idNotes[index + 1]?.[0] || '')
        .match(/(?:^|\n)PC_LOAN_REQUEST_ID: ([0-9a-f-]{36})(?:\n|$)/i);

      if (match) row.request_id = match[1];
    }

    return [row];
  });

  return { sheet, columns, rows };
}

function loanTables_(book) {
  return {
    devices: table_(book, 'devices', [
      'id',
      'asset_no',
      'model_name',
      'devices_type',
      'status'
    ]),

    lendings: table_(book, 'lendings', [
      'id',
      'devices_id',
      'user_id',
      'lent_at',
      'due_date',
      'returned_at',
      'purpose'
    ], ['request_id'])
  };
}

function matchingLendingDevices_(devices, loan) {
  const legacy = !loan.request_id &&
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(loan.id);

  const primary = legacy ? 'id' : 'asset_no';
  const fallback = legacy ? 'asset_no' : 'id';

  const matches = devices.rows.filter(
    device => device[primary] === loan.devices_id
  );

  return matches.length
    ? matches
    : devices.rows.filter(device => device[fallback] === loan.devices_id);
}

function lendingDevice_(devices, loan) {
  return matchingLendingDevices_(devices, loan)[0];
}

function employee_(book, userId) {
  const { rows } = table_(book, 'employees', [
    'id',
    'name',
    'employment_status'
  ]);

  const matches = rows.filter(row => row.id === userId);

  if (matches.length !== 1) {
    throw new Error('社員情報を確認できません。情報システム部へお問い合わせください。');
  }

  return matches[0];
}

function activeEmployee_(book, userId) {
  const employee = employee_(book, userId);

  if (employee?.employment_status === 'ACTIVE') {
    return employee;
  }

  if (employee?.employment_status === 'LEAVE') {
    throw new Error('休職中はPCを借りられません。');
  }

  if (employee?.employment_status === 'RETIRED') {
    throw new Error('退職済みのためPCを借りられません。');
  }

  throw new Error('社員情報を確認できません。情報システム部へお問い合わせください。');
}

function dateLimits_(now = new Date()) {
  const today = Utilities.formatDate(
    now,
    'Asia/Tokyo',
    'yyyy-MM-dd'
  );

  const latest = new Date(
    Date.parse(today) + 30 * 86400000
  ).toISOString().slice(0, 10);

  return { today, latest };
}

function validateLoan_(request, now) {
  const { assetNo, dueDate } = request;
  const purpose = String(request.purpose ?? '').trim();

  if (!assetNo || !dueDate || !purpose) {
    throw new Error('未入力の項目を確認してください。');
  }

  const parsed = new Date(dueDate);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
    isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dueDate
  ) {
    throw new Error('有効な返却予定日を入力してください。');
  }

  const { today, latest } = dateLimits_(now);

  if (dueDate < today) {
    throw new Error('返却予定日は本日以降を指定してください。');
  }

  if (dueDate > latest) {
    throw new Error('返却予定日は本日から30日後までを指定してください。');
  }

  if (Array.from(purpose).length > 100) {
    throw new Error('利用目的は100文字以内で入力してください。');
  }

  return { assetNo, dueDate, purpose };
}

function isOpen_(row) {
  return row.returned_at === '';
}

function sheetDate_(value, book) {
  if (value instanceof Date) {
    return Utilities.formatDate(
      value,
      book.getSpreadsheetTimeZone(),
      'yyyy-MM-dd'
    );
  }

  const parts = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/
  .exec(String(value).trim());

  return parts
    ? [
        parts[1],
        parts[2].padStart(2, '0'),
        parts[3].padStart(2, '0')
      ].join('-')
    : '';
}

function eligibleDevice_(context, tables, input, now) {
  activeEmployee_(context.book, context.id);

  const open = tables.lendings.rows.filter(isOpen_);
  const { today } = dateLimits_(now);
  const mine = open.filter(row => row.user_id === context.id);

  if (mine.some(row => {
    const dueDate = sheetDate_(row.due_date, context.book);
    return dueDate && dueDate < today;
  })) {
    throw new Error('返却期限を過ぎたPCがあります。返却画面から先に返却してください。');
  }

  if (mine.length) {
    throw new Error('貸出中のPCがあります。返却後にお申し込みください。');
  }

  const matches = tables.devices.rows.filter(
    row => row.asset_no === input.assetNo
  );

  const [device] = matches;

  if (
    !device ||
    (context.deviceType && device.devices_type !== context.deviceType)
  ) {
    throw new Error('指定されたPCが見つかりません。選び直してください。');
  }

  const unavailable = {
    LENT: 'このPCは貸出中です。別のPCを選んでください。',
    REPAIR: 'このPCは修理中です。別のPCを選んでください。',
    DISPOSED: 'このPCは廃棄済みです。別のPCを選んでください。'
  };

  if (Object.prototype.hasOwnProperty.call(unavailable, device.status)) {
    throw new Error(unavailable[device.status]);
  }

  if (
    matches.length !== 1 ||
    tables.devices.rows.filter(row => row.id === device.id).length !== 1 ||
    device.status !== 'AVAILABLE' ||
    open.some(row =>
      matchingLendingDevices_(tables.devices, row)
        .some(item => item.id === device.id)
    )
  ) {
    throw new Error('端末の状態を確認できません。情報システム部へお問い合わせください。');
  }

  return device;
}

function saveLoan_(context, tables, device, input, requestId, now) {
  const { lendings, devices } = tables;

  const localTimestamp = Utilities.formatDate(
    now,
    context.book.getSpreadsheetTimeZone(),
    "yyyy-MM-dd'T'HH:mm:ss"
  );

  const serial = timestamp =>
    Date.parse(timestamp + 'Z') / 86400000 + 25569;

  const stringCell = stringValue => ({
    userEnteredValue: { stringValue }
  });

  const dateCell = (numberValue, type, pattern) => ({
    userEnteredValue: { numberValue },
    userEnteredFormat: {
      numberFormat: { type, pattern }
    }
  });

  const cells = Array.from({
    length: Math.max(...Object.values(lendings.columns)) + 1
  }, () => ({}));

  const nextId = lendings.rows.reduce((max, row) => {
    const id = Number(row.id);
    return Number.isSafeInteger(id) && id > max ? id : max;
  }, 0) + 1;

  if (!Number.isSafeInteger(nextId)) {
    throw new Error('貸出IDが上限に達しました。');
  }

  const fields = {
    id: {
      userEnteredValue: { numberValue: nextId },
      note: 'PC_LOAN_REQUEST_ID: ' + requestId
    },

    devices_id: stringCell(device.asset_no),
    user_id: stringCell(context.id),

    lent_at: dateCell(
      serial(localTimestamp),
      'DATE_TIME',
      'yyyy/mm/dd hh:mm:ss'
    ),

    due_date: dateCell(
      serial(input.dueDate + 'T00:00:00'),
      'DATE',
      'yyyy/mm/dd'
    ),

    purpose: stringCell(input.purpose)
  };

  for (const [field, cell] of Object.entries(fields)) {
    cells[lendings.columns[field]] = cell;
  }

  // 貸出台帳と端末マスタを一括更新
  applyUpdate_(context.book, [
    {
      appendCells: {
        sheetId: lendings.sheet.getSheetId(),
        rows: [{ values: cells }],
        fields: 'userEnteredValue,userEnteredFormat.numberFormat,note'
      }
    },
    {
      updateCells: {
        start: {
          sheetId: devices.sheet.getSheetId(),
          rowIndex: device.sheetRow - 1,
          columnIndex: devices.columns.status
        },
        rows: [{
          values: [stringCell('LENT')]
        }],
        fields: 'userEnteredValue'
      }
    }
  ]);
}

function completion_(assetNo, dueDate) {
  return {
    ok: true,
    message: assetNo +
      'を貸し出しました。返却予定日は ' +
      dueDate.replace(/-/g, '/') +
      ' です。'
  };
}

const RETURN_FORBIDDEN_ = 'この返却を操作する権限がありません。';
const UPDATE_FAILED_ = '処理を完了できませんでした。もう一度お試しください。';
const UPDATE_UNKNOWN_ = '処理結果を確認できません。情報システム部へお問い合わせください。';

function listReturns(userId) {
  const context = borrower_(userId, RETURN_FORBIDDEN_);
  const tables = loanTables_(context.book);
  const { today } = dateLimits_();

  return tables.lendings.rows
    .filter(row => row.user_id === context.id && isOpen_(row))
    .map(row => {
      const device = lendingDevice_(tables.devices, row);
      const dueDate = sheetDate_(row.due_date, context.book);

      return {
        id: row.id,
        assetNo: device?.asset_no || row.devices_id,
        model: device?.model_name || '',
        overdue: Boolean(dueDate && dueDate < today)
      };
    });
}

function returnDevices(request) {
  try {
    return logResult_('returnDevices', confirmReturn_(request));
  } catch (error) {
    return logResult_('returnDevices', failure_(error));
  }
}

// 通信障害後の返却結果確認
function checkReturnResult(request) {
  const context = borrower_(request?.userId, RETURN_FORBIDDEN_);
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(10000)) {
    throw new Error('処理中です。少し待ってから返却結果を確認してください。');
  }

  try {
    const tables = loanTables_(context.book);

    const matches = tables.lendings.rows.filter(
      row => row.id === String(request.lendingId ?? '')
    );

    if (
      matches.length !== 1 ||
      matches[0].user_id !== context.id
    ) {
      throw new Error(RETURN_FORBIDDEN_);
    }

    const loan = matches[0];

    if (isOpen_(loan)) return null;

    const devices = matchingLendingDevices_(
      tables.devices,
      loan
    );

    if (devices.length !== 1) {
      throw new Error('端末の状態を確認できません。情報システム部へお問い合わせください。');
    }

    return {
      ok: true,
      message: devices[0].asset_no + ' を返却しました。'
    };

  } finally {
    lock.releaseLock();
  }
}

function confirmReturn_(request) {
  const context = borrower_(request?.userId, RETURN_FORBIDDEN_);
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(10000)) {
    throw new Error(UPDATE_FAILED_);
  }

  try {
    const tables = loanTables_(context.book);

    const loan = tables.lendings.rows.find(
      row => row.id === request.lendingId
    );

    if (loan && loan.user_id !== context.id) {
      throw new Error(RETURN_FORBIDDEN_);
    }

    if (!loan || !isOpen_(loan)) {
      throw new Error('このPCに、あなたの未返却の貸出記録がありません。');
    }

    const matches = matchingLendingDevices_(tables.devices, loan);
    const [device] = matches;

    const open = tables.lendings.rows.filter(
      row => isOpen_(row) &&
        matchingLendingDevices_(tables.devices, row)
          .some(item => item.id === device?.id)
    );

    if (
      matches.length !== 1 ||
      device.status !== 'LENT' ||
      open.length !== 1
    ) {
      throw new Error('端末の状態を確認できません。情報システム部へお問い合わせください。');
    }

    const localTime = Utilities.formatDate(
      new Date(),
      context.book.getSpreadsheetTimeZone(),
      "yyyy-MM-dd'T'HH:mm:ss"
    );

    const returnedAt = {
      userEnteredValue: {
        numberValue: Date.parse(localTime + 'Z') / 86400000 + 25569
      },
      userEnteredFormat: {
        numberFormat: {
          type: 'DATE_TIME',
          pattern: 'yyyy/mm/dd hh:mm:ss'
        }
      }
    };

    applyUpdate_(context.book, [
      updateCell_(
        tables.lendings,
        loan,
        'returned_at',
        returnedAt,
        'userEnteredValue,userEnteredFormat.numberFormat'
      ),

      updateCell_(
        tables.devices,
        device,
        'status',
        {
          userEnteredValue: {
            stringValue: 'AVAILABLE'
          }
        },
        'userEnteredValue'
      )
    ]);

    return {
      ok: true,
      message: device.asset_no + ' を返却しました。'
    };

  } finally {
    lock.releaseLock();
  }
}

function updateCell_(table, row, column, cell, fields) {
  return {
    updateCells: {
      start: {
        sheetId: table.sheet.getSheetId(),
        rowIndex: row.sheetRow - 1,
        columnIndex: table.columns[column]
      },
      rows: [{ values: [cell] }],
      fields
    }
  };
}

// 本体用の一括更新処理
function applyUpdate_(book, requests) {
  if (typeof Sheets === 'undefined') {
    throw new Error(UPDATE_FAILED_);
  }

  try {
    Sheets.Spreadsheets.batchUpdate(
      { requests },
      book.getId()
    );
  } catch (error) {
    throw new Error(UPDATE_UNKNOWN_);
  }
}

function logResult_(operation, result) {
  if (result.ok) {
    console.info('[' + operation + '] 成功');
  } else {
    const status = result.message === UPDATE_UNKNOWN_
      ? '結果不明'
      : '失敗';

    console.warn('[' + operation + '] ' + status);
  }

  return result;
}