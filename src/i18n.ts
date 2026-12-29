import { ref } from "vue";
export const languages = ["中文", "English", "日本語", "한국어"];
export const lang = ref(Number(localStorage.getItem("pulse:lang")) || 0);
const dict = new Map<string, string[]>(
  `请选择导出的 JSON 数组|Select a JSON array|JSON 配列を選択|JSON 배열 선택
本地存储已满，请导出并清理历史|Storage full. Export and clear history.|保存領域が不足しています|저장 공간 부족
需要保留一个连接，请先清理关联任务和独立消息|Keep at least one profile and remove linked tasks and messages first.|接続を一つ残し、関連データを先に削除してください|연결 하나를 남기고 관련 작업과 메시지를 먼저 삭제하세요
连接已存在|Connection exists|接続済み|이미 연결됨
请检查主机、端口和客户端 ID|Check host, port and client ID|ホスト、ポート、IDを確認|호스트, 포트 및 ID 확인
连接|Connect|接続|연결
本地服务器|Local broker|ローカルサーバー|로컬 서버
关闭侧栏|Close sidebar|サイドバーを閉じる|사이드바 닫기
新建连接|New connection|新規接続|새 연결
编辑连接|Edit connection|接続を編集|연결 편집
编辑连接（需先断开）|Disconnect to edit|切断して編集|연결 해제 후 편집
订阅主题|Subscriptions|購読一覧|구독 목록
添加订阅|Subscribe|購読を追加|구독 추가
取消订阅|Unsubscribe|購読解除|구독 취소
常用消息|Saved|保存済み|저장 메시지
定时任务|Tasks|タスク|작업
历史记录|History|履歴|기록
连接管理|Connections|接続管理|연결 관리
已连接|Online|接続済み|연결됨
连接中|Connecting|接続中|연결 중
重连中|Retrying|再接続中|재연결 중
未连接|Offline|未接続|미연결
断开|Disconnect|切断|연결 해제
4 秒后重试|Retry in 4 s|4秒後に再試行|4초 후 재시도
消息记录|Messages|メッセージ|메시지
搜索主题或内容|Search topic or payload|トピック・内容を検索|토픽 또는 내용 검색
消息方向|Direction|方向|방향
全部|All|すべて|전체
接收|Received|受信|수신
发送|Send|送信|전송
收|RX|受|수신
发|TX|送|송신
恢复滚动|Resume feed|表示再開|표시 재개
暂停滚动|Pause feed|表示停止|표시 정지
清空记录|Clear history|履歴消去|기록 지우기
已暂停刷新，后台仍在记录消息|Display paused. Recording continues.|表示停止中も記録は続きます|표시가 멈춰도 기록은 계속됩니다
没有匹配的消息|No matches|一致なし|검색 결과 없음
等待消息|Waiting for messages|受信待ち|수신 대기
尚无消息|No messages yet|メッセージなし|메시지 없음
试试其他关键词|Try another keyword|別の語句を検索|다른 검색어를 사용하세요
订阅主题或发送第一条消息|Subscribe or publish a message|購読または送信してください|토픽을 구독하거나 메시지를 보내세요
连接服务器后，在这里查看收发记录|Connect to see messages here|接続すると送受信履歴が表示されます|연결하면 송수신 기록이 표시됩니다
配置连接|Configure|接続設定|연결 설정
消息详情|Message details|詳細|메시지 정보
发布消息|Publish|送信|발행
存为常用|Save|保存|저장
输入发布主题，例如 device/01/cmd|Topic, e.g. device/01/cmd|例 device/01/cmd|예 device/01/cmd
格式化|Format|整形|정렬
消息内容|Payload|本文|내용
输入消息内容|Enter payload|本文を入力|내용 입력
目标|To|宛先|대상
定时发送|Schedule|予約|예약
关闭|Close|閉じる|닫기
连接名称|Connection name|接続名|연결 이름
例如 测试服务器|Test broker|テスト用|테스트 서버
传输协议|Transport|通信方式|전송 방식
MQTT 版本|MQTT version|MQTT バージョン|MQTT 버전
主机|Host|ホスト|호스트
端口|Port|ポート|포트
WebSocket 路径|WebSocket path|WebSocket パス|WebSocket 경로
客户端 ID|Client ID|クライアント ID|클라이언트 ID
用户名|Username|ユーザー名|사용자 이름
密码（仅本次运行有效）|Password (session only)|パスワード（今回のみ）|비밀번호 (현재 세션만)
删除|Delete|削除|삭제
保存连接|Save connection|接続を保存|연결 저장
主题过滤器|Topic filter|トピックフィルター|토픽 필터
订阅到|Subscribe to|購読先|구독 대상
编辑常用消息|Edit saved message|保存内容を編集|저장 메시지 편집
名称|Name|名前|이름
消息库|Library|ライブラリ|라이브러리
全局|Global|共通|공통
分组|Group|グループ|그룹
格式|Format|形式|형식
内容|Payload|内容|내용
备注|Note|メモ|메모
保存消息|Save message|保存|저장
导入|Import|取込|가져오기
导出|Export|出力|내보내기
按分组|Group|グループ順|그룹순
最近保存|Recent|新着順|최신순
独立库|Local|個別|개별
全局消息库|Global library|共通ライブラリ|공통 라이브러리
搜索名称、主题、分组或备注|Search name, topic, group or note|名前・トピック・グループ・メモを検索|이름, 토픽, 그룹, 메모 검색
发送目标|Target|宛先|대상
新建消息|New|新規作成|새 메시지
暂无匹配消息。可在发布区填写内容后点击「存为常用」。|No matches. Save a message from the editor.|該当なし。送信欄から保存できます。|결과가 없습니다. 발행 영역에서 저장하세요.
编辑消息|Edit|編集|편집
删除消息|Delete|削除|삭제
填入|Use|挿入|사용
本地最近 1,000 条（所有连接合计）|Up to 1,000 rows across connections|全接続合計で最大1,000件|모든 연결 합계 최대 1,000개
填入发布区|Use in editor|送信欄に挿入|발행 영역에 넣기
尚未填写主题|No topic|トピックなし|토픽 없음
循环发送|Repeat|繰り返し|반복
指定时间|Once|日時指定|시간 지정
本地时间|Local time|現地時間|현지 시간
间隔（毫秒）|Interval (ms)|間隔（ミリ秒）|간격 (ms)
发送次数（0 为不限）|Count (0 = unlimited)|回数（0 は無制限）|횟수 (0은 무제한)
断线或休眠后暂停，需要手动恢复。关闭窗口后仍在托盘运行。|Resume manually after disconnect or sleep. Closing hides to tray.|切断・スリープ後は手動再開。閉じるとトレイで動作します。|연결 해제나 절전 후 수동으로 재개하세요. 창을 닫아도 계속 실행됩니다.
启动任务|Start task|開始|작업 시작
查看全部任务|All tasks|全タスク|전체 작업
暂无任务。在发布区填写主题和内容后，选择「定时发送」。|No tasks. Use Schedule in the editor.|送信欄から予約してください。|발행 영역에서 예약하세요.
已提交|Submitted|送信要求|제출됨
运行中|Running|実行中|실행 중
恢复|Resume|再開|재개
暂停|Pause|停止|일시 정지
移除任务|Remove|削除|삭제
已完成|Complete|完了|완료
手动暂停|Paused|停止中|일시 정지
已全部暂停|All paused|全停止|모두 정지
连接已断开|Disconnected|切断済み|연결 끊김
应用重新启动|Restarted|再起動|재시작
系统休眠或时钟中断|Sleep or clock change|スリープまたは時計変更|절전 또는 시간 변경
显示窗口|Show window|表示|창 표시
暂停全部任务|Pause all|すべて停止|모두 정지
退出 Pulse MQTT|Quit Pulse MQTT|Pulse MQTT を終了|Pulse MQTT 종료
草稿|Draft|下書き|초안
新建草稿|New draft|新規下書き|새 초안
关闭草稿|Close draft|下書きを閉じる|초안 닫기
关闭此草稿？|Discard this draft?|下書きを破棄しますか？|초안을 삭제할까요?
上次提交|Last|前回|최근
下次提交|Next|次回|다음
提交失败|Failed|失敗|실패
累计数据|Data|累計|누적
提交数不代表设备已收到|Submissions do not confirm delivery.|送信要求は到達確認ではありません。|제출 수는 수신 확인이 아닙니다.
显示队列超限，已跳过|Display queue overflow, skipped|表示上限超過、スキップ|표시 한도 초과, 생략
首次|First|初回|최초
加载更多|Load more|さらに表示|더 보기
请先连接|Connect first|接続してください|먼저 연결하세요
请先连接目标服务器|Connect first|先に接続してください|먼저 연결하세요
请输入订阅主题|Enter topic|トピックを入力|토픽 입력
请输入名称|Enter name|名前を入力|이름 입력
清空当前连接的全部历史记录？|Clear this history?|履歴を消去しますか？|기록을 지울까요?
删除这条常用消息？|Delete saved message?|削除しますか？|삭제할까요?
删除连接及其历史记录？|Delete profile and history?|接続と履歴を削除？|연결과 기록을 삭제할까요?
请选择未来时间|Select a future time|未来の時刻を選択|미래 시간을 선택하세요
请输入有效间隔和次数|Invalid interval or count|間隔・回数を確認|간격과 횟수 확인
请检查主题、格式与 QoS|Check topic, format and QoS|トピック・形式・QoS を確認|토픽, 형식, QoS 확인
JSON 格式错误，请检查内容或切换为 Text|Check JSON or select Text|JSONを確認するかTextに変更|JSON 확인 또는 Text 선택
JSON 格式错误|Invalid JSON|JSON エラー|JSON 오류
HEX 需要成对的十六进制字符|Enter hex byte pairs|16進数を2桁ずつ入力|16진수 바이트 쌍 입력
连接名称已存在|Duplicate name|名前が重複しています|이름 중복
请填写连接名称、主机、端口及客户端 ID|Check name, host, port and client ID|接続設定を確認|연결 설정 확인
请在 Pulse MQTT 桌面应用中使用网络功能|Use the desktop app to connect|デスクトップ版で接続してください|데스크톱 앱에서 연결하세요
主题过滤器无效|Invalid filter|無効なフィルター|잘못된 필터
已提交到|Submitted to|送信先|제출 대상
已导入|Imported|取込済み|가져옴
指定时间已过，请重新创建任务|Expired. Create a new task.|期限切れ。再作成してください|시간이 지났습니다. 다시 만드세요`
    .split("\n")
    .map((row) => [row.split("|")[0], row.split("|")]),
);
export function t(key: string) {
  return dict.get(key)?.[lang.value] ?? key;
}
