import { type Vocabulary } from './vocabulary-types';

export const japanese: Vocabulary = {
  groups: {
    savings: '貯蓄',
    prepaid: 'プリペイド残高',
    housing: '住居・光熱費',
    lifestyle: '趣味・娯楽',
    health: '医療・保険',
  },
  accounts: {
    savings: '積立預金',
    emergencyFund: '予備費',
    travelFund: '旅行積立',
    transitCard: '交通系ICカード',
    mobileWallet: 'スマホ決済残高',
    rewardsCard: 'ポイント還元カード',
    storeCard: '百貨店カード',
    phoneInstallment: 'スマホ分割払い',
    bonus: '賞与',
    interestIncome: '受取利息',
    freelanceIncome: '副業収入',
    diningOut: '外食費',
    cafe: 'カフェ代',
    rent: '家賃',
    utilities: '水道光熱費',
    phone: '携帯電話料金',
    internet: 'インターネット料金',
    clothing: '被服費',
    entertainment: '娯楽費',
    subscriptions: 'サブスク料金',
    gifts: '交際費',
    travel: '旅行費',
    medical: '医療費',
    insurance: '保険料',
    payrollDeductions: '給与天引き',
    taxi: 'タクシー代',
    bankFees: '銀行手数料',
  },
  spending: {
    groceries: {
      titles: ['食料品の買い物', '週末のまとめ買い', '八百屋', 'コンビニ', 'パン屋'],
      memos: ['野菜と卵と牛乳', '一週間分を購入', '夕食の材料'],
    },
    dining: {
      titles: ['ランチ', '友人と夕食', 'テイクアウト', 'ラーメン', '居酒屋'],
      memos: ['割り勘', '誕生日のお祝い', '仕事帰りに軽く'],
    },
    cafe: {
      titles: ['朝のコーヒー', 'ラテ', 'コーヒーとケーキ', 'アイスティー', 'カフェ休憩'],
      memos: ['打ち合わせの前に', '友達と待ち合わせ', 'カフェで作業'],
    },
    transit: {
      titles: ['電車代', 'バス代', '通勤', '新幹線の切符', '地下鉄'],
      memos: ['ラッシュ時', '週末のお出かけ', '帰りの切符'],
    },
    taxi: {
      titles: ['タクシー', '帰りのタクシー', '空港まで', '深夜のタクシー'],
      memos: ['終電を逃した', '荷物が多かった', '雨の夜'],
    },
    clothing: {
      titles: ['ジャケット', 'スニーカー', '冬のコート', 'Tシャツ', 'ジーンズ'],
      memos: ['シーズンセール', '古いものを買い替え', '仕事用'],
    },
    entertainment: {
      titles: ['映画のチケット', 'コンサート', '本屋', 'ゲームソフト', '美術館'],
      memos: ['週末の予定', '友人と一緒に', '文庫本と雑誌'],
    },
    health: {
      titles: ['薬局', '歯科の窓口負担', '診察代', 'ビタミン剤', '目薬'],
      memos: ['処方薬の受け取り', '年に一度の健診', '風邪薬'],
    },
    gifts: {
      titles: ['誕生日プレゼント', 'ご祝儀', '花束', '新築祝い', 'お歳暮'],
      memos: ['同僚へ', '妹へ', 'ラッピング込み'],
    },
    household: {
      titles: ['ホームセンター', '掃除用品', '電球', 'キッチン用品', '洗濯洗剤'],
      memos: ['棚の修理', '日用品の補充', 'ちょっとした修繕'],
    },
    travel: {
      titles: ['新幹線の予約', '週末の宿泊', '航空券の予約', 'キャンプ場の利用料'],
      memos: ['家族旅行', '早期予約で割引', '連休の旅行'],
    },
  },
  fixed: {
    openingBalances: {
      titles: ['開始残高'],
      memos: ['家計簿を始めたときの残高'],
    },
    salary: {
      titles: ['給与'],
      memos: ['今月の給料', '天引き後の手取り'],
    },
    bonus: {
      titles: ['賞与'],
      memos: ['夏のボーナス', '業績賞与'],
    },
    rent: {
      titles: ['家賃'],
      memos: ['アパートの家賃', '口座振替'],
    },
    utilities: {
      titles: ['電気・水道代', '光熱費'],
      memos: ['電気、水道、ガス', '自動引き落とし'],
    },
    phone: {
      titles: ['携帯電話料金'],
      memos: ['月額の通信料', 'データ通信込み'],
    },
    internet: {
      titles: ['インターネット料金'],
      memos: ['光回線プラン', '月額利用料'],
    },
    insurance: {
      titles: ['保険料'],
      memos: ['医療保険と火災保険', '月払いの保険料'],
    },
    subscription: {
      titles: ['動画配信', '音楽配信', 'クラウドストレージ'],
      memos: ['月額サブスク', '自動更新'],
    },
    phonePurchase: {
      titles: ['新しいスマホ'],
      memos: ['分割払いで購入', '12回払い'],
    },
    phoneInstallment: {
      titles: ['スマホ分割払い'],
      memos: ['毎月の支払い', '口座から引き落とし'],
    },
    cardPayment: {
      titles: ['カード代金の支払い', 'カード引き落とし'],
      memos: ['先月分の利用代金', '一括払い'],
    },
    savingsTransfer: {
      titles: ['積立預金へ振替', '毎月の貯金'],
      memos: ['先取り貯金', '自動振替'],
    },
    emergencyTransfer: {
      titles: ['予備費へ入金'],
      memos: ['四半期ごとの積み増し', '万一に備えて'],
    },
    travelTransfer: {
      titles: ['旅行積立へ入金'],
      memos: ['次の旅行のために', '毎月の取り分け'],
    },
    fundPull: {
      titles: ['積立預金から振替'],
      memos: ['今月は出費が多いので', '普通預金への補填'],
    },
    emergencyPull: {
      titles: ['予備費から振替'],
      memos: ['今月は予想外の出費', '普通預金への補填'],
    },
    cashWithdrawal: {
      titles: ['ATM出金', '現金引き出し'],
      memos: ['今週分の現金', '細かい出費用'],
    },
    walletTopUp: {
      titles: ['スマホ決済チャージ', '残高チャージ'],
      memos: ['口座からチャージ', 'オートチャージ'],
    },
    transitTopUp: {
      titles: ['ICカードチャージ', '交通系ICの入金'],
      memos: ['駅でチャージ', 'オートチャージ'],
    },
    interest: {
      titles: ['積立預金の利息'],
      memos: ['四半期の利息', '利息の入金'],
    },
    freelance: {
      titles: ['副業の入金', '案件の報酬'],
      memos: ['請求分が入金', '週末の案件'],
    },
    refund: {
      titles: ['返金', '返品の払い戻し'],
      memos: ['返品しました', '二重請求の返金', 'サイズが合わなかった'],
    },
    bankFee: {
      titles: ['銀行手数料', 'カード年会費'],
      memos: ['口座維持手数料', '年に一度の請求'],
    },
  },
};
