/**
 * 管理者による代理キャンセル
 *
 * reservationId：キャンセルする予約ID
 * executorId   ：実行者の社員ID
 * reason       ：キャンセル理由
 *
 * 成功時：
 * ・reservationsのstatusをCANCELEDに変更
 * ・cancellationsに記録を1行追加
 *
 * 失敗時：
 * ・シートを書き換えずにエラーメッセージを返す
 */
function cancelByAdmin(reservationId, executorId, reason) {
  // 同じスクリプトの処理が同時に書き込まないようにする
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // ----------------------------------------
    // ① 予約IDの指定・予約の存在を確認
    // ----------------------------------------
    if (isMissingId_(reservationId)) {
      return {
        ok: false,
        message: '対象の予約が見つかりません。'
      };
    }

    const reservationsSheet = requireSheet_(ss, 'reservations');
    const reservations = reservationsSheet.getDataRange().getValues();

    // 配列の0行目は見出しなので、1行目以降を検索する
    const reservationIndex = reservations.findIndex(
      function (row, index) {
        return (
          index > 0 &&
          !isMissingId_(row[0]) &&
          Number(row[0]) === Number(reservationId)
        );
      }
    );

    if (reservationIndex === -1) {
      return {
        ok: false,
        message: '対象の予約が見つかりません。'
      };
    }

    // ----------------------------------------
    // ② 実行者のroleがADMINか確認
    // ----------------------------------------
    const usersSheet = requireSheet_(ss, 'users');
    const users = usersSheet.getDataRange().getValues();

    const executor = users.slice(1).find(function (row) {
      return (
        !isMissingId_(executorId) &&
        !isMissingId_(row[0]) &&
        Number(row[0]) === Number(executorId)
      );
    });

    // usersのD列（配列では[3]）がrole
    if (!executor || executor[3] !== 'ADMIN') {
      return {
        ok: false,
        message: '代理キャンセルの権限がありません。'
      };
    }

    // ----------------------------------------
    // ③ 理由の前後の空白を除去し、未入力を確認
    // ----------------------------------------
    const trimmedReason =
      reason === null || reason === undefined
        ? ''
        : String(reason).trim();

    if (trimmedReason === '') {
      return {
        ok: false,
        message: '代理キャンセルの理由を入力してください。'
      };
    }

    // ----------------------------------------
    // ④ 理由が200文字以内か確認
    // ----------------------------------------
    if (Array.from(trimmedReason).length > 200) {
      return {
        ok: false,
        message: '理由は200文字以内で入力してください。'
      };
    }

    // ----------------------------------------
    // ⑤ 予約の状態がBOOKEDか確認
    // ----------------------------------------
    const reservation = reservations[reservationIndex];

    // reservationsのF列（配列では[5]）がstatus
    if (reservation[5] !== 'BOOKED') {
      return {
        ok: false,
        message: 'この予約はキャンセルできる状態ではありません。'
      };
    }

    // ----------------------------------------
    // ⑥ すべて通過したので保存する
    // ----------------------------------------
    const cancellationsSheet = requireSheet_(ss, 'cancellations');
    const records = cancellationsSheet.getDataRange().getValues();

    // キャンセル記録IDを「既存の最大ID＋1」で採番する
    let maxId = 0;

    for (let i = 1; i < records.length; i++) {
      const id = Number(records[i][0]);

      if (Number.isFinite(id) && id > maxId) {
        maxId = id;
      }
    }

    const cancellationId = maxId + 1;
    const canceledAt = new Date();

    // 配列は0始まり、シートの行番号は1始まり
    const reservationRow = reservationIndex + 1;

    // 予約のF列をCANCELEDに変更する
    reservationsSheet
      .getRange(reservationRow, 6)
      .setValue('CANCELED');

    // 「=」で始まる理由も数式ではなく文字として保存する
    const reasonForSheet = trimmedReason.startsWith('=')
      ? "'" + trimmedReason
      : trimmedReason;

    // キャンセル記録を末尾に1行追加する
    cancellationsSheet.appendRow([
      cancellationId,         // A列：キャンセル記録ID
      Number(reservation[0]),  // B列：予約ID
      Number(executor[0]),     // C列：実行者の社員ID
      canceledAt,             // D列：実行日時
      true,                   // E列：代理キャンセルか
      reasonForSheet          // F列：キャンセル理由
    ]);

    // 保留中の書き込みを反映する
    SpreadsheetApp.flush();

    return {
      ok: true,
      message: 'キャンセルしました。'
    };

  } finally {
    // 処理が終了したらロックを解除する
    lock.releaseLock();
  }
}


/**
 * 動作確認用の関数
 *
 * 実行ボタンでは、この関数を選んでください。
 * 下の3つの値を、テストケースに合わせて変更します。
 */
function runCancelByAdmin() {
  const reservationId = 4;
  const executorId = 3;
  const reason = 'あ'.repeat(200);

  console.log('【入力】');
  console.log('予約ID：' + reservationId);
  console.log('実行者ID：' + executorId);
  console.log('理由：' + JSON.stringify(reason));

  console.log('【処理開始】');
  console.log(
    '予約の存在 → 管理者権限 → 理由の入力 → ' +
    '理由の文字数 → 予約状態の順に確認します。'
  );

  // キャンセル処理から返ってきた結果を受け取る
  const result = cancelByAdmin(
    reservationId,
    executorId,
    reason
  );

  console.log('【処理結果】');
  console.log('成功したか：' + result.ok);
  console.log('返されたメッセージ：' + result.message);

  if (result.ok) {
    console.log(
      'reservationsの対象予約をCANCELEDに変更しました。'
    );
    console.log(
      'cancellationsにキャンセル記録を1行追加しました。'
    );
  } else {
    console.log(
      '入力の確認で終了しました。シートのデータは変更していません。'
    );
  }

  return result;
}


/**
 * IDが未指定かを確認する補助関数
 */
function isMissingId_(value) {
  return (
    value === null ||
    value === undefined ||
    String(value).trim() === ''
  );
}


/**
 * 必要なシートを取得する補助関数
 *
 * シートがないなどの準備上の問題は、
 * 予約の判定エラーとは区別して例外を出す。
 */
function requireSheet_(ss, sheetName) {
  if (!ss) {
    throw new Error(
      '対象のスプレッドシートからApps Scriptを開いてください。'
    );
  }

  const sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    throw new Error(
      '「' + sheetName + '」シートが見つかりません。'
    );
  }

  return sheet;
}
