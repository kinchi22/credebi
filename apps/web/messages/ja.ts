import { type Catalogue } from './en';

const productName = 'Credebi';
const accountNotSaved =
  '保存に失敗しました。名前は1〜40文字、説明は200文字以内で、使用終了日を使用開始日より前にはできません。';
const groupNotSaved =
  '保存に失敗しました。名前は1〜40文字、説明は200文字以内です。';

const notMoved =
  '移動できませんでした。勘定科目は同じ勘定区分の中でのみ移動でき、グループを別のグループの中に入れることはできません。';
const templateNotMoved = '移動を元に戻しました。何も変わっていません。';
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
    LIMIT_REACHED: notSaved,
    INVALID_AMOUNT: notSaved,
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
    LIMIT_REACHED: reload,
    INVALID_AMOUNT: reload,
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
  '仕訳の保存に失敗しました。日付、摘要、メモ、勘定科目、金額を確認してください。';

const templateNotDeleted =
  'このよく使う仕訳を削除できませんでした。ページを再読み込みして、もう一度お試しください。';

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
    effective: '施行日：{date}',
  },
  termsPage: {
    title: '利用規約',
    intro: 'Credebiは、個人で開発・運営している複式簿記サービスです。本規約は、Credebiの利用に関する基本事項を定めるものです。',
    asIs: {
      heading: 'サービスの提供および免責事項',
      body: 'Credebiは、いかなる保証もなく現状のまま提供されます。サービスの利用にあたって不具合が発生する可能性があり、残高の誤りやデータの消失など、サービスの利用により生じた損害について、運営者は責任を負いません。',
    },
    changes: {
      heading: 'サービスの変更・停止',
      body: 'サービスの全部または一部は、事前の予告なく変更または停止される場合があります。重要なデータは、ご自身でも保管してください。',
    },
    conduct: {
      heading: '禁止事項',
      intro: 'Credebiは、ご自身の帳簿を管理する目的に限り利用できます。以下の行為を禁止します。',
      items: {
        unlawful: '違法な目的でサービスを利用する行為',
        othersData: '他の利用者のデータへの不正アクセスや改変を試みる行為',
        disrupt: 'サービスの運営を妨害する行為、過度な負荷をかける行為、または脆弱性を探索する行為',
        automate: '利用者自身が接続したMCPクライアント以外の自動化ツールを用いてサービスにアクセスする行為',
      },
    },
  },
  privacyPage: {
    title: 'プライバシーポリシー',
    intro: '本プライバシーポリシーでは、Credebiが取得する情報と、その利用および管理方法について説明します。',
    collected: {
      heading: '取得する情報',
      intro: 'Credebiは、サービスの提供にあたり、以下の情報を取得・保存します。',
      items: {
        google: 'ログインに使用するGoogleアカウントのメールアドレス、氏名および固有の識別子（Google ID）',
        books: '利用者が登録した勘定科目、取引履歴、予算およびサービスの設定情報',
        clients: '利用者が接続したMCPクライアントの情報および付与したアクセス権限',
      },
    },
    why: {
      heading: '情報の利用目的',
      intro: '取得した情報は、以下の目的で利用します。',
      items: {
        google: '利用者の識別、ログインおよびお問い合わせへの回答',
        books: '帳簿データの保存・閲覧および財務情報の提供',
        clients: 'MCPクライアントを通じたサービスの利用および接続の管理',
      },
    },
    processors: {
      heading: '外部サービスの利用',
      intro: 'Credebiでは、サービスの運営にあたり、以下の外部サービスを利用しています。各サービスは、それぞれの機能の提供に必要な範囲で利用者の情報を取り扱います。',
      items: {
        google: 'Google：ユーザー認証',
        vercel: 'Vercel：サービスのホスティング',
        neon: 'Neon：データベースの運用',
        resend: 'Resend：お問い合わせ内容のメール送信',
      },
    },
    cookies: {
      heading: 'Cookieの使用',
      intro: 'Credebiでは、サービスの利用に必要なCookieのみを使用しており、利用者の行動を追跡するためのCookieは使用していません。',
      items: {
        session: 'session：ログイン状態の維持',
        language: 'locale：言語設定の保存',
        signInPending: 'sign_in_pending：Googleログインに必要な情報を10分間保持し、ログイン完了時の処理にのみ使用',
      },
    },
    notSold: {
      heading: '個人情報の販売・広告目的での利用',
      body: 'Credebiは、利用者の情報を販売したり、広告目的で利用したりすることはありません。',
    },
    deletion: {
      heading: 'アカウントおよび情報の削除',
      body: '利用者は、設定画面からご自身のアカウントおよび関連するすべての情報を削除できます。アカウントの削除は即時に行われ、削除されたアカウントやデータを復元することはできません。',
      backupsNote: 'ただし、一部のデータは、以下に定めるバックアップの保存期間中、残存する場合があります。',
    },
    backups: {
      heading: 'バックアップおよびデータの保存期間',
      body: '削除されたデータは、データベース提供事業者が定める復元可能期間である数時間、バックアップ内に残る場合があります。',
      longer: 'また、サービスの運営に伴い作成される以下のバックアップには、データがより長期間保存される場合があります。',
      items: {
        snapshot: 'リスクを伴うデータベースの変更作業前に作成したバックアップ：次回のバックアップに置き換えられるまで',
        recovery: 'データの復旧作業のために作成したコピー：当該作業が完了するまで',
      },
      closing: '各保存期間の終了後、バックアップ内に残存するデータも削除されます。',
    },
    contact: {
      heading: 'お問い合わせ',
      body: '個人情報の取扱いおよびサービスの利用に関するお問い合わせは、ログイン後の<contact>お問い合わせ</contact>ページより運営者へご連絡ください。',
      delivery: 'お問い合わせ内容は、返信先のメールアドレスとともに運営者へメールで送信され、Credebiのサービス内には別途保存されません。',
    },
  },
  signInPage: {
    title: 'ログイン',
    google: 'Googleでログイン',
    failed: 'ログインできませんでした。もう一度お試しください。',
    agreement:
      'ログインすることで、<terms>利用規約</terms>および<privacy>プライバシーポリシー</privacy>に同意したものとみなされます。',
  },
  landingPage: {
    headline: 'お金がどこから来て、どこへ行ったのか、ひと目で。',
    valueProposition:
      'すべての取引を二つの側で記録すれば残高はいつも合い、資産・負債・収入・支出がひとつの帳簿でつながります。',
    getStarted: 'はじめる',
    logIn: 'ログイン',
    source: 'GitHubでソースを見る',
    sampleAccounts: {
      rent: '家賃',
    },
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
      write: '帳簿に書き込む',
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
    budget: '予算',
    assetsAndLiabilities: '資産・負債',
    assetsAndLiabilitiesTrend: '資産・負債の推移',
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
    emptyBody: 'AIアプリケーションから帳簿の閲覧や管理ができます。',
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
      write: '帳簿に書き込む',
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
    ended: '終了した勘定科目、{name}',
    endedPeriod: '<first>{start}</first> ~ <last>{end}</last>',
    showEnded: '終了した勘定科目を表示',
    addAccount: '勘定科目を追加',
    addAccountText: '+ 勘定科目',
    addAccountTo: '{name}に勘定科目を追加',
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
      LIMIT_REACHED: notMoved,
      INVALID_AMOUNT: notMoved,
      UNBALANCED: notMoved,
      NOT_FOUND:
        '勘定科目またはグループがもうないため、移動を元に戻しました。ページを再読み込みしてください。',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: signedOutOfChart,
    },
    drag: {
      instructions:
        'ポインターでつまみをドラッグすると、勘定科目やグループを移動できます。「勘定科目を編集」の「グループ」欄でも勘定科目を移動できます。',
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
  fixedMark: {
    said: '固定',
  },
  accountDialog: {
    addTitle: '勘定科目を追加',
    editTitle: '勘定科目を編集',
    addGroupTitle: 'グループを追加',
    editGroupTitle: 'グループを編集',
    name: '名前',
    description: '説明',
    fixed: {
      expense: '固定費',
      revenue: '固定収益',
    },
    fixedHelp: '金額がおおむね事前に決まっている場合に選択してください。この設定を変更すると、過去のレポートにも反映されます。',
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
    budgets: 'この勘定科目の予算も一緒に削除されます。',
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
  periodStep: {
    previous: '前の期間',
    next: '次の期間',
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
    entryTitle: '摘要',
    memo: 'メモ',
    submit: '検索',
    submitPending: '検索中...',
    limitReached: '{newest}から{oldest}までの仕訳{limit}件を表示しました。',
    limitMessage: '{newest}から{oldest}まで表示しました。一致する仕訳はまだあります。これより前の仕訳を見るには、終了日を{oldest}以前にして再検索してください。',
    results: '結果',
    matchCount: '{count, number}件',
    nothingMatched: '条件に合う仕訳はありません。',
    refused:
      '検索条件を確認してください。開始日と終了日には有効な日付を入力し、開始日が終了日より後にならないようにしてください。勘定科目は一覧から選択し、摘要は40文字以内、メモは200文字以内で入力してください。',
  },
  budgetPage: {
    title: '予算',
  },
  budget: {
    form: '予算の期間',
    show: '表示',
    showPending: '読み込み中...',
    summary: '概要',
    budget: '予算',
    actual: '実績',
    difference: '差額',
    percentage: '比率',
    lastMonth: '先月の実績',
    fill: '先月の予算を反映',
    totalRevenue: '収益合計',
    fixedRevenue: '固定収益',
    variableRevenue: '変動収益',
    totalExpense: '費用合計',
    fixedExpense: '固定費',
    variableExpense: '変動費',
    netIncome: '純利益',
    plan: '予算を立てる',
    save: '保存',
    cancel: 'キャンセル',
    amountOf: '{account}の予算',
    invalidAmount: '0以上の整数を入力してください。',
    notSaved: '予算は保存されませんでした。もう一度お試しください。',
    saveRefused: 'この月の予算を立てられなくなった勘定科目があるため、予算は保存されませんでした。その勘定科目の金額を消して、もう一度保存してください。',
    signedOut: 'ログアウトしています。予算を保存するには、もう一度ログインしてください。',
    saving: '保存中...',
    tooLarge: '収益合計または費用合計が、扱える金額の上限を超えています。保存するには金額を減らしてください。',
    refused: '予算を表示できませんでした。月を確認してください。月は1つだけ指定できます。',
    periodRefused: '予算を表示しませんでした。期間を確認してください。それぞれ暦の上の月である必要があり、開始月は終了月より後にできず、期間は最大{most}か月です。',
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
    showPending: '読み込み中...',
    totals: '合計',
    totalAssets: '資産合計',
    shareOfTotalAssets: '資産合計に対する割合',
    totalLiabilities: '負債合計',
    shareOfTotalLiabilities: '負債合計に対する割合',
    netWorth: '純資産',
    refused: '資産・負債を表示しませんでした。日付を確認してください。暦の上の一日である必要があります。',
    scaleBreakNote: '波線で途切れた棒は、実際の比率より短く表示しています。',
  },
  assetsAndLiabilitiesTrendPage: {
    title: '資産・負債の推移',
  },
  assetsAndLiabilitiesTrend: {
    range: '推移の期間',
    show: '表示',
    showPending: '読み込み中...',
    lines: '線',
    month: '月',
    nothingRecorded: 'この期間の最終月までに記録された内容はまだありません。',
    refused:
      '資産・負債の推移を表示しませんでした。期間を確認してください。それぞれ暦の上の月である必要があり、開始月は終了月より後にできず、期間は最大{most}か月です。',
  },
  incomeStatement: {
    period: '表示期間',
    show: '表示',
    showPending: '読み込み中...',
    totals: '合計',
    totalRevenue: '収益合計',
    shareOfTotalRevenue: '収益合計に対する割合',
    fixedRevenue: '固定収益',
    variableRevenue: '変動収益',
    totalExpense: '費用合計',
    shareOfTotalExpense: '費用合計に対する割合',
    fixedExpense: '固定費',
    variableExpense: '変動費',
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
    today: '今日',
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
  heldForm: {
    loading: '読み込み中…',
  },
  entryForm: {
    title: '仕訳入力',
    date: '日付',
    entryTitle: '摘要',
    memo: 'メモ',
    chooseAccount: '勘定科目を選択してください',
    reset: 'リセット',
    submit: '仕訳を追加',
    pending: '追加中...',
    unbalanced,
    unavailable: '今は仕訳を保存できませんでした。もう一度お試しください。',
    signedOut: 'ログアウトしています。仕訳を追加するには、もう一度ログインしてください。',
    titleTooLong: '仕訳の追加に失敗しました。摘要は40文字以内です。',
    memoTooLong: '仕訳の追加に失敗しました。メモは200文字以内です。',
  },
  repeatedEntry: {
    title: '同じ仕訳をもう一度追加しますか？',
    message: '直近に保存された仕訳と同じ内容です。',
    cancel: 'キャンセル',
    confirm: 'もう一度追加',
  },
  amountField: {
    calculated: '金額: {amount}',
    invalid: '0より大きい整数を入力してください。',
    clear: '金額をクリア',
  },
  twoLineForm: {
    debitAccount: '借方の勘定科目',
    creditAccount: '貸方の勘定科目',
    amount: '金額',
    invalid: '仕訳の追加に失敗しました。日付、摘要、メモ、両方の勘定科目、金額を確認してください。',
  },
  multiLineForm: {
    debitAccounts: '借方の勘定科目',
    creditAccounts: '貸方の勘定科目',
    amount: '金額',
    invalid: '仕訳の追加に失敗しました。日付、摘要、メモ、各行を確認してください。',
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
      '摘要が{title}の直近の仕訳は、借方か貸方に2行以上あるため、何も入力できませんでした。借方と貸方の勘定科目を選んでこの仕訳を自分で書くか、<settings>設定</settings>で仕訳の入力方式を変えてすべての行を入力してください。',
    templateExplanation:
      'よく使う仕訳{title}は、借方か貸方に2行以上あるため、何も入力できませんでした。<settings>設定</settings>で仕訳の入力方式を変えてすべての行を入力してください。',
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
    actions: '仕訳の操作',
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
        '仕訳の保存に失敗しました。日付、摘要、メモ、勘定科目（それぞれ仕訳の日に有効であること）、金額を確認してください。',
      UNBALANCED: unbalanced,
      NOT_FOUND: entryGone,
      CONFLICT: entryChangedElsewhere,
      DEPENDENCY_UNAVAILABLE: '今は仕訳を保存できませんでした。もう一度お試しください。',
      UNAUTHENTICATED: 'ログアウトしています。仕訳を編集するには、もう一度ログインしてください。',
      NAME_TAKEN: entryNotSavedCheck,
      IN_USE: entryNotSavedCheck,
      TITLE_TOO_LONG: '仕訳の保存に失敗しました。摘要は40文字以内です。',
      MEMO_TOO_LONG: '仕訳の保存に失敗しました。メモは200文字以内です。',
      MESSAGE_TOO_LONG: entryNotSavedCheck,
      LIMIT_REACHED: entryNotSavedCheck,
      INVALID_AMOUNT: entryNotSavedCheck,
    },
  },
  entryTemplates: {
    open: 'よく使う・繰り返し',
    openDue: 'よく使う・繰り返し、未入力 {count}件',
    title: 'よく使う・繰り返し',
    close: '閉じる',
    empty: 'よく入力する仕訳を管理できます。',
    tabs: {
      frequent: 'よく使う仕訳',
      recurring: '繰り返し仕訳',
    },
    emptyRecurring: '定期的な仕訳を管理できます。',
    every: {
      month: '毎月',
      year: '毎年',
    },
    due: {
      today: '今日',
      overdue: '期限超過',
    },
    repeat: {
      label: '繰り返し',
      none: '繰り返さない',
      month: '毎月',
      year: '毎年',
      firstDay: '最初の日付',
      monthEnd: '月末',
      sameDay: '同じ日',
      lastDay: '月の末日',
      weekend: '週末の場合',
      stay: 'そのまま',
      before: '前の平日',
      after: '次の平日',
      hint: {
        month: '同じ摘要の仕訳があれば、その月の分とみなします。',
        year: '同じ摘要の仕訳があれば、その年の分とみなします。',
      },
    },
    outOfDate:
      '今はリストを更新できないため、最新の状態ではない可能性があります。',
    saveAs: 'よく使う仕訳として保存',
    saved: 'よく使う仕訳として保存しました。',
    add: '追加',
    addTitle: 'よく使う仕訳を追加',
    edit: '編集',
    delete: '削除',
    editTitle: 'よく使う仕訳を編集',
    save: '保存',
    pending: '保存中...',
    limitReached: 'よく使う仕訳は最大{limit}件まで保存できます。1件削除してから保存してください。',
    move: '{name}を移動',
    moveRefusals: {
      INVALID_INPUT: templateNotMoved,
      NAME_TAKEN: templateNotMoved,
      IN_USE: templateNotMoved,
      TITLE_TOO_LONG: templateNotMoved,
      MEMO_TOO_LONG: templateNotMoved,
      MESSAGE_TOO_LONG: templateNotMoved,
      LIMIT_REACHED: templateNotMoved,
      INVALID_AMOUNT: templateNotMoved,
      UNBALANCED: templateNotMoved,
      NOT_FOUND: 'よく使う仕訳がもうないため、移動を元に戻しました。ページを再読み込みしてください。',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: 'ログアウトしています。よく使う仕訳の順序を変えるには、もう一度ログインしてください。',
    },
    drag: {
      grip: 'ドラッグ可能',
      instructions:
        'つまみでスペースキーまたはEnterキーを押すとよく使う仕訳をつかみ、矢印キーで動かし、スペースキーまたはEnterキーで置き、Escapeキーで元に戻します。ポインターでつまみをドラッグすることもできます。フォーカスを別の場所に移しても元に戻ります。',
      pickedUp: '{name}をつかみました',
      wouldGo: '{name}は{place}入ります',
      went: '{name}を{place}移動しました',
      before: '{sibling}の前に',
      last: 'リストの最後に',
      stays: '{name}は元の位置のままです',
      overNothing: '{name}はドロップできない場所の上にあります',
      putBack: '{name}を元の位置に戻しました',
    },
    leftOut:
      '{count, plural, other {勘定科目が削除されたため、#行を入力できませんでした。勘定科目を選んで行を追加し直してください。}}',
    lineHasNoAccount:
      '{count, plural, other {このよく使う仕訳の#行は、勘定科目が削除されたため勘定科目がありません。保存すると、その行は除かれます。}}',
    refusals: {
      INVALID_AMOUNT:
        'よく使う仕訳の保存に失敗しました。金額は、小数点やカンマのない0より大きい整数（例：1000）にするか、空欄にしてください。',
      INVALID_INPUT:
        'よく使う仕訳の保存に失敗しました。摘要、借方と貸方それぞれ1行以上、すべての行の勘定科目が必要です。',
      UNBALANCED: 'すべての金額を入力した場合、借方と貸方は一致する必要があります。両側の金額を確認してください。',
      NOT_FOUND: 'このよく使う仕訳はもうありません。ページを再読み込みしてください。',
      CONFLICT: '今はよく使う仕訳を保存できませんでした。もう一度お試しください。',
      DEPENDENCY_UNAVAILABLE: '今はよく使う仕訳を保存できませんでした。もう一度お試しください。',
      UNAUTHENTICATED: 'ログアウトしています。よく使う仕訳を保存するには、もう一度ログインしてください。',
      NAME_TAKEN: '同じ摘要のよく使う仕訳がすでにあります。別の摘要にしてください。',
      IN_USE: 'よく使う仕訳の保存に失敗しました。摘要、メモ、勘定科目、金額を確認してください。',
      TITLE_TOO_LONG: 'よく使う仕訳の保存に失敗しました。摘要は40文字以内です。',
      MEMO_TOO_LONG: 'よく使う仕訳の保存に失敗しました。メモは200文字以内です。',
      MESSAGE_TOO_LONG: 'よく使う仕訳の保存に失敗しました。摘要、メモ、勘定科目、金額を確認してください。',
    },
  },
  discardChanges: {
    title: '保存していない内容を破棄しますか？',
    entry: '仕訳の変更内容が保存されていません。このまま進むと、変更内容が失われます。',
    newEntry: '保存されていない仕訳があります。このページを離れると、入力内容が失われます。',
    both: '編集中の仕訳と新しく入力中の仕訳が保存されていません。このページを離れると、両方の入力内容が失われます。',
    account: '勘定科目の変更内容が保存されていません。このまま進むと、変更内容が失われます。',
    group: 'グループの変更内容が保存されていません。このまま進むと、変更内容が失われます。',
    newAccount: '保存されていない勘定科目があります。このまま進むと、入力内容が失われます。',
    newGroup: '保存されていないグループがあります。このまま進むと、入力内容が失われます。',
    newTemplate: '保存されていないよく使う仕訳があります。このまま進むと、入力内容が失われます。',
    template: 'このよく使う仕訳への変更は保存されていません。このまま進むと、変更内容が失われます。',
    budgetPlan: '予算の変更内容が保存されていません。このまま進むと、変更内容が失われます。',
    replacedByTemplate: 'よく使う仕訳を入力すると、入力中の内容が置き換わります。このまま進むと、入力内容が失われます。',
    several: '保存されていない内容がこのページにあります。このまま進むと、入力内容が失われます。',
    keep: '入力を続ける',
    confirm: '破棄',
  },
  deleteEntryTemplate: {
    title: 'よく使う仕訳を削除',
    confirm: '削除',
    pending: '削除中...',
    cancel: 'キャンセル',
    refusals: {
      NOT_FOUND: 'このよく使う仕訳はもうありません。ページを再読み込みしてください。',
      CONFLICT: '今はよく使う仕訳を削除できません。もう一度お試しください。',
      DEPENDENCY_UNAVAILABLE: '今はよく使う仕訳を削除できません。もう一度お試しください。',
      UNAUTHENTICATED: 'ログアウトしています。よく使う仕訳を削除するには、もう一度ログインしてください。',
      INVALID_INPUT: templateNotDeleted,
      UNBALANCED: templateNotDeleted,
      NAME_TAKEN: templateNotDeleted,
      IN_USE: templateNotDeleted,
      TITLE_TOO_LONG: templateNotDeleted,
      MEMO_TOO_LONG: templateNotDeleted,
      MESSAGE_TOO_LONG: templateNotDeleted,
      LIMIT_REACHED: templateNotDeleted,
      INVALID_AMOUNT: templateNotDeleted,
    },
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
      LIMIT_REACHED: entryNotDeleted,
      INVALID_AMOUNT: entryNotDeleted,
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
