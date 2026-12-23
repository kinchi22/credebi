const productName = 'Credebi';
const accountNotSaved =
  'The account was not saved. A name is 1 to 40 characters, a description at most 200, and Active until cannot be before Active from.';
const groupNotSaved =
  'The group was not saved. A name is 1 to 40 characters, and a description at most 200.';

const notMoved =
  'That move was put back. An account moves only within its account type, and a group never into another group.';
const templateNotMoved = 'That move was put back, and nothing changed.';
const unmoved = 'That move could not be saved just now, so it was put back. Try again.';

function chartRefusals(
  node: 'account' | 'group',
  notSaved: string,
  nameTaken: string,
  inUse: string = notSaved,
) {
  const unsaved = `The ${node} could not be saved just now, so nothing changed. Try again.`;
  return {
    INVALID_INPUT: notSaved,
    NAME_TAKEN: nameTaken,
    IN_USE: inUse,
    TITLE_TOO_LONG: notSaved,
    MEMO_TOO_LONG: notSaved,
    MESSAGE_TOO_LONG: notSaved,
    LIMIT_REACHED: notSaved,
    INVALID_AMOUNT: notSaved,
    NOT_FOUND: `This ${node} is no longer here. Reload the page.`,
    CONFLICT: unsaved,
    DEPENDENCY_UNAVAILABLE: unsaved,
    UNBALANCED: notSaved,
    UNAUTHENTICATED: 'You are signed out. Sign in again to change your accounts.',
  } as const;
}

function deleteRefusals(node: 'account' | 'group', inUse: string) {
  const reload = `This ${node} could not be deleted. Reload the page and try again.`;
  const undeleted = `The ${node} could not be deleted just now, so nothing changed. Try again.`;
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
    NOT_FOUND: `This ${node} is no longer here. Reload the page.`,
    CONFLICT: undeleted,
    DEPENDENCY_UNAVAILABLE: undeleted,
    UNAUTHENTICATED: 'You are signed out. Sign in again to change your accounts.',
  } as const;
}

const templateNotDeleted =
  'This frequent entry could not be deleted. Reload the page and try again.';

