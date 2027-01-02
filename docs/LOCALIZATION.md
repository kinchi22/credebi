# Localization

How copy is written in English, Korean and Japanese, and the wording each
Language uses for the accounting terms a User sees. It records wording and
defines no domain term: a term's definition is in `docs/GLOSSARY.md`, and a
reader who needs one goes there.

The scope is the copy a User reads and what assistive technology announces:
labels, messages, validation errors, help, navigation and accessible names.
Copy lives in the message catalogue (`apps/web/messages/{locale}.ts`), and
`docs/DESIGN.md` says how it looks.
When a spec may pin this wording is `docs/ARCHITECTURE.md`, "Writing a spec".

## Writing guidance

- **Native-first.** Write each Language as a native speaker would write that
  screen, not as a translation of another Language's sentence. Begin from what
  the User needs to understand, and let each Language find its own phrasing.
- **Semantic equivalence.** The three Languages say the same thing about the
  same behaviour. Naturalness never changes what a message promises, refuses or
  asks.
- **Established terminology.** Where bookkeeping has a settled word in a
  Language, use it, so a User who knows the field recognises it. A
  literal rendering of an English or domain word that no one in that Language
  says is a defect, for example Korean `한 변` for a Side, which is
  `차변이나 대변` in a message.
- **Tone by context.** The interface is brief and plain. An error says what is
  wrong and what to do, without blame. Help explains in a sentence what a field
  is for. Legal documents -- the Privacy policy and the Terms of service -- are
  formal and precise, and follow their own wording.
- **One perspective.** Address the User the same way within a Language
  throughout, and do not alternate between instructing, describing and
  addressing them in one flow.
- **Clarity without losing precision.** Prefer the short common word, and keep
  the exact term where a different one would change the meaning, such as a
  figure that must stay distinct from another on the same page.
- **Casing in English.** Domain terms are common nouns: write them in lower
  case in the middle of a sentence, as `Entry` is written `entry` in "The entry
  was refused". A label keeps its own casing only when a message refers to it as
  shown on screen, such as "Fill in `Description`".
- **Canonical terms, natural forms.** Use the canonical term below for a
  concept, consistently. Grammar and context may vary its form: a plural, a
  particle, a counter, a verb built on it. Only a reference to a specific visible
  label, field or heading has to match that label.

## Canonical terms

Each row is the wording on screen for a concept, usually a glossary term. The
glossary holds the definitions.

| Concept | English | Korean | Japanese |
| ------------- | ------- | ------ | -------- |
| Title | Description | 내용 | 摘要 |
| Memo | Memo | 메모 | メモ |
| Entry | Entry | 거래 | 仕訳 |
| Account | Account | 계정 | 勘定科目 |
| Equity | Equity | 자본 | 資本 |
| Net worth | Net worth | 순자산 | 純資産 |
| Net income | Net income | 순이익 | 純利益 |
| Budget | Budget | 예산 | 予算 |
| Total expenses | Total expenses | 비용 합계 | 費用合計 |
| Fixed and variable expenses, on the Income statement, the Budget page and the Budget plan | Fixed expenses, Variable expenses | 고정비, 변동비 | 固定費, 変動費 |
| Fixed and variable revenue, on the Income statement, the Budget page and the Budget plan | Fixed revenue, Variable revenue | 고정 수익, 변동 수익 | 固定収益, 変動収益 |
| Fixed Account, its checkbox | Fixed expense, Fixed revenue | 고정비, 고정 수익 | 固定費, 固定収益 |
| Fixed Account, the anchor icon's hidden text | Fixed | 고정 | 固定 |
| Share | Share of total ... | ... 합계 대비 비중 | ...合計に対する割合 |
| Assets and liabilities | Assets and liabilities | 자산·부채 | 資産・負債 |
| Assets and liabilities trend | Assets and liabilities trend | 자산·부채 추이 | 資産・負債の推移 |
| Income statement trend | Income statement trend | 손익 추이 | 損益の推移 |
| Account trend | Account trend | 계정 추이 | 勘定科目の推移 |
| Entry form heading | New entry | 새 거래 | 仕訳入力 |
| Entry template | Frequent entries | 자주 쓰는 거래 | よく使う仕訳 |
| Recurring entry | Recurring entries | 반복 거래 | 繰り返し仕訳 |
| List of both | Frequent & recurring | 자주 · 반복 거래 | よく使う・繰り返し |
| Proposed entry | Entry proposal | 거래 제안 | 仕訳案 |

The Japanese page that holds the entry form, and its Sidebar link, stay `仕訳`.

## Exceptions and preferences

Each is intended. Do not report one as a wrong term, and do not "fix" it.

- **Description is also an Account's description.** `Description` labels the
  field an Entry's Title is typed in, and also an Account's description in
  Settings. The context separates the two, and Korean and Japanese use
  different words for them.
- **Korean 거래 for an Entry.** It is used rather than 분개 because it is the
  word a person keeping personal books recognises, and it serves for a
  transaction as well.
- **Korean 수정 and 변경 in the bulk edit.** Where the edit of the selected
  Entries speaks, `수정` is for editing an Entry (거래), and `변경` for changing
  the value of one field, such as its date or an Account. The rest of the
  catalogue does not follow this split.
- **Japanese 資本 for Equity.** This is Credebi's own choice, made to keep
  Equity distinct from Net worth, which is 純資産. It is not a claim that 資本 is
  the one modern name of the account type.
- **Net income keeps its name when negative.** This is a UI policy: the row has
  one name whatever its sign, `Net income`, `순이익` or `純利益` with a minus
  sign. A negative value is a loss.
- **No "balance sheet".** Assets and liabilities is not called a balance sheet.
- **Korean 합계 대비 비중 and Japanese 割合 for a Share.** These are
  preferences. `비중` and `構成比` are not wrong for a ratio that is negative or
  exceeds 100%. Korean keeps a name that already says which total it is measured
  against, and Japanese keeps a plain, familiar one.
- **Landing page: income and spending.** It says `income and spending`,
  `수입·지출` and `収入・支出` as plain words for a newcomer who does not yet
  know bookkeeping terms.
- **Landing page and the Assistant's introduction: transaction.** Their
  `transaction` and `取引` mean the real-world event, not an Entry.

- **An unposted entry for a Proposed entry.** The card's state and the strip
  say `Not yet posted`, `unposted entries`, `미등록 거래`, `未登録` and
  `未登録の仕訳`, since what the User needs to know there is that it still waits
  to be posted. A message about discarding or replacing one calls the proposal
  it names an entry proposal, `거래 제안` or `仕訳案`, so that it is not taken for
  an Entry in the books, and may call it an unposted entry where it says what is
  still waiting.

## Wording kept apart from a domain term

A domain term names a concept in the glossary, in code and in stored data, and
keeps its name there. The words a User reads are chosen for the screen, and can
differ from it or share a word with another term.

- **User deletion.** The glossary term is User deletion. Settings words it as
  its own action: `Delete your data`, `내 데이터 삭제` and `データの削除`, and its
  dialog speaks of deleting everything. The Privacy policy says account
  deletion: `Account deletion`, `계정 삭제` and `アカウントの削除`, in the user's
  sense of a sign-in account. Neither is the domain term, and neither is the
  Account of the books, which the dialog that deletes one titles `Delete
  account`, `계정 삭제` and `勘定科目を削除`. In Korean `계정` names both the
  sign-in account and an Account of the books, and context separates them.
- **Title.** The domain term stays Title in the glossary, in code, in stored
  data and in the MCP tools. Only its label is Description, 내용 and 摘要. Message
  keys are not renamed for a change of label.

A change of wording here never renames a domain concept.
