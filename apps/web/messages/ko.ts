import { type Catalogue } from './en';

const productName = 'Credebi';
const accountNotSaved =
  '저장하지 못했습니다. 이름은 1~40자, 설명은 200자 이내여야 하며, 사용 종료일은 사용 시작일보다 앞설 수 없습니다.';
const groupNotSaved =
  '저장하지 못했습니다. 이름은 1~40자, 설명은 200자 이내여야 합니다.';

const notMoved =
  '이동하지 못했습니다. 계정은 같은 계정 유형 안에서만 옮길 수 있고, 그룹은 다른 그룹 안으로 옮길 수 없습니다.';
const templateNotMoved = '이동을 되돌렸습니다. 아무것도 바뀌지 않았습니다.';
const unmoved = '이동에 실패했습니다. 잠시 후 다시 시도해 주세요.';
const signedOutOfChart = '로그아웃되었습니다. 계정을 변경하려면 다시 로그인하세요.';

const NODE = { account: '계정', group: '그룹' } as const;

function nodeNotFound(node: keyof typeof NODE) {
  return `이 ${NODE[node]}은 존재하지 않습니다. 페이지를 새로 고쳐 주세요.`;
}

function chartRefusals(
  node: keyof typeof NODE,
  notSaved: string,
  nameTaken: string,
  inUse: string = notSaved,
) {
  const unsaved = `${NODE[node]}의 저장에 실패했습니다. 다시 시도해 주세요.`;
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
  const reload = `${NODE[node]}의 삭제에 실패했습니다. 페이지를 새로 고친 뒤 다시 시도해 주세요.`;
  const undeleted = `${NODE[node]}의 삭제에 실패했습니다. 다시 시도해 주세요.`;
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

const entryNotDeleted = '이 거래를 삭제할 수 없습니다. 페이지를 새로 고친 뒤 다시 시도해 주세요.';
const entryChangedElsewhere =
  '이 거래는 다른 곳에서 변경되었습니다. 페이지를 새로 고쳐 주세요.';
const entryGone = '이 거래는 존재하지 않습니다. 페이지를 새로 고쳐 주세요.';
const unbalanced = '차변과 대변의 합계가 같아야 합니다. 각각의 금액을 확인하세요.';
const entryNotSavedCheck =
  '거래를 저장하지 못했습니다. 날짜, 내용, 메모, 계정, 금액을 확인하세요.';

const templateNotDeleted =
  '이 자주 쓰는 거래를 삭제하지 못했습니다. 페이지를 새로 고친 뒤 다시 시도해 주세요.';

export const ko = {
  app: {
    name: productName,
    titleTemplate: `%s · ${productName}`,
    description: '복식부기 장부.',
  },
  language: {
    label: '언어',
    names: {
      en: 'English',
      ko: '한국어',
      ja: '日本語',
    },
  },
  notFoundPage: {
    title: '페이지를 찾을 수 없습니다',
  },
  legalLinks: {
    label: '법적 고지',
    privacy: '개인정보 처리방침',
    terms: '이용약관',
  },
  legalPage: {
    effective: '시행일: {date}',
  },
  termsPage: {
    title: '이용약관',
    intro: 'Credebi는 개인이 개발하고 운영하는 복식부기 서비스입니다. 본 약관은 Credebi 이용에 관한 기본 사항을 정합니다.',
    asIs: {
      heading: '서비스 제공 및 면책',
      body: 'Credebi는 별도의 보증 없이 현재 상태로 제공됩니다. 서비스 이용 중 오류가 발생할 수 있으며, 운영자는 잔액의 오류, 데이터 손실 등 서비스 이용으로 발생한 손해에 대해 책임을 지지 않습니다.',
    },
    changes: {
      heading: '서비스 변경 및 중단',
      body: '서비스의 전부 또는 일부는 사전 안내 없이 변경되거나 중단될 수 있습니다. 중요한 데이터는 별도로 보관하시기 바랍니다.',
    },
    conduct: {
      heading: '금지행위',
      intro: 'Credebi는 본인의 장부를 관리하기 위한 목적으로만 이용할 수 있으며, 다음 행위를 금지합니다.',
      items: {
        unlawful: '불법적인 목적으로 서비스를 이용하는 행위',
        othersData: '다른 이용자의 데이터에 무단으로 접근하거나 변경하려는 행위',
        disrupt: '서비스 운영을 방해하거나 과도한 부하를 유발하거나 보안 취약점을 탐색하는 행위',
        automate: '이용자가 직접 연결한 MCP 클라이언트 이외의 자동화 도구를 사용하여 서비스에 접근하는 행위',
      },
    },
  },
  privacyPage: {
    title: '개인정보 처리방침',
    intro: '본 개인정보 처리방침은 Credebi가 수집하는 정보와 그 이용 및 관리 방법을 안내합니다.',
    collected: {
      heading: '수집하는 정보',
      intro: 'Credebi는 서비스 제공을 위해 다음 정보를 수집하고 보관합니다.',
      items: {
        google: '로그인에 사용하는 Google 계정의 이메일 주소, 이름 및 고유 식별자(Google ID)',
        books: '이용자가 등록한 계정과목과 거래 내역, 예산 및 서비스 설정',
        clients: '이용자가 연결한 MCP 클라이언트 정보와 부여한 접근 권한',
      },
    },
    why: {
      heading: '정보의 이용 목적',
      intro: '수집한 정보는 다음 목적으로 이용됩니다.',
      items: {
        google: '이용자 식별, 로그인 및 문의에 대한 답변',
        books: '장부 기록의 저장·조회 및 재무 정보 제공',
        clients: 'MCP 클라이언트를 통한 서비스 이용 및 연결 관리',
      },
    },
    processors: {
      heading: '외부 서비스 이용',
      intro: 'Credebi는 서비스 운영을 위해 다음 외부 서비스를 이용합니다. 각 서비스는 해당 기능을 제공하는 데 필요한 범위에서 이용자의 정보를 처리합니다.',
      items: {
        google: 'Google: 이용자 인증',
        vercel: 'Vercel: 서비스 호스팅',
        neon: 'Neon: 데이터베이스 운영',
        resend: 'Resend: 문의 메시지의 이메일 전송',
      },
    },
    cookies: {
      heading: '쿠키 사용',
      intro: 'Credebi는 서비스 이용에 필요한 쿠키만 사용하며, 이용자의 활동을 추적하기 위한 쿠키는 사용하지 않습니다.',
      items: {
        session: 'session: 로그인 상태 유지',
        language: 'locale: 언어 설정 저장',
        signInPending: 'sign_in_pending: Google 로그인 과정에 필요한 정보를 10분간 유지하며, 로그인 완료 처리 과정에서만 사용',
      },
    },
    notSold: {
      heading: '개인정보 판매 및 광고 목적 이용',
      body: 'Credebi는 이용자의 정보를 판매하거나 광고 목적으로 이용하지 않습니다.',
    },
    deletion: {
      heading: '계정 및 정보 삭제',
      body: '이용자는 설정에서 본인의 계정과 관련된 모든 정보를 삭제할 수 있습니다. 계정 삭제는 즉시 처리되며, 삭제된 계정과 데이터는 복원할 수 없습니다.',
      backupsNote: '다만, 일부 데이터는 아래에 명시된 백업 보존 기간 동안 남아 있을 수 있습니다.',
    },
    backups: {
      heading: '백업 및 데이터 보존',
      body: '삭제된 데이터는 데이터베이스 제공업체의 백업 복원 가능 기간인 수 시간 동안 백업에 남아 있을 수 있습니다.',
      longer: '또한 서비스 운영 과정에서 생성되는 다음 백업에는 데이터가 더 오래 보존될 수 있습니다.',
      items: {
        snapshot: '데이터베이스에 위험을 수반하는 변경 작업을 진행하기 전에 생성한 백업: 다음 백업으로 교체될 때까지',
        recovery: '데이터 복구 작업을 위해 생성한 사본: 해당 복구 작업이 완료될 때까지',
      },
      closing: '해당 보존 기간이 종료되면 백업에 남아 있는 데이터도 삭제됩니다.',
    },
    contact: {
      heading: '문의',
      body: '개인정보 처리 및 서비스 이용에 관한 문의는 로그인 후 <contact>문의하기</contact> 페이지를 통해 운영자에게 전달할 수 있습니다.',
      delivery: '문의 내용은 답변에 필요한 이메일 주소와 함께 운영자에게 이메일로 전송되며, Credebi 서비스 내에는 별도로 저장되지 않습니다.',
    },
  },
  signInPage: {
    title: '로그인',
    google: 'Google로 로그인',
    failed: '로그인하지 못했습니다. 다시 시도해 주세요.',
    agreement:
      '로그인 시 <terms>이용약관</terms> 및 <privacy>개인정보 처리방침</privacy>에 동의한 것으로 간주됩니다.',
  },
  landingPage: {
    headline: '내 돈이 어디서 와서 어디로 갔는지, 한눈에.',
    valueProposition:
      '모든 거래를 두 쪽으로 기록하면 잔액이 저절로 맞고, 자산·부채·수입·지출이 한 장부에서 이어집니다.',
    getStarted: '시작하기',
    logIn: '로그인',
    source: 'GitHub에서 소스 보기',
    sampleAccounts: {
      rent: '월세',
    },
    sampleTitles: {
      salary: '10월 급여',
      groceries: '주말 장보기',
      teamDinner: '팀 회식',
      subwayFare: '지하철 요금',
    },
    highlights: {
      entries: {
        title: '모든 거래를 두 쪽으로',
        body: '카드로 커피를 사면 식비가 늘고 카드 빚도 늘어납니다. Credebi는 두 쪽을 함께 기록해서 합계가 어긋나는 일이 없습니다. 복식부기는 "돈은 사라지지 않고 옮겨 갈 뿐"이라는 생각입니다. 어디서 왔는지와 어디로 갔는지를 함께 적으면, 장부가 스스로 맞는지 확인해 줍니다.',
      },
      trend: {
        title: '순자산이 자라는 모습',
        body: '매달 말 자산과 부채, 그 차이인 순자산을 그래프로 봅니다. 기록만 하면 계산은 알아서 됩니다.',
      },
      statement: {
        title: '이번 달 얼마 벌고 얼마 썼나',
        body: '수입과 지출을 계정별로 모아 이번 달 남은 돈을 보여 줍니다. 그룹으로 묶어 큰 흐름만 볼 수도 있습니다.',
      },
    },
  },
  consentPage: {
    title: '애플리케이션 연결',
    statedName: '애플리케이션이 스스로 밝힌 이름이며, Credebi가 확인하지 않았습니다',
    returnsTo: '결정한 뒤 돌아갈 곳',
    asks: '요청하는 권한',
    scopes: {
      read: '장부 읽기',
      write: '장부 쓰기',
    },
    approve: '허용',
    deny: '거부',
    untrusted:
      '이 연결 요청은 신뢰할 수 없어 애플리케이션에 아무것도 보내지 않았습니다. 이 페이지를 닫고 애플리케이션에서 다시 연결해 주세요.',
  },
  testSignIn: {
    title: '테스트 로그인',
    identifier: '식별자',
    accountsStartOn: '계정 시작일',
    submit: '로그인',
  },
  sidebar: {
    ariaLabel: '사이드바',
    menu: '메뉴',
    entries: '거래 입력',
    entrySearch: '거래 검색',
    incomeStatement: '손익계산서',
    budget: '예산',
    assetsAndLiabilities: '자산·부채',
    assetsAndLiabilitiesTrend: '자산·부채 추이',
    settings: '설정',
    contact: '문의하기',
    signOut: '로그아웃',
  },
  entriesPage: {
    title: '거래 입력',
  },
  settingsPage: {
    title: '설정',
    entryFormMode: '거래 입력 방식',
    entryFormModes: {
      'two-line': '2행 방식',
      'multi-line': '다행 방식',
    },
    entryFormModeDescriptions: {
      'two-line': '차변 계정과 대변 계정 하나씩, 하나의 금액을 공유합니다.',
      'multi-line': '차변과 대변이 여러 행을 가지며 각 행에 금액을 설정합니다.',
    },
    notSaved: '저장에 실패했습니다. 다시 시도해 주세요.',
    languageNotSaved: '저장에 실패했습니다. 다시 시도해 주세요.',
  },
  statementTable: {
    account: '계정',
    amount: '금액',
  },
  sectionState: {
    loading: '{section} 불러오는 중...',
    unavailable: '지금은 이 섹션을 불러올 수 없습니다.',
    tryAgain: '다시 시도',
  },
  connectionsSection: {
    title: '연결',
    emptyTitle: 'AI 애플리케이션 연결하기',
    emptyBody: 'AI 애플리케이션에서 장부를 조회하고 관리할 수 있습니다.',
    startConnecting: '연결 시작하기',
    addConnection: '연결 추가',
    addConnectionText: '+ 연결 추가',
    dialogTitle: 'AI 애플리케이션 연결',
    close: '닫기',
    copyStep: 'MCP URL 복사',
    mcpUrl: 'MCP URL',
    copy: '복사',
    copied: '복사됨',
    copiedStatus: 'MCP URL을 복사했습니다.',
    copyRefused: '브라우저에서 클립보드 복사를 허용하지 않았습니다. 선택된 MCP URL을 직접 복사해 주세요.',
    clientStep: '애플리케이션에 추가',
    clients: {
      claude: 'Claude',
      chatgpt: 'ChatGPT',
    },
    guidance: {
      claudeApps: 'claude.ai나 Claude 데스크톱 앱에서 MCP URL로 맞춤 커넥터를 추가하세요.',
      claudeAppsHelp: '맞춤 커넥터(Claude 도움말)',
      claudeCode: 'Claude Code에서는 다음 명령을 실행한 뒤 /mcp에서 인증하세요.',
      claudeCodeHelp: 'MCP(Claude Code 문서)',
      chatgpt: 'ChatGPT 설정의 앱에서 개발자 모드를 켠 뒤 MCP URL로 앱을 만들고 OAuth를 선택하세요.',
      chatgptHelp: '개발자 모드(OpenAI 도움말)',
    },
    approveStep: 'Credebi에 로그인하고 허용',
    approveBody:
      '애플리케이션이 Credebi 페이지를 엽니다. 로그인하고 요청한 권한을 확인한 뒤 허용하세요. 그러면 연결이 이 목록에 나타납니다.',
    scopes: {
      read: '장부 읽기',
      write: '장부 쓰기',
    },
    created: '연결한 날',
    lastUsed: '마지막 사용',
    revoke: '연결 해제',
    revokeNamed: '{client} 연결 해제',
    revokeTitle: '연결 해제',
    pending: '해제 중...',
    cancel: '취소',
    notRevoked: '지금은 연결을 해제하지 못해 연결이 그대로 유지됩니다. 다시 시도해 주세요.',
  },
  contactPage: {
    title: '문의하기',
    description: '답장은 회원님의 이메일로 도착합니다.',
    label: '내용',
    send: '보내기',
    sending: '보내는 중...',
    sent: '보냈습니다.',
    empty: '내용을 입력하세요.',
    tooLong: '5000자 이내로 입력하세요.',
    failed: '보내지 못했습니다. 내용은 그대로 남아 있습니다. 다시 시도해 주세요.',
  },
  deletionSection: {
    title: '내 데이터 삭제',
    description: '나와 내 모든 데이터를 즉시, 영구적으로 삭제합니다.',
    open: '데이터 삭제',
    dialogTitle: '데이터 모두 삭제',
    consequence: '내 거래, 계정, 설정, 연결이 삭제되며 되돌릴 수 없습니다.',
    confirm: '모두 삭제',
    pending: '삭제 중...',
    cancel: '취소',
    notDeleted: '지금은 데이터를 삭제하지 못해 모두 그대로 남아 있습니다. 다시 시도해 주세요.',
  },
  accountsSection: {
    title: '계정',
    ended: '종료된 계정, {name}',
    endedPeriod: '<first>{start}</first> ~ <last>{end}</last>',
    showEnded: '종료된 계정 표시',
    addAccount: '계정 추가',
    addAccountText: '+ 계정',
    addAccountTo: '{name}에 계정 추가',
    addGroup: '그룹 추가',
    addGroupText: '+ 그룹',
    edit: '수정',
    delete: '삭제',
    move: '{name} 이동',
    startsOn: '<day>{date}</day> 시작',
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
      NOT_FOUND: '계정이나 그룹이 더 이상 없어 이동을 되돌렸습니다. 페이지를 새로 고쳐 주세요.',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: signedOutOfChart,
    },
    drag: {
      instructions:
        '포인터로 손잡이를 끌어 계정이나 그룹을 옮깁니다. 계정 수정의 그룹 항목으로도 계정을 옮길 수 있습니다.',
      pickedUp: '{name}을(를) 집었습니다',
      wouldGo: '{name}이(가) {place} 놓입니다',
      went: '{name}을(를) {place} 옮겼습니다',
      into: '{group} 안에',
      intoBefore: '{group} 안의 {sibling} 앞에',
      before: '{sibling} 앞에',
      lastIn: '{accountType}의 맨 끝에',
      stays: '{name}은(는) 제자리에 있게 됩니다',
      overNothing: '{name}을(를) 놓을 수 있는 곳이 아닙니다',
      putBack: '{name}을(를) 원래 자리로 되돌렸습니다',
    },
  },
  fixedMark: {
    said: '고정',
  },
  accountDialog: {
    addTitle: '계정 추가',
    editTitle: '계정 수정',
    addGroupTitle: '그룹 추가',
    editGroupTitle: '그룹 수정',
    name: '이름',
    description: '설명',
    fixed: {
      expense: '고정비',
      revenue: '고정 수익',
    },
    fixedHelp: '달마다 금액이 거의 정해져 있으면 선택하세요. 지난 기간의 보고서에도 적용됩니다.',
    group: '그룹',
    noGroup: '그룹 없음',
    activeFrom: '사용 시작일',
    activeUntil: '사용 종료일',
    save: '저장',
    pending: '저장 중...',
    close: '닫기',
    addAnother: '계속 추가',
    added: '{name}을(를) 추가했습니다.',
    refusals: chartRefusals(
      'account',
      accountNotSaved,
      '저장에 실패했습니다. 같은 이름의 계정이 이미 있으니 다른 이름을 정하세요.',
      '저장에 실패했습니다. 이 사용 기간 밖의 날짜에 이 계정을 쓴 거래가 있습니다. 그 날짜가 사용 시작일과 사용 종료일 사이에 들도록 하세요.',
    ),
    groupRefusals: chartRefusals(
      'group',
      groupNotSaved,
      '저장에 실패했습니다. 이 계정 유형에 같은 이름의 그룹이 이미 있으니 다른 이름을 정하세요.',
    ),
  },
  deleteAccountDialog: {
    title: '계정 삭제',
    groupTitle: '그룹 삭제',
    confirm: '삭제',
    pending: '삭제 중...',
    cancel: '취소',
    budgets: '이 계정의 예산도 함께 삭제됩니다.',
    refusals: deleteRefusals(
      'account',
      '등록된 거래에서 이 계정을 사용하고 있어 삭제하지 못했습니다. 더 사용하지 않으려면 대신 사용 종료일을 정하세요.',
    ),
    groupRefusals: deleteRefusals(
      'group',
      '그룹에 아직 계정이 있어 삭제하지 못했습니다. 계정을 먼저 그룹 밖으로 옮기거나 삭제하세요.',
    ),
  },
  entrySearchPage: {
    heading: '거래 검색',
  },
  periodStep: {
    previous: '이전 기간',
    next: '다음 기간',
  },
  dayRange: {
    from: '시작일',
    to: '종료일',
  },
  monthRange: {
    from: '시작 월',
    to: '종료 월',
  },
  entrySearch: {
    title: '거래 검색',
    account: '계정',
    anyAccount: '모든 계정',
    accountOption: '{name}, {type}',
    noAccountMatches: '일치하는 계정이 없습니다',
    clearAccount: '계정 지우기',
    accountNotChosen: '목록에서 계정을 선택하거나, 모든 계정을 검색하려면 입력란을 비우세요.',
    entryTitle: '내용',
    memo: '메모',
    submit: '검색',
    submitPending: '검색 중...',
    limitReached: '{newest}부터 {oldest}까지 거래 {limit}건을 표시했습니다.',
    limitMessage: '{newest}부터 {oldest}까지 표시했으며 일치하는 거래가 더 있습니다. 더 이전 거래를 보려면 종료일을 {oldest}까지로 하여 다시 검색하세요.',
    results: '결과',
    matchCount: '{count, number}건',
    nothingMatched: '조건에 맞는 거래가 없습니다.',
    refused:
      '검색 조건을 확인해 주세요. 유효한 날짜를 입력하고, 시작일은 종료일 이전 또는 같은 날로 지정해 주세요. 계정은 목록에서 선택하고, 내용은 40자, 메모는 200자 이내로 입력해 주세요.',
  },
  budgetPage: {
    title: '예산',
  },
  budget: {
    form: '예산 기간',
    show: '조회',
    showPending: '조회 중...',
    summary: '요약',
    budget: '예산',
    actual: '실적',
    difference: '차이',
    percentage: '비율',
    lastMonth: '지난달 실적',
    fill: '지난달 예산 가져오기',
    totalRevenue: '수익 합계',
    totalExpense: '비용 합계',
    netIncome: '순이익',
    plan: '예산 계획',
    save: '저장',
    cancel: '취소',
    amountOf: '{account} 예산',
    invalidAmount: '0 이상의 정수를 입력해 주세요.',
    notSaved: '예산이 저장되지 않았습니다. 다시 시도해 주세요.',
    saveRefused: '이 달에는 더 이상 예산을 세울 수 없는 계정이 있어 예산이 저장되지 않았습니다. 그 계정의 금액을 지우고 다시 저장해 주세요.',
    signedOut: '로그아웃되었습니다. 예산을 저장하려면 다시 로그인하세요.',
    saving: '저장 중...',
    tooLarge: '수익 합계나 비용 합계가 입력할 수 있는 금액의 한도를 넘었습니다. 금액을 줄여야 저장할 수 있습니다.',
    refused: '예산을 표시하지 못했습니다. 월을 확인해 주세요. 하나의 연월이어야 합니다.',
    periodRefused: '예산을 표시하지 않았습니다. 기간을 확인하세요. 각 값은 달력상의 월이어야 하고, 시작 월은 종료 월보다 늦을 수 없으며, 기간은 최대 {most}개월입니다.',
  },
  incomeStatementPage: {
    title: '손익계산서',
  },
  assetsAndLiabilitiesPage: {
    title: '자산·부채',
  },
  assetsAndLiabilities: {
    reportDate: '기준일',
    date: '날짜',
    show: '조회',
    showPending: '조회 중...',
    totals: '합계',
    totalAssets: '자산 합계',
    shareOfTotalAssets: '자산 합계 대비 비중',
    totalLiabilities: '부채 합계',
    shareOfTotalLiabilities: '부채 합계 대비 비중',
    netWorth: '순자산',
    refused: '자산·부채를 표시하지 않았습니다. 날짜를 확인하세요. 달력상의 하루여야 합니다.',
  },
  assetsAndLiabilitiesTrendPage: {
    title: '자산·부채 추이',
  },
  assetsAndLiabilitiesTrend: {
    range: '추이 기간',
    show: '조회',
    showPending: '조회 중...',
    lines: '선',
    month: '월',
    nothingRecorded: '이 기간의 마지막 달까지 기록된 내용이 아직 없습니다.',
    refused:
      '자산·부채 추이를 표시하지 않았습니다. 기간을 확인하세요. 각 값은 달력상의 월이어야 하고, 시작 월은 종료 월보다 늦을 수 없으며, 기간은 최대 {most}개월입니다.',
  },
  incomeStatement: {
    period: '조회 기간',
    show: '조회',
    showPending: '조회 중...',
    totals: '합계',
    totalRevenue: '수익 합계',
    shareOfTotalRevenue: '수익 합계 대비 비중',
    fixedRevenue: '고정 수익',
    variableRevenue: '변동 수익',
    totalExpense: '비용 합계',
    shareOfTotalExpense: '비용 합계 대비 비중',
    fixedExpense: '고정비',
    variableExpense: '변동비',
    netIncome: '순이익',
    refused:
      '손익계산서를 표시하지 않았습니다. 날짜 범위를 확인하세요. 각 날짜는 달력상의 날짜여야 하며, 시작일은 종료일보다 늦을 수 없습니다.',
  },
  datePresets: {
    choosePeriod: '기간 선택',
    yearsRange: '{first}\u2013{last}',
    previousYears: '이전',
    nextYears: '다음',
    close: '닫기',
    categories: {
      year: '연도',
      quarter: '분기',
      month: '월',
      relative: '상대 기간',
    },
    quarter: '{quarter}분기',
    month: '{month}월',
    periodOfYear: '{year}년 {period}',
    current: {
      year: '{name}, 올해',
      quarter: '{name}, 이번 분기',
      month: '{name}, 이번 달',
    },
    matrix: {
      last: '지난 기간',
      around: '전후',
      next: '다음 기간',
      length: '{months}개월',
    },
    relative: {
      last: '지난 {months}개월',
      next: '다음 {months}개월',
      around: '±{months}개월',
    },
  },
  dayInput: {
    chooseDate: '날짜 선택',
    calendar: '달력',
    previousMonth: '이전 달',
    nextMonth: '다음 달',
    chooseMonthAndYear: '연월 선택',
    close: '닫기',
    weekdays: {
      sun: '일',
      mon: '월',
      tue: '화',
      wed: '수',
      thu: '목',
      fri: '금',
      sat: '토',
    },
    invalid: '날짜를 YYYYMMDD 형식으로 입력하세요',
  },
  monthInput: {
    chooseMonth: '월 선택',
    previousYear: '이전 연도',
    nextYear: '다음 연도',
    close: '닫기',
    invalid: '월을 YYYYMM 형식으로 입력하세요',
  },
  heldForm: {
    loading: '불러오는 중…',
  },
  entryForm: {
    title: '새 거래',
    date: '날짜',
    entryTitle: '내용',
    memo: '메모',
    chooseAccount: '계정을 선택해주세요',
    submit: '거래 추가',
    pending: '추가 중...',
    unbalanced,
    unavailable: '지금은 거래를 저장할 수 없습니다. 다시 시도해 주세요.',
    signedOut: '로그아웃되었습니다. 거래를 추가하려면 다시 로그인하세요.',
    titleTooLong: '거래를 추가하지 못했습니다. 내용은 40자 이내여야 합니다.',
    memoTooLong: '거래를 추가하지 못했습니다. 메모는 200자 이내여야 합니다.',
  },
  repeatedEntry: {
    title: '같은 거래를 다시 추가할까요?',
    message: '가장 최근에 저장된 거래와 내용이 같습니다.',
    cancel: '취소',
    confirm: '다시 추가',
  },
  amountField: {
    calculated: '금액: {amount}',
    invalid: '0보다 큰 정수를 입력해 주세요.',
    clear: '금액 지우기',
  },
  twoLineForm: {
    debitAccount: '차변 계정',
    creditAccount: '대변 계정',
    amount: '금액',
    invalid: '거래를 추가하지 못했습니다. 날짜, 내용, 메모, 두 계정, 금액을 확인하세요.',
  },
  multiLineForm: {
    debitAccounts: '차변 계정',
    creditAccounts: '대변 계정',
    amount: '금액',
    invalid: '거래를 추가하지 못했습니다. 날짜, 내용, 메모, 각 행을 확인하세요.',
    remove: '삭제',
    debitTotal: '차변 합계',
    creditTotal: '대변 합계',
    difference: '차액',
    fillDifference: '차액 채우기',
    tooLarge: '이 금액들의 합이 한 금액에 담을 수 있는 한도를 넘습니다.',
  },
  notActiveOnDay: {
    mark: '이 날짜에 활성화되지 않은 계정',
    multiLine: {
      notAdded:
        '거래를 추가하지 못했습니다. {side} {account}은(는) 이 날짜에 활성화되지 않은 계정입니다. 그 행을 지우거나, 그 계정이 활성화되어 있는 날짜를 고르세요.',
      notSaved:
        '거래를 저장하지 못했습니다. {side} {account}은(는) 이 날짜에 활성화되지 않은 계정입니다. 그 행을 지우거나, 그 계정이 활성화되어 있는 날짜를 고르세요.',
      explanation:
        '{account}은(는) 사용 기간 안에서만 쓸 수 있습니다. 날짜를 바꾸거나, 행을 지우거나, <settings>설정</settings>에서 기간을 바꾸세요.',
    },
    twoLine: {
      notAdded:
        '거래를 추가하지 못했습니다. {account}은(는) 이 날짜에 활성화되지 않은 계정입니다. 다른 계정을 고르거나, 그 계정이 활성화되어 있는 날짜를 고르세요.',
      notSaved:
        '거래를 저장하지 못했습니다. {account}은(는) 이 날짜에 활성화되지 않은 계정입니다. 다른 계정을 고르거나, 그 계정이 활성화되어 있는 날짜를 고르세요.',
      explanation:
        '{account}은(는) 사용 기간 안에서만 쓸 수 있습니다. 날짜를 바꾸거나, 다른 계정을 고르거나, <settings>설정</settings>에서 기간을 바꾸세요.',
    },
  },
  needsMultiLineMode: {
    mark: '다행 방식 필요',
    explanation:
      '내용이 {title}인 최근 거래는 차변이나 대변 한쪽에 행이 둘 이상이라 아무것도 채우지 못했습니다. 차변 계정과 대변 계정을 골라 직접 작성하거나, <settings>설정</settings>에서 거래 입력 방식을 바꿔 모든 행을 채우세요.',
    templateExplanation:
      '자주 쓰는 거래 {title}은(는) 차변이나 대변 한쪽에 행이 둘 이상이라 아무것도 채우지 못했습니다. <settings>설정</settings>에서 거래 입력 방식을 바꿔 모든 행을 채우세요.',
  },
  helpTip: {
    about: '{subject} 설명',
  },
  accountSheet: {
    title: '계정 선택',
    done: '완료',
    close: '닫기',
    find: '계정 검색',
    noMatch: '"{query}"에 맞는 계정이 없습니다.',
    suggested: '추천',
    increase: '증가',
    decrease: '감소',
    typeDirection: '{type}, {direction}',
    noActiveAccount: '이 날짜에 사용하는 계정이 없습니다.',
    settingsLink: '설정에서 계정의 사용 기간 바꾸기',
    add: {
      debit: '차변 계정 추가',
      credit: '대변 계정 추가',
    },
    choose: {
      debit: '차변 계정 선택',
      credit: '대변 계정 선택',
    },
  },
  entryList: {
    actions: '거래 작업',
    title: '거래 내역',
    empty: '아직 거래가 없습니다.',
    total: '합계',
    line: '{account}, {type}, {direction}',
    expand: '{date} {entry} 펼치기',
    select: '{date} {entry} 선택',
    showMore: '더 보기',
    loading: '거래를 더 불러오는 중...',
    retry: '다시 시도',
    loadingAnnouncement: '거래를 더 불러오는 중입니다.',
    loaded: '거래를 더 불러왔습니다.',
    failed: '거래를 더 불러오지 못했습니다.',
    limitReached: '최근 거래 {limit}건을 표시했습니다.',
    limitMessage: '최근 거래 {limit}건입니다. 이전 거래는 <search>거래 검색</search>에서 찾을 수 있습니다.',
    selection: {
      title: '선택',
      count: '{count}건 선택됨',
      selectAll: '{count}건 모두 선택',
      accounts: '계정 {count}개',
      announced: '{count}건 선택됨, 선택 합계 {total}',
      announcedUnavailable: '{count}건 선택됨, 선택 합계를 표시할 수 없음',
      unavailable: '선택 합계를 표시할 수 없습니다',
      total: '선택 합계',
      clear: '선택 해제',
      actions: '작업',
      delete: '선택한 거래 {count}건 삭제',
      deleteTitle: '거래 {count}건을 삭제할까요?',
      deleted: '거래 {count}건을 삭제했습니다.',
      refused: '아무것도 삭제하지 않았습니다. 다음 거래는 이미 삭제되었거나 없어서 선택에서 제외했습니다: {entries}',
      failed: '삭제하지 못했습니다. 아무것도 삭제되지 않았고 선택은 그대로입니다.',
    },
  },
  editEntry: {
    open: '수정',
    title: '거래 수정',
    close: '닫기',
    save: '저장',
    pending: '저장 중...',
    refusals: {
      INVALID_INPUT:
        '거래를 저장하지 못했습니다. 날짜, 내용, 메모, 계정(각각 거래 날짜에 활성화된 계정이어야 합니다), 금액을 확인하세요.',
      UNBALANCED: unbalanced,
      NOT_FOUND: entryGone,
      CONFLICT: entryChangedElsewhere,
      DEPENDENCY_UNAVAILABLE: '지금은 거래를 저장할 수 없습니다. 다시 시도해 주세요.',
      UNAUTHENTICATED: '로그아웃되었습니다. 거래를 수정하려면 다시 로그인하세요.',
      NAME_TAKEN: entryNotSavedCheck,
      IN_USE: entryNotSavedCheck,
      TITLE_TOO_LONG: '거래를 저장하지 못했습니다. 내용은 40자 이내여야 합니다.',
      MEMO_TOO_LONG: '거래를 저장하지 못했습니다. 메모는 200자 이내여야 합니다.',
      MESSAGE_TOO_LONG: entryNotSavedCheck,
      LIMIT_REACHED: entryNotSavedCheck,
      INVALID_AMOUNT: entryNotSavedCheck,
    },
  },
  entryTemplates: {
    open: '자주 · 반복 거래',
    openDue: '자주 · 반복 거래, 등록할 거래 {count}건',
    title: '자주 · 반복 거래',
    close: '닫기',
    empty: '자주 입력하는 거래를 관리하세요.',
    tabs: {
      frequent: '자주 쓰는 거래',
      recurring: '반복 거래',
    },
    emptyRecurring: '주기적인 거래를 관리하세요.',
    every: {
      month: '매월',
      year: '매년',
    },
    due: {
      today: '오늘',
      overdue: '지남',
    },
    repeat: {
      label: '반복',
      none: '반복 안 함',
      month: '매월',
      year: '매년',
      firstDay: '첫 날짜',
      monthEnd: '월말',
      sameDay: '같은 날짜',
      lastDay: '그달 말일',
      weekend: '주말이면',
      stay: '그대로',
      before: '전 평일',
      after: '다음 평일',
      hint: {
        month: '내용이 같은 거래가 있으면 그 달 거래로 봅니다.',
        year: '내용이 같은 거래가 있으면 그 해 거래로 봅니다.',
      },
    },
    outOfDate:
      '지금은 목록을 새로 불러올 수 없어 최신 상태가 아닐 수 있습니다.',
    saveAs: '자주 쓰는 거래로 저장',
    saved: '자주 쓰는 거래로 저장했습니다.',
    add: '추가',
    addTitle: '자주 쓰는 거래 추가',
    edit: '수정',
    delete: '삭제',
    editTitle: '자주 쓰는 거래 수정',
    save: '저장',
    pending: '저장 중...',
    limitReached: '자주 쓰는 거래는 최대 {limit}개까지 둘 수 있습니다. 하나를 삭제한 뒤 저장하세요.',
    move: '{name} 이동',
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
      NOT_FOUND: '자주 쓰는 거래가 더 이상 없어 이동을 되돌렸습니다. 페이지를 새로 고쳐 주세요.',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: '로그아웃되었습니다. 자주 쓰는 거래의 순서를 바꾸려면 다시 로그인하세요.',
    },
    drag: {
      grip: '끌 수 있음',
      instructions:
        '손잡이에서 Space나 Enter를 누르면 자주 쓰는 거래를 집어 올리고, 화살표 키로 옮기고, Space나 Enter로 놓고, Escape로 되돌립니다. 포인터로 손잡이를 끌어도 됩니다. 다른 곳으로 포커스를 옮기면 되돌립니다.',
      pickedUp: '{name}을(를) 집었습니다',
      wouldGo: '{name}이(가) {place} 놓입니다',
      went: '{name}을(를) {place} 옮겼습니다',
      before: '{sibling} 앞에',
      last: '목록 맨 끝에',
      stays: '{name}은(는) 제자리에 있게 됩니다',
      overNothing: '{name}을(를) 놓을 수 있는 곳이 아닙니다',
      putBack: '{name}을(를) 원래 자리로 되돌렸습니다',
    },
    leftOut:
      '{count, plural, other {계정이 삭제되어 행 #개를 채우지 못했습니다. 계정을 골라 행을 다시 추가하세요.}}',
    lineHasNoAccount:
      '{count, plural, other {이 자주 쓰는 거래의 행 #개는 계정이 삭제되어 계정이 없습니다. 저장하면 해당 행은 빠집니다.}}',
    refusals: {
      INVALID_AMOUNT:
        '자주 쓰는 거래를 저장하지 못했습니다. 금액은 1000처럼 소수점이나 쉼표 없는 0보다 큰 정수여야 하며, 비워 둘 수도 있습니다.',
      INVALID_INPUT:
        '자주 쓰는 거래를 저장하지 못했습니다. 내용, 차변과 대변 각각 한 줄 이상, 모든 줄의 계정이 필요합니다.',
      UNBALANCED: '모든 금액을 입력했다면 차변과 대변이 같아야 합니다. 양쪽 금액을 확인하세요.',
      NOT_FOUND: '이 자주 쓰는 거래는 더 이상 없습니다. 페이지를 새로 고쳐 주세요.',
      CONFLICT: '지금은 자주 쓰는 거래를 저장할 수 없습니다. 다시 시도해 주세요.',
      DEPENDENCY_UNAVAILABLE: '지금은 자주 쓰는 거래를 저장할 수 없습니다. 다시 시도해 주세요.',
      UNAUTHENTICATED: '로그아웃되었습니다. 자주 쓰는 거래를 저장하려면 다시 로그인하세요.',
      NAME_TAKEN: '같은 내용의 자주 쓰는 거래가 이미 있습니다. 다른 내용을 입력하세요.',
      IN_USE: '자주 쓰는 거래를 저장하지 못했습니다. 내용, 메모, 계정, 금액을 확인하세요.',
      TITLE_TOO_LONG: '자주 쓰는 거래를 저장하지 못했습니다. 내용은 40자 이내여야 합니다.',
      MEMO_TOO_LONG: '자주 쓰는 거래를 저장하지 못했습니다. 메모는 200자 이내여야 합니다.',
      MESSAGE_TOO_LONG: '자주 쓰는 거래를 저장하지 못했습니다. 내용, 메모, 계정, 금액을 확인하세요.',
    },
  },
  discardChanges: {
    title: '저장하지 않은 내용을 버릴까요?',
    entry: '거래의 수정 내용이 저장되지 않았습니다. 계속 진행하면 수정 내용이 사라집니다.',
    newEntry: '저장하지 않은 거래가 있습니다. 페이지를 떠나면 입력한 내용이 사라집니다.',
    both: '수정 중인 거래와 새로 작성 중인 거래가 저장되지 않았습니다. 페이지를 떠나면 입력한 내용이 모두 사라집니다.',
    account: '계정의 수정 내용이 저장되지 않았습니다. 계속 진행하면 수정 내용이 사라집니다.',
    group: '그룹의 수정 내용이 저장되지 않았습니다. 계속 진행하면 수정 내용이 사라집니다.',
    newAccount: '저장하지 않은 계정이 있습니다. 계속 진행하면 입력한 내용이 사라집니다.',
    newGroup: '저장하지 않은 그룹이 있습니다. 계속 진행하면 입력한 내용이 사라집니다.',
    newTemplate: '저장하지 않은 자주 쓰는 거래가 있습니다. 계속 진행하면 입력한 내용이 사라집니다.',
    template: '이 자주 쓰는 거래의 수정 내용이 저장되지 않았습니다. 계속 진행하면 수정 내용이 사라집니다.',
    budgetPlan: '예산 계획의 수정 내용이 저장되지 않았습니다. 계속 진행하면 수정 내용이 사라집니다.',
    replacedByTemplate: '자주 쓰는 거래를 채우면 입력 중인 내용이 바뀝니다. 계속 진행하면 입력한 내용이 사라집니다.',
    several: '저장하지 않은 내용이 이 페이지에 있습니다. 계속 진행하면 입력한 내용이 사라집니다.',
    keep: '계속 작성',
    confirm: '버리기',
  },
  deleteEntryTemplate: {
    title: '자주 쓰는 거래 삭제',
    confirm: '삭제',
    pending: '삭제 중...',
    cancel: '취소',
    refusals: {
      NOT_FOUND: '이 자주 쓰는 거래는 더 이상 없습니다. 페이지를 새로 고쳐 주세요.',
      CONFLICT: '지금은 자주 쓰는 거래를 삭제할 수 없습니다. 다시 시도해 주세요.',
      DEPENDENCY_UNAVAILABLE: '지금은 자주 쓰는 거래를 삭제할 수 없습니다. 다시 시도해 주세요.',
      UNAUTHENTICATED: '로그아웃되었습니다. 자주 쓰는 거래를 삭제하려면 다시 로그인하세요.',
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
    open: '삭제',
    title: '거래 삭제',
    confirm: '삭제',
    pending: '삭제 중...',
    cancel: '취소',
    refusals: {
      INVALID_INPUT: entryNotDeleted,
      NOT_FOUND: entryGone,
      CONFLICT: entryChangedElsewhere,
      DEPENDENCY_UNAVAILABLE: '지금은 거래를 삭제할 수 없습니다. 다시 시도해 주세요.',
      UNBALANCED: entryNotDeleted,
      UNAUTHENTICATED: '로그아웃되었습니다. 거래를 삭제하려면 다시 로그인하세요.',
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
      name: '현금과 예금',
      description: '현금과 은행 예금을 모아 보는 그룹',
    },
    cash: {
      name: '현금',
      description: '지갑 등에 보관한 현금',
    },
    bankDeposits: {
      name: '은행 예금',
      description: '은행 계좌에 보관한 돈',
    },
    creditCardPayable: {
      name: '신용카드 미결제금',
      description: '신용카드로 사용하고 아직 갚지 않은 금액',
    },
    openingBalanceEquity: {
      name: '시작 잔액',
      description: '기록을 시작할 때 가진 자산과 부채의 차액',
    },
    salary: {
      name: '급여',
      description: '일한 대가로 받은 급여',
    },
    livingExpenses: {
      name: '생활비',
      description: '일상생활에 쓴 비용을 모아 보는 그룹',
    },
    food: {
      name: '식비',
      description: '식재료 구입과 외식에 쓴 돈',
    },
    transportation: {
      name: '교통비',
      description: '대중교통 등 이동에 쓴 돈',
    },
    otherLivingExpenses: {
      name: '기타 생활비',
      description: '별도 계정과목으로 나누지 않은 생활 지출',
    },
  },
  accountTypes: {
    asset: '자산',
    liability: '부채',
    equity: '자본',
    revenue: '수익',
    expense: '비용',
  },
  entryLine: {
    name: '{side} {account}',
  },
  sides: {
    debit: '차변',
    credit: '대변',
  },
} as const satisfies Catalogue;
