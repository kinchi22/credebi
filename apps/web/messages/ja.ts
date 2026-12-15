import { type Catalogue } from './en';

const productName = 'Credebi';
const accountNotSaved =
  '保存に失敗しました。名前は1〜40文字、説明は200文字以内で、使用終了日を使用開始日より前にはできません。';
const groupNotSaved =
  '保存に失敗しました。名前は1〜40文字、説明は200文字以内です。';

const notMoved =
  '移動できませんでした。勘定科目は同じ勘定区分の中でのみ移動でき、グループを別のグループの中に入れることはできません。';
const unmoved = '移動に失敗しました。しばらくしてからもう一度お試しください。';
const signedOutOfChart = 'ログアウトしています。勘定科目を変更するには、もう一度ログインしてください。';

const NODE = { account: '勘定科目', group: 'グループ' } as const;

function nodeNotFound(node: keyof typeof NODE) {
  return `この${NODE[node]}は存在しません。ページを再読み込みしてください。`;
}

function chartRefusals(
  node: keyof typeof NODE,
  notSaved: string,
  nameTaken: string,
  inUse: string = notSaved,
) {
  const unsaved = `${NODE[node]}の保存に失敗しました。もう一度お試しください。`;
  return {
    INVALID_INPUT: notSaved,
    NAME_TAKEN: nameTaken,
    IN_USE: inUse,
    TITLE_TOO_LONG: notSaved,
    MEMO_TOO_LONG: notSaved,
    MESSAGE_TOO_LONG: notSaved,
    NOT_FOUND: nodeNotFound(node),
    CONFLICT: unsaved,
    DEPENDENCY_UNAVAILABLE: unsaved,
    UNBALANCED: notSaved,
    UNAUTHENTICATED: signedOutOfChart,
  } as const;
}

function deleteRefusals(node: keyof typeof NODE, inUse: string) {
  const reload = `${NODE[node]}の削除に失敗しました。ページを再読み込みして、もう一度お試しください。`;
  const undeleted = `${NODE[node]}の削除に失敗しました。もう一度お試しください。`;
  return {
    INVALID_INPUT: reload,
    NAME_TAKEN: reload,
    UNBALANCED: reload,
    IN_USE: inUse,
    TITLE_TOO_LONG: reload,
    MEMO_TOO_LONG: reload,
    MESSAGE_TOO_LONG: reload,
    NOT_FOUND: nodeNotFound(node),
    CONFLICT: undeleted,
    DEPENDENCY_UNAVAILABLE: undeleted,
    UNAUTHENTICATED: signedOutOfChart,
  } as const;
}

const entryNotDeleted =
  'この仕訳を削除できませんでした。ページを再読み込みして、もう一度お試しください。';
const entryChangedElsewhere =
  'この仕訳は別の場所で変更されました。ページを再読み込みしてください。';
const entryGone = 'この仕訳は存在しません。ページを再読み込みしてください。';
const unbalanced = '借方と貸方の合計を一致させてください。それぞれの金額を確認してください。';
const entryNotSavedCheck =
  '仕訳の保存に失敗しました。日付、タイトル、メモ、勘定科目、金額を確認してください。';

