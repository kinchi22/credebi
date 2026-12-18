# Localization

How copy is written in English, Korean and Japanese, and the wording each
Language uses for the accounting terms a User sees. Read it before writing or
reviewing copy. It records wording and defines no domain term: a term's
definition is in `docs/GLOSSARY.md`, and a reader who needs one goes there.

The scope is the copy a User reads and what assistive technology announces:
labels, messages, validation errors, help, navigation and accessible names.
Copy lives in the message catalogue (`apps/web/messages/{locale}.ts`), and
`docs/DESIGN.md` says how it looks.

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

Each row is the wording on screen for a glossary term. "Was" marks a wording
that changed. The glossary holds the definitions.

| Glossary term | English | Korean | Japanese |
| ------------- | ------- | ------ | -------- |
| Title | Description (was Title) | 내용 (was 제목) | 摘要 (was タイトル) |
| Memo | Memo | 메모 | メモ |
| Entry | Entry | 거래 | 仕訳 |
| Account | Account | 계정 | 勘定科目 |
| Equity | Equity | 자본 | 資本 |
| Net worth | Net worth | 순자산 | 純資産 |
| Net income | Net income | 순이익 | 純利益 |
| Total expenses | Total expenses (was Total expense) | 비용 합계 | 費用合計 |
| Share | Share of total ... | ... 합계 대비 비중 | ...合計に対する割合 |
| Assets and liabilities | Assets and liabilities | 자산·부채 | 資産・負債 |
| Assets and liabilities trend | Assets and liabilities trend | 자산·부채 추이 | 資産・負債の推移 (was 資産・負債推移) |
| Entry form heading | New entry | 새 거래 | 仕訳入力 (was 新しい仕訳) |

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
- **Landing page: transaction.** Its `transaction` and `取引` mean the
  real-world event, not an Entry.

## Wording kept apart from a domain term

A domain term names a concept in the glossary, in code and in stored data, and
keeps its name there. The words a User reads are chosen for the screen, and can
differ from it or share a word with another term.

- **User deletion.** The glossary term is User deletion. The page says `Delete
  account` in English, `계정 삭제` in Korean and `アカウントの削除` in Japanese,
  because a person says "my account". In the table above `계정` and `勘定科目`
  name an Account of the books; the sign-in account is a different thing there,
  and context separates them.
- **Title.** The domain term stays Title in the glossary, in code, in stored
  data and in the MCP tools. Only its label is Description, 내용 and 摘要. Message
  keys are not renamed for a change of label.

A change of wording here never renames a domain concept.