export const en = {
  app: {
    name: productName,
    titleTemplate: `%s \u00B7 ${productName}`,
    description: 'Double-entry bookkeeping.',
  },
  language: {
    label: 'Language',
    names: {
      en: 'English',
      ko: '\uD55C\uAD6D\uC5B4',
      ja: '\u65E5\u672C\u8A9E',
    },
  },
  notFoundPage: {
    title: 'Page not found',
  },
  legalLinks: {
    label: 'Legal',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
  },
  legalPage: {
    effective: 'Effective date: {date}',
  },
  termsPage: {
    title: 'Terms of Service',
    intro: 'Credebi is an independently developed and operated double-entry bookkeeping service. These Terms set out the conditions governing its use.',
    asIs: {
      heading: 'Service Provision and Disclaimer',
      body: 'Credebi is provided as is, without warranties of any kind. Errors may occur during use, and the service operator is not liable for losses arising from the use of the service, including inaccurate balances or loss of data.',
    },
    changes: {
      heading: 'Service Changes and Discontinuation',
      body: 'The service, in whole or in part, may be modified, suspended, or discontinued without prior notice. Users are encouraged to keep independent copies of important data.',
    },
    conduct: {
      heading: 'Prohibited Activities',
      intro: 'Credebi may only be used to manage your own financial records. The following activities are prohibited:',
      items: {
        unlawful: 'Using the service for unlawful purposes.',
        othersData: 'Attempting to access or modify another user\'s data without authorization.',
        disrupt: 'Disrupting the service, placing excessive load on it, or probing for security vulnerabilities.',
        automate: 'Accessing the service through automated tools other than MCP clients you have connected yourself.',
      },
    },
  },
  privacyPage: {
    title: 'Privacy Policy',
    intro: 'This Privacy Policy explains what information Credebi collects and how that information is used and managed.',
    collected: {
      heading: 'Information We Collect',
      intro: 'Credebi collects and stores the following information to provide its services:',
      items: {
        google: 'The email address, name, and unique identifier (Google ID) associated with the Google account used to sign in.',
        books: 'Bookkeeping accounts, transaction records, and service settings.',
        clients: 'Information about connected MCP clients and their granted access permissions.',
      },
    },
    why: {
      heading: 'How We Use Information',
      intro: 'Collected information is used for the following purposes:',
      items: {
        google: 'User identification, authentication, and responding to inquiries.',
        books: 'Storing and accessing bookkeeping records and providing financial reports.',
        clients: 'Enabling access through MCP clients and managing their connections.',
      },
    },
    processors: {
      heading: 'Third-Party Services',
      intro: 'Credebi uses the following third-party services. Each processes user information only as necessary to provide its respective functionality.',
      items: {
        google: 'Google: User authentication.',
        vercel: 'Vercel: Application hosting.',
        neon: 'Neon: Database hosting.',
        resend: 'Resend: Email delivery for user inquiries.',
      },
    },
    cookies: {
      heading: 'Use of Cookies',
      intro: 'Credebi uses only cookies necessary to provide the service. No cookies are used to track user activity.',
      items: {
        session: 'session: Maintains the user\'s signed-in session.',
        language: 'locale: Stores language preferences.',
        signInPending: 'sign_in_pending: Retains information required for Google sign-in for ten minutes and is used only when completing the sign-in process.',
      },
    },
    notSold: {
      heading: 'No Data Sales or Advertising',
      body: 'Credebi does not sell user information or use it for advertising purposes.',
    },
    deletion: {
      heading: 'Account and Data Deletion',
      body: 'Users may delete their accounts and all associated information through Settings. Account deletion takes effect immediately, and deleted accounts and data cannot be restored.',
      backupsNote: 'However, some data may remain in backups for the retention periods described below.',
    },
    backups: {
      heading: 'Backups and Data Retention',
      body: 'Deleted data may remain in database backups for the duration of the database provider\'s recovery window, which is a few hours.',
      longer: 'Data may also remain for longer periods in the following operational backups:',
      items: {
        snapshot: 'Backups created before database changes involving operational risk: retained until replaced by the next backup.',
        recovery: 'Copies created for data recovery: retained until the recovery process is complete.',
      },
      closing: 'Any remaining data in these backups is deleted once the applicable retention period ends.',
    },
    contact: {
      heading: 'Contact',
      body: 'For questions about data handling or the use of Credebi, users may contact the service operator through the <contact>Contact</contact> page after signing in.',
      delivery: 'Messages are delivered to the operator by email together with the user\'s email address for correspondence. No separate copy is stored within the Credebi service.',
    },
  },
  signInPage: {
    title: 'Sign in',
    google: 'Sign in with Google',
    failed: 'Signing in did not work. Try again.',
    agreement:
      'By signing in, you agree to the <terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.',
  },
  landingPage: {
    headline: 'See where your money came from, and where it went.',
    valueProposition:
      'Record every transaction on two sides and your balances always add up, with assets, liabilities, income and spending in one set of books.',
    getStarted: 'Get started',
    logIn: 'Log in',
    source: 'View the source on GitHub',
    sampleTitles: {
      salary: 'October salary',
      groceries: 'Weekend groceries',
      teamDinner: 'Team dinner',
      subwayFare: 'Subway fare',
    },
    highlights: {
      entries: {
        title: 'Every transaction, both sides',
        body: 'Buy a coffee by card and your food spending goes up, and so does what you owe the card. Credebi records both, so the totals never drift. Double-entry bookkeeping is one idea: money never disappears, it only moves. Write down where it came from and where it went, and the books check themselves.',
      },
      trend: {
        title: 'Watch your net worth grow',
        body: 'See assets, liabilities and the difference between them at the end of every month. You record; the arithmetic is done for you.',
      },
      statement: {
        title: 'What came in, what went out',
        body: 'Income and spending, totalled by account, show what is left this month. Group accounts to see only the big picture.',
      },
    },
  },
  consentPage: {
    title: 'Connect an application',
    statedName: 'The name it gives itself, not verified by Credebi',
    returnsTo: 'Sends you back to',
    asks: 'It asks to',
    scopes: {
      read: 'Read your books',
      write: 'Post, correct and delete entries',
    },
    approve: 'Approve',
    deny: 'Deny',
    untrusted:
      'This connection request cannot be trusted, so nothing was sent back to the application. Close this page and connect again from the application.',
  },
  testSignIn: {
    title: 'Test sign-in',
    identifier: 'Identifier',
    accountsStartOn: 'Accounts start on',
    submit: 'Sign in',
  },
  sidebar: {
    ariaLabel: 'Sidebar',
    menu: 'Menu',
    entries: 'Entries',
    entrySearch: 'Entry search',
    incomeStatement: 'Income statement',
    assetsAndLiabilities: 'Assets and liabilities',
    assetsAndLiabilitiesTrend: 'Assets and liabilities trend',
    settings: 'Settings',
    contact: 'Contact',
    signOut: 'Sign out',
  },
  entriesPage: {
    title: 'Entries',
  },
  settingsPage: {
    title: 'Settings',
    entryFormMode: 'Entry form mode',
    entryFormModes: {
      'two-line': 'Two-line mode',
      'multi-line': 'Multi-line mode',
    },
    entryFormModeDescriptions: {
      'two-line': 'One debit account, one credit account, one amount.',
      'multi-line': 'Two or more entry lines, each on its own side.',
    },
    notSaved: 'Your choice was not saved, so your Entry form mode is unchanged. Try again.',
    languageNotSaved: 'Your choice was not saved, so your Language is unchanged. Try again.',
  },
  statementTable: {
    account: 'Account',
    amount: 'Amount',
  },
  sectionState: {
    loading: 'Loading {section}...',
    unavailable: 'This section could not be loaded just now.',
    tryAgain: 'Try again',
  },
  connectionsSection: {
    title: 'Connections',
    emptyTitle: 'Connect an AI application',
    emptyBody: 'An AI application reads your books and posts entries.',
    startConnecting: 'Start connecting',
    addConnection: 'Add connection',
    addConnectionText: '+ Add connection',
    dialogTitle: 'Connect an AI application',
    close: 'Close',
    copyStep: 'Copy the MCP URL',
    mcpUrl: 'MCP URL',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: 'MCP URL copied.',
    copyRefused: 'Your browser did not allow copying to the clipboard. The MCP URL is selected: copy it yourself.',
    clientStep: 'Add it to your application',
    clients: {
      claude: 'Claude',
      chatgpt: 'ChatGPT',
    },
    guidance: {
      claudeApps: 'In claude.ai or the Claude desktop app, add a custom connector with the MCP URL.',
      claudeAppsHelp: 'Custom connectors in Claude Help',
      claudeCode: 'In Claude Code, run this command, then authenticate from /mcp:',
      claudeCodeHelp: 'MCP in the Claude Code docs',
      chatgpt: 'In ChatGPT settings, turn on developer mode under Apps, then create an app with the MCP URL and choose OAuth.',
      chatgptHelp: 'Developer mode in OpenAI Help',
    },
    approveStep: 'Sign in and approve',
    approveBody:
      'Your application opens a Credebi page where you sign in, review what it asks for and approve. The connection then appears in this list.',
    scopes: {
      read: 'Read your books',
      write: 'Post, correct and delete entries',
    },
    created: 'Created',
    lastUsed: 'Last used',
    revoke: 'Revoke',
    revokeNamed: 'Revoke {client}',
    revokeTitle: 'Revoke connection',
    pending: 'Revoking...',
    cancel: 'Cancel',
    notRevoked: 'The connection could not be revoked just now, so it still works. Try again.',
  },
  contactPage: {
    title: 'Contact',
    description: 'The reply comes to your email.',
    label: 'Message',
    send: 'Send',
    sending: 'Sending...',
    sent: 'Sent.',
    empty: 'Write a message first.',
    tooLong: 'Keep it to 5000 characters.',
    failed: 'Not sent. Your text is still here. Try again.',
  },
  deletionSection: {
    title: 'Delete your data',
    description: 'This deletes you and everything that is yours, at once and for good.',
    open: 'Delete data',
    dialogTitle: 'Delete all your data',
    consequence: 'Your entries, accounts, settings and connections are deleted. This cannot be undone.',
    confirm: 'Delete everything',
    pending: 'Deleting...',
    cancel: 'Cancel',
    notDeleted: 'Your data could not be deleted just now, so it is all still here. Try again.',
  },
  accountsSection: {
    title: 'Accounts',
    ended: 'Ended, {name}',
    endedPeriod: '<first>{start}</first> ~ <last>{end}</last>',
    showEnded: 'Show ended accounts',
    addAccount: 'Add account',
    addAccountText: '+ Account',
    addAccountTo: 'Add account to {name}',
    addGroup: 'Add group',
    addGroupText: '+ Group',
    edit: 'Edit',
    delete: 'Delete',
    move: 'Move {name}',
    startsOn: 'Starts <day>{date}</day>',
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
      NOT_FOUND: 'That move was put back, because the account or group is no longer here. Reload the page.',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: 'You are signed out. Sign in again to change your accounts.',
    },
    drag: {
      instructions:
        'Drag a grip with a pointer to move its account or group. The Group field of Edit account also moves an account.',
      pickedUp: 'Picked up {name}',
      wouldGo: '{name} would go {place}',
      went: '{name} was moved {place}',
      into: 'into {group}',
      intoBefore: 'into {group}, before {sibling}',
      before: 'before {sibling}',
      lastIn: 'last in {accountType}',
      stays: '{name} would stay where it is',
      overNothing: '{name} is over no place it can be dropped',
      putBack: '{name} was put back where it was',
    },
  },
  accountDialog: {
    addTitle: 'Add account',
    editTitle: 'Edit account',
    addGroupTitle: 'Add group',
    editGroupTitle: 'Edit group',
    name: 'Name',
    description: 'Description',
    group: 'Group',
    noGroup: 'No group',
    activeFrom: 'Active from',
    activeUntil: 'Active until',
    save: 'Save',
    pending: 'Saving...',
    close: 'Close',
    addAnother: 'Add another',
    added: '{name} was added.',
    refusals: chartRefusals(
      'account',
      accountNotSaved,
      'The account was not saved. Another of your accounts has this name; choose another.',
      'The account was not saved, because an entry names it on a day outside this active period. Keep that day within Active from and Active until.',
    ),
    groupRefusals: chartRefusals(
      'group',
      groupNotSaved,
      'The group was not saved. Another group of this account type has this name; choose another.',
    ),
  },
  deleteAccountDialog: {
    title: 'Delete account',
    groupTitle: 'Delete group',
    confirm: 'Delete',
    pending: 'Deleting...',
    cancel: 'Cancel',
    refusals: deleteRefusals(
      'account',
      'The account was not deleted, because a shown entry names it. To stop using it, give it an end day in Active until instead.',
    ),
    groupRefusals: deleteRefusals(
      'group',
      'The group was not deleted, because it still holds accounts. Move them out of it or delete them first.',
    ),
  },
  entrySearchPage: {
    heading: 'Entry search',
  },
  dayRange: {
    from: 'From',
    to: 'To',
  },
  monthRange: {
    from: 'From month',
    to: 'To month',
  },
  entrySearch: {
    title: 'Search entries',
    account: 'Account',
    anyAccount: 'Any account',
    accountOption: '{name}, {type}',
    noAccountMatches: 'No account matches',
    clearAccount: 'Clear account',
    accountNotChosen: 'Choose an account from the list, or clear the field to search every account.',
    entryTitle: 'Description',
    memo: 'Memo',
    submit: 'Search',
    limitReached: 'Showing {limit} entries, from {newest} back to {oldest}.',
    limitMessage:
      'Showing {newest} back to {oldest}, and more entries match. To see older ones, search again with To on or before {oldest}.',
    results: 'Results',
    matchCount: '{count, plural, one {# entry} other {# entries}}',
    nothingMatched: 'Nothing matched what you asked for.',
    refused:
      'That search was not run. Check the day range -- each day is a calendar day, and From cannot be later than To -- that the account is one of those listed, and that the Description is at most 40 characters and the Memo at most 200.',
  },
  incomeStatementPage: {
    title: 'Income statement',
  },
  assetsAndLiabilitiesPage: {
    title: 'Assets and liabilities',
  },
  assetsAndLiabilities: {
    reportDate: 'Report date',
    date: 'Date',
    show: 'Show',
    totals: 'Totals',
    totalAssets: 'Total assets',
    shareOfTotalAssets: 'Share of total assets',
    totalLiabilities: 'Total liabilities',
    shareOfTotalLiabilities: 'Share of total liabilities',
    netWorth: 'Net worth',
    refused: 'That report was not shown. Check the date: it must be a single calendar day.',
  },
  assetsAndLiabilitiesTrendPage: {
    title: 'Assets and liabilities trend',
  },
  assetsAndLiabilitiesTrend: {
    range: 'Trend range',
    show: 'Show',
    lines: 'Lines',
    month: 'Month',
    nothingRecorded: 'Nothing recorded yet on or before the last month of this range.',
    refused:
      'That trend was not shown. Check the months: each is a calendar month, From month cannot be later than To month, and the range covers at most {most} months.',
  },
  incomeStatement: {
    period: 'Statement period',
    show: 'Show',
    totals: 'Totals',
    totalRevenue: 'Total revenue',
    shareOfTotalRevenue: 'Share of total revenue',
    totalExpense: 'Total expenses',
    shareOfTotalExpense: 'Share of total expenses',
    netIncome: 'Net income',
    refused:
      'That statement was not shown. Check the day range: each day is a calendar day, and From cannot be later than To.',
  },
  datePresets: {
    choosePeriod: 'Choose a period',
    yearsRange: '{first}\u2013{last}',
    previousYears: 'Previous',
    nextYears: 'Next',
    close: 'Close',
    categories: {
      year: 'Year',
      quarter: 'Quarter',
      month: 'Month',
      relative: 'Relative',
    },
    quarter: 'Q{quarter}',
    month:
      '{month, plural, =1 {Jan} =2 {Feb} =3 {Mar} =4 {Apr} =5 {May} =6 {Jun} =7 {Jul} =8 {Aug} =9 {Sep} =10 {Oct} =11 {Nov} =12 {Dec} other {#}}',
    periodOfYear: '{period} {year}',
    current: {
      year: '{name}, current year',
      quarter: '{name}, current quarter',
      month: '{name}, current month',
    },
    matrix: {
      last: 'Last',
      around: 'Around',
      next: 'Next',
      length: '{months, plural, one {# month} other {# months}}',
    },
    relative: {
      last: 'Last {months, plural, one {# month} other {# months}}',
      next: 'Next {months, plural, one {# month} other {# months}}',
      around: '\u00B1{months, plural, one {# month} other {# months}}',
    },
  },
  dayInput: {
    chooseDate: 'Choose date',
    calendar: 'Calendar',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    chooseMonthAndYear: 'Choose month and year',
    close: 'Close',
    weekdays: {
      sun: 'S',
      mon: 'M',
      tue: 'T',
      wed: 'W',
      thu: 'T',
      fri: 'F',
      sat: 'S',
    },
    invalid: 'Enter a date as YYYYMMDD',
  },
  monthInput: {
    chooseMonth: 'Choose month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    close: 'Close',
    invalid: 'Enter a month as YYYYMM',
  },
  heldForm: {
    loading: 'Loading\u2026',
  },
  entryForm: {
    title: 'New entry',
    date: 'Date',
    entryTitle: 'Description',
    memo: 'Memo',
    chooseAccount: 'Choose an account',
    submit: 'Add entry',
    pending: 'Adding...',
    unbalanced: 'Debits and credits must balance. Check the amount on each side.',
    unavailable: 'The entry could not be saved just now. Try again.',
    signedOut: 'You are signed out. Sign in again to add an entry.',
    titleTooLong: 'The entry was not added. The Description can be at most 40 characters.',
    memoTooLong: 'The entry was not added. The Memo can be at most 200 characters.',
  },
  repeatedEntry: {
    title: 'Add the same entry again?',
    message: 'An identical entry is already saved as your most recent entry.',
    cancel: 'Cancel',
    confirm: 'Add again',
  },
  twoLineForm: {
    debitAccount: 'Debit account',
    creditAccount: 'Credit account',
    amount: 'Amount',
    invalid: 'The entry was not added. Check the date, the Description, the Memo, both accounts and the amount.',
  },
  multiLineForm: {
    debitAccounts: 'Debit accounts',
    creditAccounts: 'Credit accounts',
    amount: 'Amount',
    invalid: 'The entry was not added. Check the date, the Description, the Memo and each line.',
    remove: 'Remove',
    debitTotal: 'Debit total',
    creditTotal: 'Credit total',
    difference: 'Difference',
    fillDifference: 'Fill difference',
    tooLarge: 'These amounts add up to more than an amount can hold.',
  },
  notActiveOnDay: {
    mark: 'Not active on this day',
    multiLine: {
      notAdded:
        'The entry was not added. {side} {account} is not active on this day. Remove that line, or choose a day on which its account is active.',
      notSaved:
        'The entry was not saved. {side} {account} is not active on this day. Remove that line, or choose a day on which its account is active.',
      explanation:
        '{account} can be used only within its active period. Change the day, remove the line, or change the period in <settings>Settings</settings>.',
    },
    twoLine: {
      notAdded:
        'The entry was not added. {account} is not active on this day. Choose another account, or choose a day on which it is active.',
      notSaved:
        'The entry was not saved. {account} is not active on this day. Choose another account, or choose a day on which it is active.',
      explanation:
        '{account} can be used only within its active period. Change the day, choose another account, or change the period in <settings>Settings</settings>.',
    },
  },
  needsMultiLineMode: {
    mark: 'Needs Multi-line mode',
    explanation:
      'The last entry with the description {title} has more than one line on a side, so nothing was filled in. Choose a debit and a credit account to write this entry yourself, or change the Entry form mode in <settings>Settings</settings> to fill every line.',
    templateExplanation:
      'The frequent entry {title} has more than one line on a side, so nothing was filled in. Change the Entry form mode in <settings>Settings</settings> to fill every line.',
  },
  helpTip: {
    about: 'About {subject}',
  },
  accountSheet: {
    title: 'Choose accounts',
    done: 'Done',
    close: 'Close',
    find: 'Find an account',
    noMatch: 'No account matches "{query}".',
    suggested: 'Suggested',
    increase: 'Increase',
    decrease: 'Decrease',
    typeDirection: '{type}, {direction}',
    noActiveAccount: 'No account is active on this day.',
    settingsLink: 'Change when your accounts are active in Settings',
    add: {
      debit: 'Add debit account',
      credit: 'Add credit account',
    },
    choose: {
      debit: 'Choose debit account',
      credit: 'Choose credit account',
    },
  },
  entryList: {
    actions: 'Entry actions',
    title: 'Entries',
    empty: 'No entries yet.',
    total: 'Total',
    line: '{account}, {type}, {direction}',
    expand: 'Expand {date} {entry}',
    select: 'Select {date} {entry}',
    showMore: 'Show more',
    loading: 'Loading more entries...',
    retry: 'Try again',
    loadingAnnouncement: 'Loading more entries.',
    loaded: 'More entries loaded.',
    failed: 'More entries could not be loaded.',
    limitReached: 'Showing the {limit} most recent entries.',
    limitMessage: 'These are the {limit} most recent entries. To find older ones, use <search>Entry search</search>.',
    selection: {
      title: 'Selection',
      count: '{count} selected',
      selectAll: 'Select all {count}',
      accounts: '{count, plural, one {# account} other {# accounts}}',
      announced: '{count} selected, Selection total {total}',
      announcedUnavailable: '{count} selected, Selection total cannot be shown',
      unavailable: 'Selection total cannot be shown',
      total: 'Selection total',
      clear: 'Clear',
      actions: 'Actions',
      delete: '{count, plural, one {Delete # selected entry} other {Delete # selected entries}}',
      deleteTitle: '{count, plural, one {Delete # entry?} other {Delete # entries?}}',
      deleted: '{count, plural, one {# entry deleted.} other {# entries deleted.}}',
      refused: 'Nothing was deleted. These entries are already deleted or gone, and are no longer selected: {entries}',
      failed: 'The delete failed. Nothing was deleted, and the selection is kept.',
    },
  },
  editEntry: {
    open: 'Edit',
    title: 'Edit entry',
    close: 'Close',
    save: 'Save',
    pending: 'Saving...',
    refusals: {
      INVALID_INPUT:
        'The entry was not saved. Check the date, the Description, the Memo, the accounts -- each active on the entry\'s day -- and the amounts.',
      UNBALANCED: 'Debits and credits must balance. Check the amount on each side.',
      NOT_FOUND: 'This entry is no longer here. Reload the page.',
      CONFLICT: 'This entry was changed elsewhere, perhaps in another tab. Reload the page.',
      DEPENDENCY_UNAVAILABLE: 'The entry could not be saved just now. Try again.',
      UNAUTHENTICATED: 'You are signed out. Sign in again to edit an entry.',
      NAME_TAKEN: 'The entry was not saved. Check the date, the Description, the Memo, the accounts and the amounts.',
      IN_USE: 'The entry was not saved. Check the date, the Description, the Memo, the accounts and the amounts.',
      TITLE_TOO_LONG: 'The entry was not saved. The Description can be at most 40 characters.',
      MEMO_TOO_LONG: 'The entry was not saved. The Memo can be at most 200 characters.',
      MESSAGE_TOO_LONG: 'The entry was not saved. Check the date, the Description, the Memo, the accounts and the amounts.',
      LIMIT_REACHED: 'The entry was not saved. Check the date, the Description, the Memo, the accounts and the amounts.',
      INVALID_AMOUNT: 'The entry was not saved. Check the date, the Description, the Memo, the accounts and the amounts.',
    },
  },
  entryTemplates: {
    open: 'Frequent entries',
    title: 'Frequent entries',
    close: 'Close',
    empty:
      'Keep the entries you post often here. Press Manage, then Add, or choose Save as frequent entry from an entry\'s menu.',
    outOfDate:
      'This list could not be updated just now, so it may be out of date.',
    manage: 'Manage',
    done: 'Done',
    saveAs: 'Save as frequent entry',
    saved: 'Saved as a frequent entry.',
    add: 'Add',
    addTitle: 'Add frequent entry',
    edit: 'Edit',
    delete: 'Delete',
    editTitle: 'Edit frequent entry',
    save: 'Save',
    pending: 'Saving...',
    limitReached: 'You can keep at most {limit} frequent entries. Delete one to save another.',
    move: 'Move {name}',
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
      NOT_FOUND: 'That move was put back, because the frequent entry is no longer here. Reload the page.',
      CONFLICT: unmoved,
      DEPENDENCY_UNAVAILABLE: unmoved,
      UNAUTHENTICATED: 'You are signed out. Sign in again to reorder your frequent entries.',
    },
    drag: {
      grip: 'draggable',
      instructions:
        'Press Space or Enter on a grip to pick a frequent entry up, the arrow keys to move it, Space or Enter to drop it and Escape to put it back. A grip can also be dragged with a pointer. Moving focus elsewhere puts it back too.',
      pickedUp: 'Picked up {name}',
      wouldGo: '{name} would go {place}',
      went: '{name} was moved {place}',
      before: 'before {sibling}',
      last: 'last in the list',
      stays: '{name} would stay where it is',
      overNothing: '{name} is over no place it can be dropped',
      putBack: '{name} was put back where it was',
    },
    leftOut:
      '{count, plural, one {A line was left out because its account was removed. Choose an account to add it back.} other {# lines were left out because their accounts were removed. Choose an account for each to add them back.}}',
    lineHasNoAccount:
      '{count, plural, one {A line of this frequent entry has no account because it was removed. Saving leaves that line out.} other {# lines of this frequent entry have no account because they were removed. Saving leaves those lines out.}}',
    refusals: {
      INVALID_AMOUNT:
        'The frequent entry was not saved. An amount must be a whole number above zero, such as 1000, with no decimal point or comma, or be left blank.',
      INVALID_INPUT:
        'The frequent entry was not saved. It needs a Description, at least one debit and one credit, and an account on every line.',
      UNBALANCED: 'Debits and credits must balance when every amount is filled in. Check the amount on each side.',
      NOT_FOUND: 'This frequent entry is no longer here. Reload the page.',
      CONFLICT: 'The frequent entry could not be saved just now. Try again.',
      DEPENDENCY_UNAVAILABLE: 'The frequent entry could not be saved just now. Try again.',
      UNAUTHENTICATED: 'You are signed out. Sign in again to save a frequent entry.',
      NAME_TAKEN: 'Another frequent entry already has this Description. Choose a different one.',
      IN_USE: 'The frequent entry was not saved. Check the Description, the Memo, the accounts and the amounts.',
      TITLE_TOO_LONG: 'The frequent entry was not saved. The Description can be at most 40 characters.',
      MEMO_TOO_LONG: 'The frequent entry was not saved. The Memo can be at most 200 characters.',
      MESSAGE_TOO_LONG: 'The frequent entry was not saved. Check the Description, the Memo, the accounts and the amounts.',
    },
  },
  discardChanges: {
    title: 'Discard unsaved changes?',
    entry: 'Your changes to this entry have not been saved. If you continue, they will be lost.',
    newEntry: 'You have an unsaved entry. Leaving this page will discard it.',
    both: 'You have unsaved changes to an existing entry and an unfinished new entry. Leaving this page will discard both.',
    account: 'Your changes to this account have not been saved. If you continue, they will be lost.',
    group: 'Your changes to this group have not been saved. If you continue, they will be lost.',
    newAccount: 'You have an unsaved account. If you continue, it will be discarded.',
    newGroup: 'You have an unsaved group. If you continue, it will be discarded.',
    newTemplate: 'You have an unsaved frequent entry. If you continue, it will be discarded.',
    template: 'Your changes to this frequent entry have not been saved. If you continue, they will be lost.',
    replacedByTemplate: 'Filling in a frequent entry replaces what you have typed. If you continue, it will be discarded.',
    several: 'You have unsaved changes on this page. If you continue, they will be discarded.',
    keep: 'Keep editing',
    confirm: 'Discard',
  },
  deleteEntryTemplate: {
    title: 'Delete frequent entry',
    confirm: 'Delete',
    pending: 'Deleting...',
    cancel: 'Cancel',
    refusals: {
      NOT_FOUND: 'This frequent entry is no longer here. Reload the page.',
      CONFLICT: 'The frequent entry could not be deleted just now. Try again.',
      DEPENDENCY_UNAVAILABLE: 'The frequent entry could not be deleted just now. Try again.',
      UNAUTHENTICATED: 'You are signed out. Sign in again to delete a frequent entry.',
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
    open: 'Delete',
    title: 'Delete entry',
    confirm: 'Delete',
    pending: 'Deleting...',
    cancel: 'Cancel',
    refusals: {
      INVALID_INPUT: 'This entry could not be deleted. Reload the page and try again.',
      NOT_FOUND: 'This entry is no longer here. Reload the page.',
      CONFLICT: 'This entry was changed elsewhere, perhaps in another tab. Reload the page.',
      DEPENDENCY_UNAVAILABLE: 'The entry could not be deleted just now. Try again.',
      UNBALANCED: 'This entry could not be deleted. Reload the page and try again.',
      UNAUTHENTICATED: 'You are signed out. Sign in again to delete an entry.',
      NAME_TAKEN: 'This entry could not be deleted. Reload the page and try again.',
      IN_USE: 'This entry could not be deleted. Reload the page and try again.',
      TITLE_TOO_LONG: 'This entry could not be deleted. Reload the page and try again.',
      MEMO_TOO_LONG: 'This entry could not be deleted. Reload the page and try again.',
      MESSAGE_TOO_LONG: 'This entry could not be deleted. Reload the page and try again.',
      LIMIT_REACHED: 'This entry could not be deleted. Reload the page and try again.',
      INVALID_AMOUNT: 'This entry could not be deleted. Reload the page and try again.',
    },
  },
  startingChart: {
    cashAndDeposits: {
      name: 'Cash and deposits',
      description: 'A group for viewing cash and bank deposits together',
    },
    cash: {
      name: 'Cash',
      description: 'Cash kept in a wallet or elsewhere',
    },
    bankDeposits: {
      name: 'Bank deposits',
      description: 'Money held in bank accounts',
    },
    creditCardPayable: {
      name: 'Credit card payable',
      description: 'Credit card spending that has not yet been repaid',
    },
    openingBalanceEquity: {
      name: 'Opening balance equity',
      description: 'The difference between assets and liabilities when recordkeeping begins',
    },
    salary: {
      name: 'Salary',
      description: 'Salary received for work',
    },
    livingExpenses: {
      name: 'Living expenses',
      description: 'A group for viewing everyday living expenses together',
    },
    food: {
      name: 'Food',
      description: 'Money spent on groceries and eating out',
    },
    transportation: {
      name: 'Transportation',
      description: 'Money spent on getting around, including public transport',
    },
    otherLivingExpenses: {
      name: 'Other living expenses',
      description: 'Living expenses not assigned to a separate account',
    },
  },
  accountTypes: {
    asset: 'Assets',
    liability: 'Liabilities',
    equity: 'Equity',
    revenue: 'Revenue',
    expense: 'Expenses',
  },
  entryLine: {
    name: '{side} {account}',
  },
  sides: {
    debit: 'Debit',
    credit: 'Credit',
  },
} as const;

type CopyOf<Messages> = {
  readonly [Key in keyof Messages]: Messages[Key] extends string ? string : CopyOf<Messages[Key]>;
};

export type Catalogue = CopyOf<typeof en>;