export const ja = {
  app: {
    name: productName,
    titleTemplate: `%s · ${productName}`,
    description: '複式簿記の帳簿。',
  },
  language: {
    label: '言語',
    names: {
      en: 'English',
      ko: '한국어',
      ja: '日本語',
    },
  },
  notFoundPage: {
    title: 'ページが見つかりません',
  },
  legalLinks: {
    label: '法的情報',
    privacy: 'プライバシーポリシー',
    terms: '利用規約',
  },
  legalPage: {
    effective: '施行日 {date}',
  },
  termsPage: {
    title: '利用規約',
    intro: 'Credebiは個人プロジェクトです。この規約は短く、わかりやすく書いています。',
    asIs: {
      heading: '現状のまま提供',
      body: 'Credebiは、いかなる保証もなく現状のまま提供されます。個人プロジェクトのため誤りが含まれることがあり、残高の誤りやデータの消失など、利用によって生じた損害について所有者は責任を負いません。',
    },
    changes: {
      heading: 'サービスは変更・停止されることがあります',
      body: 'Credebiはいつでも、予告の有無にかかわらず、変更されたり、機能がなくなったり、停止したりすることがあります。大切な記録は、ご自身でも保管してください。',
    },
    conduct: {
      heading: 'してはいけないこと',
      intro: 'Credebiはご自身の帳簿をつける目的でのみ使い、次のことはしないでください。',
      items: {
        unlawful: '違法な目的で使うこと',
        othersData: '他の人のデータを読んだり変更したりしようとすること',
        disrupt: 'サービスを妨害したり、過負荷をかけたり、脆弱性を探ったりすること',
        automate: 'ご自身で接続したMCPクライアント以外の自動化ツールで使うこと',
      },
    },
  },
  privacyPage: {
    title: 'プライバシーポリシー',
    intro: 'Credebiがあなたについて何を保存し、それがどう扱われるかを説明します。短く、わかりやすく書いています。',
    collected: {
      heading: 'Credebiが収集する情報',
      intro: 'Credebiは次を保存します。',
      items: {
        google: 'ログインに使うGoogleアカウントのメールアドレスと名前、およびそのアカウントのGoogle ID',
        books: 'あなたの帳簿：記録した勘定科目と取引、および設定',
        clients: '接続したMCPクライアントと、それぞれに許可した権限',
      },
    },
    why: {
      heading: '収集する理由',
      items: {
        google: 'メールアドレスと名前は、あなたを識別し、誰がログインしているかを示すために使い、Google IDは再ログイン時に同じアカウントだと見分けるために使います。メールアドレスは、所有者に送ったメッセージへの返信先でもあります。',
        books: '帳簿そのものがサービスです。読み返したりレポートを作ったりできるように保存します。',
        clients: '接続したMCPクライアントがあなたに代わって動作し、あなたが接続を確認・解除できるように、接続情報を保存します。',
      },
    },
    processors: {
      heading: '処理を委託する先',
      intro: '次の事業者はCredebiに代わって作業し、そのために必要な範囲でのみあなたの情報を扱います。',
      items: {
        google: 'Google：ログイン',
        vercel: 'Vercel：Credebiのホスティング',
        neon: 'Neon：データベースの保管',
        resend: 'Resend：所有者に送ったメッセージのメール配信',
      },
    },
    cookies: {
      heading: 'Cookie',
      intro: 'Credebiは、動作に必要なCookieだけを設定し、そのどれもあなたを追跡しません。',
      items: {
        session: 'session：ログイン状態を保ちます',
        language: 'locale：言語を記憶します',
        signInPending: 'sign_in_pending：Googleでのログインの進行状態を10分間保持し、ログインのコールバックにのみ送られます',
      },
    },
    notSold: {
      heading: '販売しません',
      body: 'あなたの情報は販売されず、広告にも使われません。',
    },
    deletion: {
      heading: '情報の削除',
      body: '設定から、あなたとあなたのすべての情報を削除できます。削除はただちに永久に行われ、復元のために残されるものはありません。',
    },
    backups: {
      heading: 'バックアップ',
      body: 'データベースはバックアップを保持します。削除した情報は、データベース提供元の復元期間が過ぎるまでバックアップに残ることがあり、その期間は数時間です。所有者が作る次の二種類のコピーには、より長く残ることがあります。データベースを危険な形で変更する前に取るスナップショットは次のスナップショットに置き換わるまで、壊れたデータを修復する間に保管するコピーは修復が終わるまでです。その後は消えます。',
    },
    contact: {
      heading: 'お問い合わせ',
      body: 'ログイン後、<contact>お問い合わせ</contact>から所有者にメッセージを送れます。返信先のあなたのアドレスとともにメールで所有者に届き、Credebiにコピーは残りません。',
    },
  },
  signInPage: {
    title: 'ログイン',
    google: 'Googleでログイン',
    failed: 'ログインできませんでした。もう一度お試しください。',
    agreement:
      'ログインすると、<terms>利用規約</terms>と<privacy>プライバシーポリシー</privacy>に同意したものとみなされます。',
  },
  landingPage: {
    headline: 'お金がどこから来て、どこへ行ったのか、ひと目で。',
    valueProposition:
      'すべての取引を二つの側で記録すれば残高はいつも合い、資産・負債・収入・支出がひとつの帳簿でつながります。',
    getStarted: 'はじめる',
    logIn: 'ログイン',
    source: 'GitHubでソースを見る',
    sampleTitles: {
      salary: '10月分の給与',
      groceries: '週末の買い出し',
      teamDinner: 'チームの食事会',
      subwayFare: '地下鉄の運賃',
    },
    highlights: {
      entries: {
        title: 'すべての取引を両側から',
        body: 'カードでコーヒーを買うと、食費が増え、カードへの支払い義務も増えます。Credebiは両方を記録するので、合計がずれることはありません。複式簿記の考え方はひとつだけ。お金は消えず、移るだけです。どこから来てどこへ行ったかを書けば、帳簿が自分で正しさを確かめます。',
      },
      trend: {
        title: '純資産が育つ様子',
        body: '毎月末の資産と負債、その差である純資産をグラフで見られます。記録するだけで、計算は自動です。',
      },
      statement: {
        title: '今月いくら入って、いくら出たか',
        body: '収入と支出を勘定科目ごとに集計し、今月残ったお金を示します。グループにまとめて大きな流れだけを見ることもできます。',
      },
    },
  },
  consentPage: {
    title: 'アプリケーションの接続',
    statedName: 'アプリケーションが名乗っている名前で、Credebiは確認していません',
    returnsTo: '選んだあとに戻る先',
    asks: '求めている権限',
    scopes: {
      read: '帳簿を読む',
      write: '仕訳を記帳・訂正・削除する',
    },
    approve: '許可',
    deny: '拒否',
    untrusted:
      'この接続リクエストは信頼できないため、アプリケーションには何も送っていません。このページを閉じて、アプリケーションからもう一度接続してください。',
  },
  testSignIn: {
    title: 'テストログイン',
    identifier: '識別子',
    accountsStartOn: '勘定科目の開始日',
    submit: 'ログイン',
  },
  sidebar: {
    ariaLabel: 'サイドバー',
    menu: 'メニュー',
    entries: '仕訳',
    entrySearch: '仕訳検索',
    incomeStatement: '損益計算書',
    assetsAndLiabilities: '資産・負債',
    assetsAndLiabilitiesTrend: '資産・負債推移',
    settings: '設定',
    contact: 'お問い合わせ',
    signOut: 'ログアウト',
  },
  entriesPage: {
    title: '仕訳',
  },
  settingsPage: {
    title: '設定',
    entryFormMode: '仕訳の入力方式',
    entryFormModes: {
      'two-line': '2行方式',
      'multi-line': '複数行方式',
    },
    entryFormModeDescriptions: {
      'two-line': '借方と貸方の勘定科目を1つずつ選び、1つの金額を共有します。',
      'multi-line': '借方と貸方に複数の行を持ち、行ごとに金額を設定します。',
    },
    notSaved: '保存に失敗しました。もう一度お試しください。',
    languageNotSaved: '保存に失敗しました。もう一度お試しください。',
  },
  statementTable: {
    account: '勘定科目',
    amount: '金額',
  },
  sectionState: {
    loading: '{section}を読み込み中...',
    unavailable: 'このセクションを今は読み込めません。',
    tryAgain: 'もう一度試す',
  },
  connectionsSection: {
    title: '接続',
    emptyTitle: 'AIアプリケーションを接続する',
    emptyBody: 'AIアプリケーションが帳簿を読み、仕訳を記帳します。',
    startConnecting: '接続を始める',
    addConnection: '接続を追加',
    addConnectionText: '+ 接続を追加',
    dialogTitle: 'AIアプリケーションを接続',
    close: '閉じる',
    copyStep: 'MCP URLをコピー',
    mcpUrl: 'MCP URL',
    copy: 'コピー',
    copied: 'コピーしました',
    copiedStatus: 'MCP URLをコピーしました。',
    copyRefused: 'ブラウザでクリップボードへのコピーが許可されませんでした。選択されたMCP URLを手動でコピーしてください。',
    clientStep: 'アプリケーションに追加',
    clients: {
      claude: 'Claude',
      chatgpt: 'ChatGPT',
    },
    guidance: {
      claudeApps: 'claude.aiまたはClaudeデスクトップアプリで、MCP URLを使ってカスタムコネクタを追加してください。',
      claudeAppsHelp: 'カスタムコネクタ（Claudeヘルプ）',
      claudeCode: 'Claude Codeでは次のコマンドを実行し、/mcpから認証してください：',
      claudeCodeHelp: 'MCP（Claude Codeドキュメント）',
      chatgpt: 'ChatGPTの設定の「アプリ」で開発者モードをオンにし、MCP URLでアプリを作成してOAuthを選んでください。',
      chatgptHelp: '開発者モード（OpenAIヘルプ）',
    },
    approveStep: 'Credebiにログインして承認',
    approveBody:
      'アプリケーションがCredebiのページを開きます。ログインし、求められた権限を確認して承認してください。承認すると、接続がこの一覧に表示されます。',
    scopes: {
      read: '帳簿を読む',
      write: '仕訳を記帳・訂正・削除する',
    },
    created: '接続日',
    lastUsed: '最終利用',
    revoke: '接続を解除',
    revokeNamed: '{client}の接続を解除',
    revokeTitle: '接続を解除',
    pending: '解除中...',
    cancel: 'キャンセル',
    notRevoked: '接続を解除できなかったため、接続はそのままです。もう一度お試しください。',
  },
  contactPage: {
    title: 'お問い合わせ',
    description: '返信はあなたのメールアドレスに届きます。',
    label: '内容',
    send: '送信',
    sending: '送信中...',
    sent: '送信しました。',
    empty: '内容を入力してください。',
    tooLong: '5000文字以内で入力してください。',
    failed: '送信できませんでした。内容はそのまま残っています。もう一度お試しください。',
  },
  deletionSection: {
    title: 'データの削除',
    description: 'あなたとあなたのすべてのデータを、ただちに完全に削除します。',
    open: 'データ削除',
    dialogTitle: 'すべてのデータを削除',
    consequence: '仕訳、勘定科目、設定、接続が削除され、元に戻せません。',
    confirm: 'すべて削除',
    pending: '削除中...',
    cancel: 'キャンセル',
    notDeleted: 'データを削除できなかったため、すべてそのままです。もう一度お試しください。',
  },
  accountsSection: {
    title: '勘定科目',
    showEnded: '終了した勘定科目を表示',
    addAccount: '勘定科目を追加',
    addAccountText: '+ 勘定科目',
    addGroup: 'グループを追加',
    addGroupText: '+ グループ',
    edit: '編集',
    delete: '削除',
    move: '{name}を移動',
    startsOn: '<day>{date}</day>開始',
    moveRefusals: {
      INVALID_INPUT: notMoved,
      NAME_TAKEN: notMoved,
      IN_USE: notMoved,
      TITLE_TOO_LONG: notMoved,
      MEMO_TOO_LONG: notMoved,
      MESSAGE_TOO_LONG: notMoved,
      UNBALANCED: notMoved,
      NOT_FOUND:
        '勘定科目またはグループがもうないため、移動を元に戻しました。ページを再読み込みしてください。',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: signedOutOfChart,
    },
    drag: {
      instructions:
        'ポインターでつまみをドラッグすると、勘定科目やグループを移動できます。勘定科目の編集のグループ欄でも勘定科目を移動できます。',
      pickedUp: '{name}をつかみました',
      wouldGo: '{name}は{place}入ります',
      went: '{name}を{place}移動しました',
      into: '{group}の中に',
      intoBefore: '{group}の中の{sibling}の前に',
      before: '{sibling}の前に',
      lastIn: '{accountType}の最後に',
      stays: '{name}は元の位置のままです',
      overNothing: '{name}はドロップできない場所の上にあります',
      putBack: '{name}を元の位置に戻しました',
    },
  },
  accountDialog: {
    addTitle: '勘定科目を追加',
    editTitle: '勘定科目を編集',
    addGroupTitle: 'グループを追加',
    editGroupTitle: 'グループを編集',
    name: '名前',
    description: '説明',
    group: 'グループ',
    noGroup: 'グループなし',
    activeFrom: '使用開始日',
    activeUntil: '使用終了日',
    save: '保存',
    pending: '保存中...',
    close: '閉じる',
    addAnother: '続けて追加',
    added: '{name}を追加しました。',
    refusals: chartRefusals(
      'account',
      accountNotSaved,
      '保存に失敗しました。同じ名前の勘定科目がすでにあります。別の名前にしてください。',
      '保存に失敗しました。この使用期間の外の日付に、この勘定科目を使った仕訳があります。その日付が使用開始日と使用終了日の間に入るようにしてください。',
    ),
    groupRefusals: chartRefusals(
      'group',
      groupNotSaved,
      '保存に失敗しました。この勘定区分に同じ名前のグループがすでにあります。別の名前にしてください。',
    ),
  },
  deleteAccountDialog: {
    title: '勘定科目を削除',
    groupTitle: 'グループを削除',
    confirm: '削除',
    pending: '削除中...',
    cancel: 'キャンセル',
    refusals: deleteRefusals(
      'account',
      '登録済みの仕訳がこの勘定科目を使っているため、削除できませんでした。使うのをやめるには、代わりに使用終了日を設定してください。',
    ),
    groupRefusals: deleteRefusals(
      'group',
      'グループにまだ勘定科目があるため、削除できませんでした。先に勘定科目をグループの外に移動するか、削除してください。',
    ),
  },
  entrySearchPage: {
    heading: '仕訳検索',
  },
  dayRange: {
    from: '開始日',
    to: '終了日',
  },
  monthRange: {
    from: '開始月',
    to: '終了月',
  },
  entrySearch: {
    title: '仕訳検索',
    account: '勘定科目',
    anyAccount: 'すべての勘定科目',
    accountOption: '{name}、{type}',
    noAccountMatches: '一致する勘定科目がありません',
    clearAccount: '勘定科目をクリア',
    accountNotChosen: '一覧から勘定科目を選ぶか、すべての勘定科目を検索するには欄を空にしてください。',
    entryTitle: 'タイトル',
    memo: 'メモ',
    submit: '検索',
    limitReached: '{newest}から{oldest}までの仕訳{limit}件を表示しました。',
    limitMessage: '{newest}から{oldest}まで表示しました。一致する仕訳はまだあります。これより前の仕訳を見るには、終了日を{oldest}以前にして再検索してください。',
    results: '結果',
    nothingMatched: '条件に合う仕訳はありません。',
    refused:
      '日付の範囲の開始日を終了日より後にはできません。勘定科目が一覧にあるものか、タイトルとメモが上限の長さを超えていないかを確認してください。',
  },
  incomeStatementPage: {
    title: '損益計算書',
  },
  assetsAndLiabilitiesPage: {
    title: '資産・負債',
  },
  assetsAndLiabilities: {
    reportDate: '基準日',
    date: '日付',
    show: '表示',
    totals: '合計',
    totalAssets: '資産合計',
    shareOfTotalAssets: '資産合計に対する割合',
    totalLiabilities: '負債合計',
    shareOfTotalLiabilities: '負債合計に対する割合',
    netWorth: '純資産',
    refused: '資産・負債を表示しませんでした。日付を確認してください。暦の上の一日である必要があります。',
  },
  assetsAndLiabilitiesTrendPage: {
    title: '資産・負債推移',
  },
  assetsAndLiabilitiesTrend: {
    range: '推移の期間',
    show: '表示',
    lines: '線',
    month: '月',
    nothingRecorded: 'この期間の最終月までに記録された内容はまだありません。',
    refused:
      '資産・負債推移を表示しませんでした。期間を確認してください。それぞれ暦の上の月である必要があり、開始月は終了月より後にできず、期間は最大{most}か月です。',
  },
  incomeStatement: {
    period: '表示期間',
    show: '表示',
    totals: '合計',
    totalRevenue: '収益合計',
    shareOfTotalRevenue: '収益合計に対する割合',
    totalExpense: '費用合計',
    shareOfTotalExpense: '費用合計に対する割合',
    netIncome: '純利益',
    refused:
      '損益計算書を表示しませんでした。日付の範囲を確認してください。各日付は暦の上の日付で、開始日を終了日より後にはできません。',
  },
  datePresets: {
    choosePeriod: '期間を選択',
    yearsRange: '{first}\u2013{last}',
    previousYears: '前へ',
    nextYears: '次へ',
    close: '閉じる',
    categories: {
      year: '年',
      quarter: '四半期',
      month: '月',
      relative: '相対期間',
    },
    quarter: '第{quarter}四半期',
    month: '{month}月',
    periodOfYear: '{year}年{period}',
    current: {
      year: '{name}、今年',
      quarter: '{name}、今四半期',
      month: '{name}、今月',
    },
    matrix: {
      last: '過去',
      around: '前後',
      next: '今後',
      length: '{months}か月',
    },
    relative: {
      last: '過去{months}か月',
      next: '今後{months}か月',
      around: '±{months}か月',
    },
  },
  dayInput: {
    chooseDate: '日付を選択',
    calendar: 'カレンダー',
    previousMonth: '前の月',
    nextMonth: '次の月',
    chooseMonthAndYear: '年月を選択',
    close: '閉じる',
    weekdays: {
      sun: '日',
      mon: '月',
      tue: '火',
      wed: '水',
      thu: '木',
      fri: '金',
      sat: '土',
    },
    invalid: '日付をYYYYMMDDの形式で入力してください',
  },
  monthInput: {
    chooseMonth: '月を選択',
    previousYear: '前の年',
    nextYear: '次の年',
    close: '閉じる',
    invalid: '月をYYYYMMの形式で入力してください',
  },
  entryForm: {
    title: '新しい仕訳',
    date: '日付',
    entryTitle: 'タイトル',
    memo: 'メモ',
    chooseAccount: '勘定科目を選択してください',
    submit: '仕訳を追加',
    pending: '追加中...',
    unbalanced,
    unavailable: '今は仕訳を保存できませんでした。もう一度お試しください。',
    signedOut: 'ログアウトしています。仕訳を追加するには、もう一度ログインしてください。',
    titleTooLong: '仕訳の追加に失敗しました。タイトルは40文字以内です。',
    memoTooLong: '仕訳の追加に失敗しました。メモは200文字以内です。',
  },
  twoLineForm: {
    debitAccount: '借方の勘定科目',
    creditAccount: '貸方の勘定科目',
    amount: '金額',
    invalid: '仕訳の追加に失敗しました。日付、タイトル、メモ、両方の勘定科目、金額を確認してください。',
  },
  multiLineForm: {
    debitAccounts: '借方の勘定科目',
    creditAccounts: '貸方の勘定科目',
    amount: '金額',
    invalid: '仕訳の追加に失敗しました。日付、タイトル、メモ、各行を確認してください。',
    remove: '削除',
    debitTotal: '借方合計',
    creditTotal: '貸方合計',
    difference: '差額',
    fillDifference: '差額を入力',
    tooLarge: 'これらの金額の合計が、1つの金額で扱える上限を超えています。',
  },
  notActiveOnDay: {
    mark: 'この日に有効ではない勘定科目',
    multiLine: {
      notAdded:
        '仕訳の追加に失敗しました。{side}の{account}はこの日に有効ではありません。その行を削除するか、その勘定科目が有効な日を選んでください。',
      notSaved:
        '仕訳の保存に失敗しました。{side}の{account}はこの日に有効ではありません。その行を削除するか、その勘定科目が有効な日を選んでください。',
      explanation:
        '{account}は使用期間内でのみ使えます。日付を変えるか、行を削除するか、<settings>設定</settings>で期間を変更してください。',
    },
    twoLine: {
      notAdded:
        '仕訳の追加に失敗しました。{account}はこの日に有効ではありません。別の勘定科目を選ぶか、その勘定科目が有効な日を選んでください。',
      notSaved:
        '仕訳の保存に失敗しました。{account}はこの日に有効ではありません。別の勘定科目を選ぶか、その勘定科目が有効な日を選んでください。',
      explanation:
        '{account}は使用期間内でのみ使えます。日付を変えるか、別の勘定科目を選ぶか、<settings>設定</settings>で期間を変更してください。',
    },
  },
  needsMultiLineMode: {
    mark: '複数行方式が必要',
    explanation:
      'タイトルが{title}の直近の仕訳は、借方か貸方に2行以上あるため、何も入力できませんでした。借方と貸方の勘定科目を選んでこの仕訳を自分で書くか、<settings>設定</settings>で仕訳の入力方式を変えてすべての行を入力してください。',
  },
  helpTip: {
    about: '{subject}について',
  },
  accountSheet: {
    title: '勘定科目を選択',
    done: '完了',
    close: '閉じる',
    find: '勘定科目を検索',
    noMatch: '「{query}」に合う勘定科目はありません。',
    suggested: 'おすすめ',
    increase: '増加',
    decrease: '減少',
    typeDirection: '{type}、{direction}',
    noActiveAccount: 'この日に使用できる勘定科目はありません。',
    settingsLink: '設定で勘定科目の使用期間を変更',
    add: {
      debit: '借方の勘定科目を追加',
      credit: '貸方の勘定科目を追加',
    },
    choose: {
      debit: '借方の勘定科目を選択',
      credit: '貸方の勘定科目を選択',
    },
  },
  entryList: {
    title: '仕訳',
    empty: '仕訳はまだありません。',
    total: '合計',
    line: '{account}、{type}、{direction}',
    expand: '{date} {entry}を展開',
    select: '{date} {entry} を選択',
    showMore: 'さらに表示',
    loading: '仕訳を読み込み中...',
    retry: 'もう一度試す',
    loadingAnnouncement: '仕訳を読み込み中です。',
    loaded: '仕訳を読み込みました。',
    failed: '仕訳を読み込めませんでした。',
    limitReached: '最新の仕訳{limit}件を表示しました。',
    limitMessage: '最新の仕訳{limit}件です。これより前の仕訳は<search>仕訳検索</search>で探せます。',
    selection: {
      title: '選択',
      count: '{count}件を選択中',
      selectAll: '{count}件をすべて選択',
      accounts: '勘定科目{count}件',
      announced: '{count}件を選択中、選択合計 {total}',
      announcedUnavailable: '{count}件を選択中、選択合計を表示できません',
      unavailable: '選択合計を表示できません',
      total: '選択合計',
      clear: '選択を解除',
      actions: '操作',
      delete: '選択した仕訳{count}件を削除',
      deleteTitle: '仕訳{count}件を削除しますか?',
      deleted: '仕訳{count}件を削除しました。',
      refused: '何も削除していません。次の仕訳はすでに削除されているか存在しないため、選択から外しました: {entries}',
      failed: '削除に失敗しました。何も削除されておらず、選択はそのままです。',
    },
  },
  editEntry: {
    open: '編集',
    title: '仕訳を編集',
    close: '閉じる',
    save: '保存',
    pending: '保存中...',
    refusals: {
      INVALID_INPUT:
        '仕訳の保存に失敗しました。日付、タイトル、メモ、勘定科目（それぞれ仕訳の日に有効であること）、金額を確認してください。',
      UNBALANCED: unbalanced,
      NOT_FOUND: entryGone,
      CONFLICT: entryChangedElsewhere,
      DEPENDENCY_UNAVAILABLE: '今は仕訳を保存できませんでした。もう一度お試しください。',
      UNAUTHENTICATED: 'ログアウトしています。仕訳を編集するには、もう一度ログインしてください。',
      NAME_TAKEN: entryNotSavedCheck,
      IN_USE: entryNotSavedCheck,
      TITLE_TOO_LONG: '仕訳の保存に失敗しました。タイトルは40文字以内です。',
      MEMO_TOO_LONG: '仕訳の保存に失敗しました。メモは200文字以内です。',
      MESSAGE_TOO_LONG: entryNotSavedCheck,
    },
  },
  discardChanges: {
    title: '変更を破棄',
    entry: 'この仕訳への変更は保存されておらず、失われます。',
    account: 'この勘定科目への変更は保存されておらず、失われます。',
    group: 'このグループへの変更は保存されておらず、失われます。',
    keep: '編集を続ける',
    confirm: '破棄',
  },
  deleteEntry: {
    open: '削除',
    title: '仕訳を削除',
    confirm: '削除',
    pending: '削除中...',
    cancel: 'キャンセル',
    refusals: {
      INVALID_INPUT: entryNotDeleted,
      NOT_FOUND: entryGone,
      CONFLICT: entryChangedElsewhere,
      DEPENDENCY_UNAVAILABLE: '今は仕訳を削除できませんでした。もう一度お試しください。',
      UNBALANCED: entryNotDeleted,
      UNAUTHENTICATED: 'ログアウトしています。仕訳を削除するには、もう一度ログインしてください。',
      NAME_TAKEN: entryNotDeleted,
      IN_USE: entryNotDeleted,
      TITLE_TOO_LONG: entryNotDeleted,
      MEMO_TOO_LONG: entryNotDeleted,
      MESSAGE_TOO_LONG: entryNotDeleted,
    },
  },
  startingChart: {
    cashAndDeposits: {
      name: '現金・預金',
      description: '現金と銀行預金をまとめて見るグループ',
    },
    cash: {
      name: '現金',
      description: '財布などに保管している現金',
    },
    bankDeposits: {
      name: '銀行預金',
      description: '銀行口座に預けているお金',
    },
    creditCardPayable: {
      name: 'クレジットカード未払金',
      description: 'クレジットカードで使い、まだ返済していない金額',
    },
    openingBalanceEquity: {
      name: '開始残高',
      description: '記録を始めたときの資産と負債の差額',
    },
    salary: {
      name: '給与',
      description: '働いた対価として受け取った給与',
    },
    livingExpenses: {
      name: '生活費',
      description: '日常生活にかかった費用をまとめて見るグループ',
    },
    food: {
      name: '食費',
      description: '食材の購入と外食に使ったお金',
    },
    transportation: {
      name: '交通費',
      description: '公共交通機関など移動に使ったお金',
    },
    otherLivingExpenses: {
      name: 'その他の生活費',
      description: '個別の勘定科目に分けていない生活の支出',
    },
  },
  accountTypes: {
    asset: '資産',
    liability: '負債',
    equity: '資本',
    revenue: '収益',
    expense: '費用',
  },
  entryLine: {
    name: '{side}の{account}',
  },
  sides: {
    debit: '借方',
    credit: '貸方',
  },
} as const satisfies Catalogue;
