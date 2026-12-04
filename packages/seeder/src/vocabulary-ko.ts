import { type Vocabulary } from './vocabulary-types';

export const korean: Vocabulary = {
  groups: {
    savings: '저축',
    prepaid: '선불 잔액',
    housing: '주거 및 공과금',
    lifestyle: '여가 생활',
    health: '건강 및 보험',
  },
  accounts: {
    savings: '적금 통장',
    emergencyFund: '비상금',
    travelFund: '여행 자금',
    transitCard: '교통카드',
    mobileWallet: '모바일 페이 잔액',
    rewardsCard: '혜택 신용카드',
    storeCard: '백화점 카드',
    phoneInstallment: '휴대폰 할부금',
    bonus: '상여금',
    interestIncome: '이자 수익',
    freelanceIncome: '부업 수입',
    diningOut: '외식비',
    cafe: '카페',
    rent: '월세',
    utilities: '공과금',
    phone: '휴대폰 요금',
    internet: '인터넷 요금',
    clothing: '의류비',
    entertainment: '문화생활비',
    subscriptions: '구독료',
    gifts: '경조사비',
    travel: '여행비',
    medical: '의료비',
    insurance: '보험료',
    payrollDeductions: '급여 공제',
    taxi: '택시비',
    bankFees: '은행 수수료',
  },
  spending: {
    groceries: {
      titles: ['장보기', '마트 장보기', '동네 슈퍼', '시장 반찬', '빵집'],
      memos: ['채소와 계란, 우유', '일주일치 장보기', '저녁 재료 구입'],
    },
    dining: {
      titles: ['점심 식사', '친구들과 저녁', '배달 음식', '치킨', '회식'],
      memos: ['더치페이', '생일 축하 저녁', '퇴근길에 간단히'],
    },
    cafe: {
      titles: ['아침 커피', '라떼', '커피와 디저트', '아이스티', '카페'],
      memos: ['회의 전에 한 잔', '친구와 수다', '카페에서 작업'],
    },
    transit: {
      titles: ['지하철', '버스', '출근길 교통비', '기차표', 'KTX 승차권'],
      memos: ['퇴근 시간', '주말 나들이', '돌아오는 표'],
    },
    taxi: {
      titles: ['택시', '귀가 택시', '공항 가는 길', '심야 택시'],
      memos: ['막차를 놓쳐서', '짐이 많아서', '비 오는 저녁'],
    },
    clothing: {
      titles: ['새 재킷', '운동화', '겨울 코트', '티셔츠', '청바지'],
      memos: ['시즌 세일', '낡아서 새로 구입', '출근용'],
    },
    entertainment: {
      titles: ['영화 관람', '콘서트', '서점', '게임', '전시회'],
      memos: ['주말 약속', '친구와 함께', '소설책과 잡지'],
    },
    health: {
      titles: ['약국', '치과 진료', '병원 진료', '영양제', '안약'],
      memos: ['처방약 재구입', '건강검진', '감기약'],
    },
    gifts: {
      titles: ['생일 선물', '축의금', '꽃다발', '집들이 선물', '명절 선물'],
      memos: ['직장 동료에게', '동생에게', '포장 포함'],
    },
    household: {
      titles: ['철물점', '청소용품', '전구', '주방용품', '세탁세제'],
      memos: ['선반 수리', '생필품 보충', '소소한 수리'],
    },
    travel: {
      titles: ['기차 예매', '주말 숙박', '항공권 예약', '캠핑장 이용료'],
      memos: ['가족 여행', '일찍 예약해서 할인', '연휴 여행'],
    },
  },
  fixed: {
    openingBalances: {
      titles: ['기초 잔액'],
      memos: ['가계부를 시작할 때의 잔액'],
    },
    salary: {
      titles: ['월급'],
      memos: ['이번 달 급여', '공제 후 실수령액'],
    },
    bonus: {
      titles: ['상여금'],
      memos: ['상반기 상여', '성과급'],
    },
    rent: {
      titles: ['월세'],
      memos: ['원룸 월세', '계좌 이체'],
    },
    utilities: {
      titles: ['전기 수도 요금', '공과금'],
      memos: ['전기, 수도, 가스', '자동이체'],
    },
    phone: {
      titles: ['휴대폰 요금'],
      memos: ['월 통신 요금', '데이터 포함'],
    },
    internet: {
      titles: ['인터넷 요금'],
      memos: ['광랜 요금제', '월 이용료'],
    },
    insurance: {
      titles: ['보험료'],
      memos: ['실손 및 화재보험', '월 납입 보험료'],
    },
    subscription: {
      titles: ['동영상 구독', '음악 구독', '클라우드 저장공간'],
      memos: ['월 구독료', '자동 갱신'],
    },
    phonePurchase: {
      titles: ['새 휴대폰'],
      memos: ['할부로 구입', '12개월 할부'],
    },
    phoneInstallment: {
      titles: ['휴대폰 할부금'],
      memos: ['월 납부액', '통장에서 자동이체'],
    },
    cardPayment: {
      titles: ['카드 대금 결제', '카드 명세서 납부'],
      memos: ['지난달 이용 대금', '전액 결제'],
    },
    savingsTransfer: {
      titles: ['적금 납입', '월 저축'],
      memos: ['먼저 저축하기', '자동이체'],
    },
    emergencyTransfer: {
      titles: ['비상금 입금'],
      memos: ['분기별 적립', '만약을 위한 준비'],
    },
    travelTransfer: {
      titles: ['여행 자금 입금'],
      memos: ['다음 여행을 위해', '매달 따로 모으기'],
    },
    fundPull: {
      titles: ['적금 통장에서 이체'],
      memos: ['빠듯한 달 보충', '생활비 통장 보충'],
    },
    emergencyPull: {
      titles: ['비상금에서 이체'],
      memos: ['이번 달 예상 밖 지출', '생활비 통장 보충'],
    },
    cashWithdrawal: {
      titles: ['ATM 출금', '현금 인출'],
      memos: ['이번 주 현금', '잔돈 쓸 일'],
    },
    walletTopUp: {
      titles: ['페이 충전', '모바일 페이 충전'],
      memos: ['통장에서 충전', '자동 충전'],
    },
    transitTopUp: {
      titles: ['교통카드 충전', '교통카드 잔액 충전'],
      memos: ['역에서 충전', '자동 충전'],
    },
    interest: {
      titles: ['적금 이자'],
      memos: ['분기 이자', '이자 입금'],
    },
    freelance: {
      titles: ['부업 입금', '외주 작업 대금'],
      memos: ['정산 완료', '주말 작업'],
    },
    refund: {
      titles: ['환불', '반품 환불'],
      memos: ['반품했어요', '이중 결제 환불', '사이즈가 맞지 않아서'],
    },
    bankFee: {
      titles: ['은행 수수료', '카드 연회비'],
      memos: ['계좌 관리 수수료', '연간 결제'],
    },
  },
};
