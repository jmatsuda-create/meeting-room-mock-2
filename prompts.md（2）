以下の要件を満たす関数lendDevicesを作成して\
Google Apps Script と Java Scriptを使って\
社員が社内の共用ノートPCを一時的に借りるコードを作成したい\
スプレッドシートの構成は以下のようである\
devices\
id（主キー）\
asset_no（資産番号）\
model_name（機種名）\
devices_type（端末タイプ）\
status（状況）\
purchased_at（購入日）\
lendings\
id（主キー）\
devices_id（端末ID）\
user_id（借用者ID）\
lent_at（貸し出し日時)

due_date（返却予定日）

returned_at（返却日時）（未返却は空）

purpose（利用目的）

employees

id（借用者ID）

name（氏名）

department（部署名）

employment_status（社員状況）

正常系の画面フローを以下に示す

貸し出し画面で借用者IDを入力してログインし、ログイン後画面には名前が表示されるようにして

貸し出し真性画面では機種を選び、返却予定日と利用目的を入力して「貸し出しする」ボタンを押す

確認画面で入力内容が見えるようにして「確定」ボタンを押す

貸し出し完了画面で例えば
```
「PC-0003を貸し出しました。返却予定日は 2026/10/05 です。」のように表示して

```
以下の要件を満たす関数lendDevicesを作成して\
Google Apps Script と Java Scriptを使って\
社員が社内の共用ノートPCを一時的に借りるコードを作成したい\
スプレッドシートの構成は以下のようである\
devices\
id（主キー）\
asset_no（資産番号）\
model_name（機種名）\
devices_type（端末タイプ）\
status（状況）\
purchased_at（購入日）\
lendings\
id（主キー）\
devices_id（端末ID）\
user_id（借用者ID）\
lent_at（貸し出し日時)



due_date（返却予定日）



returned_at（返却日時）（未返却は空）



purpose（利用目的）



employees



id（借用者ID）



name（氏名）



department（部署名）



employment_status（社員状況）



正常系の画面フローを以下に示す



貸し出し画面で借用者IDを入力してログインし、ログイン後画面には名前が表示されるようにして



貸し出し真性画面では機種を選び、返却予定日と利用目的を入力して「貸し出しする」ボタンを押す



確認画面で入力内容が見えるようにして「確定」ボタンを押す



貸し出し完了画面で例えば
```
「PC-0003を貸し出しました。返却予定日は 2026/10/05 です。」のように表示して
```

返却画面では借りている端末を選んで「返却する」ボタンを押す

返却完了画面では例えば
```
「PC-0003 を返却しました。」
のように表示して
```

ログイン後の画面から貸し出しと返却を選べるレイアウトにして。選んだ方の画面に移動するようにして

正常系の処理内容を以下のようにする

貸し出し処理

1.lendingsに新規レコードを記録する（lent_at＝現在日時、returned＝空）

2.devices.statusをLENTに更新する

3.貸し出し完了画面を表示する

返却処理

1.lendingのreturned_atに現在日時を更新する

2.devicesのstatusをAVAILABLEに更新する

3.返却完了画面を表示する

正常系の入力項目は

機種をプルダウン選択で

返却予定日を日付入力で

利用目的をテキスト入力で

資産番号、借用者の社員ID、返却予定日、利用目的を受け取り、成功時は{ ok: true, message: '...' }で、失敗時は{ ok: false, message: '（エラーメッセージ）' }で返して

エラーメッセージはgoogle driveのエラーメッセージ一覧に従った対応させてhttps://docs.google.com/spreadsheets/d/1giobW3pct0ic2234SeWITPhvnlEdI_G7w4prG_ggBgs/edit?gid=0#gid=0

バリデーションの定義は以下のスプレッドシートに従って

https://docs.google.com/spreadsheets/d/1TzT12QUxvkA7Ta6v1eGIXehaxAvdRddXi95tBQSgtpU/edit?gid=0#gid=0

業務ルールは以下のスプレッドシートに以下に従って作って

https://docs.google.com/spreadsheets/d/1bVRffuXULgTyit5uNVJrIZ3jvOR4wEISO5OqB79JYwA/edit?gid=0#gid=0

状態の遷移表は以下のスプレッドシートに従って

https://docs.google.com/spreadsheets/d/1IQgH4a9l-h5z-8be9PvxWK0YUWB6LhdraAgf_Q1Zl-4/edit?gid=0#gid=0


実行ログにも表示できるようにして、GASコードを書き直して

構文エラー: SyntaxError: Unexpected end of input 行: 96 ファイル: コード.gs

Index.htmlのコードを作成して

1011、1024などのemployeesのスプレッドシートにある社員IDで入力しましたがログインできません

構文エラー: SyntaxError: Unexpected end of input 行: 96 ファイル: コード.gs

employeesの社員番号と氏名が一致するようにログインできるようにして
ログインできるのはemployeesスプレッドシートにある社員番号だけにして

PC貸し出し実装のスプレッドシートに追加されたidが45cc9ca2-f2b3-44b2-a29d-780c51bf95d0となった
idには１、２、３と順に数字が追加されるように、devices_idには資産番号が入るようにしたい

ここの画面から別の人にログインできるようにして

このアプリのUIに関して、
ITリテラシーの低い人のペルソナをAIで作成し、その人にUIをレビューしてもらい、fbを受ける。
そのFBを反映したVerのuiを再レビューをもらう。これの繰り返しでペルソナが最も分かりやすく、操作性、視認性の高いUIを作成してください

通信を切って、再リロードのボタン押して、通信を復旧させて、さらにリロードすると、最初の社員番号入力の画面に戻る、そして貸し出し結果確認ボタンも出てこない

返却の方でもテストしたところ、通信エラーの表示が出たところ、このPCを返却するの画面しか出てこず、それを押したら返却できて、もう一度返却押すと以下の画面名になった

リクエストを意図的に書き換え返るようなコードを作成して
