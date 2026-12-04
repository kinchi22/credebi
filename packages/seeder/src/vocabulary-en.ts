import { type Vocabulary } from './vocabulary-types';

export const english: Vocabulary = {
  groups: {
    savings: 'Savings',
    prepaid: 'Prepaid balances',
    housing: 'Housing and bills',
    lifestyle: 'Lifestyle',
    health: 'Health and insurance',
  },
  accounts: {
    savings: 'Savings account',
    emergencyFund: 'Emergency fund',
    travelFund: 'Travel fund',
    transitCard: 'Transit card',
    mobileWallet: 'Mobile wallet',
    rewardsCard: 'Rewards credit card',
    storeCard: 'Department store card',
    phoneInstallment: 'Phone installment plan',
    bonus: 'Bonus',
    interestIncome: 'Interest income',
    freelanceIncome: 'Freelance income',
    diningOut: 'Dining out',
    cafe: 'Cafes',
    rent: 'Rent',
    utilities: 'Utilities',
    phone: 'Phone plan',
    internet: 'Internet',
    clothing: 'Clothing',
    entertainment: 'Entertainment',
    subscriptions: 'Subscriptions',
    gifts: 'Gifts',
    travel: 'Travel',
    medical: 'Medical',
    insurance: 'Insurance',
    payrollDeductions: 'Payroll deductions',
    taxi: 'Taxis',
    bankFees: 'Bank fees',
  },
  spending: {
    groceries: {
      titles: ['Groceries', 'Weekly shop', 'Farmers market', 'Corner store', 'Bakery run'],
      memos: ['Vegetables, eggs and milk', 'Stocked up for the week', 'Pasta night ingredients'],
    },
    dining: {
      titles: ['Lunch out', 'Dinner with friends', 'Takeout', 'Pizza night', 'Sushi dinner'],
      memos: ['Split the bill', 'Birthday dinner', 'Quick bite after work'],
    },
    cafe: {
      titles: ['Morning coffee', 'Latte', 'Coffee and a pastry', 'Iced tea', 'Cafe stop'],
      memos: ['Before the meeting', 'Met a friend', 'Working from the cafe'],
    },
    transit: {
      titles: ['Subway ride', 'Bus fare', 'Commute', 'Train ticket', 'Metro fare'],
      memos: ['Rush hour', 'Weekend trip downtown', 'Return ticket'],
    },
    taxi: {
      titles: ['Taxi', 'Ride home', 'Airport ride', 'Late night cab'],
      memos: ['Missed the last train', 'Heavy bags', 'Rainy evening'],
    },
    clothing: {
      titles: ['New jacket', 'Shoes', 'Winter coat', 'T-shirts', 'Running shoes'],
      memos: ['Seasonal sale', 'Replacing worn-out pair', 'Needed for work'],
    },
    entertainment: {
      titles: ['Movie tickets', 'Concert', 'Bookstore', 'Video game', 'Museum visit'],
      memos: ['Weekend plans', 'With friends', 'Paperback and a magazine'],
    },
    health: {
      titles: ['Pharmacy', 'Dentist copay', 'Clinic visit', 'Vitamins', 'Eye drops'],
      memos: ['Prescription refill', 'Annual check-up', 'Cold medicine'],
    },
    gifts: {
      titles: ['Birthday gift', 'Wedding gift', 'Flowers', 'Housewarming gift', 'Holiday gift'],
      memos: ['For a colleague', 'For my sister', 'Card and wrapping included'],
    },
    household: {
      titles: ['Hardware store', 'Cleaning supplies', 'Light bulbs', 'Kitchenware', 'Laundry detergent'],
      memos: ['Fixed the shelf', 'Restocked supplies', 'Small repairs'],
    },
    travel: {
      titles: ['Train tickets', 'Weekend hotel', 'Flight booking', 'Campsite fee'],
      memos: ['Getaway with family', 'Booked early for a discount', 'Long weekend'],
    },
  },
  fixed: {
    openingBalances: {
      titles: ['Opening balances'],
      memos: ['Balances when recordkeeping began'],
    },
    salary: {
      titles: ['Salary'],
      memos: ['Monthly pay', 'Pay after withholding'],
    },
    bonus: {
      titles: ['Bonus'],
      memos: ['Half-year bonus', 'Performance bonus'],
    },
    rent: {
      titles: ['Monthly rent'],
      memos: ['Rent for the apartment', 'Paid by bank transfer'],
    },
    utilities: {
      titles: ['Electricity and water', 'Utility bills'],
      memos: ['Power, water and gas', 'Autopay'],
    },
    phone: {
      titles: ['Phone plan'],
      memos: ['Monthly mobile plan', 'Includes data'],
    },
    internet: {
      titles: ['Home internet'],
      memos: ['Fiber plan', 'Monthly fee'],
    },
    insurance: {
      titles: ['Insurance premium'],
      memos: ['Health and renters insurance', 'Monthly premium'],
    },
    subscription: {
      titles: ['Video streaming', 'Music streaming', 'Cloud storage'],
      memos: ['Monthly subscription', 'Renews automatically'],
    },
    phonePurchase: {
      titles: ['New phone'],
      memos: ['Bought on an installment plan', 'Twelve monthly payments'],
    },
    phoneInstallment: {
      titles: ['Phone installment'],
      memos: ['Monthly payment', 'Paid from the bank account'],
    },
    cardPayment: {
      titles: ['Credit card payment', 'Card statement paid'],
      memos: ['Last month statement', 'Paid in full'],
    },
    savingsTransfer: {
      titles: ['Move to savings', 'Monthly savings'],
      memos: ['Pay yourself first', 'Automatic transfer'],
    },
    emergencyTransfer: {
      titles: ['Emergency fund deposit'],
      memos: ['Quarterly top-up', 'Building a safety net'],
    },
    travelTransfer: {
      titles: ['Travel fund deposit'],
      memos: ['Saving for the next trip', 'Monthly set-aside'],
    },
    fundPull: {
      titles: ['Transfer from savings'],
      memos: ['Covering a tight month', 'Topping up the checking balance'],
    },
    emergencyPull: {
      titles: ['Transfer from emergency fund'],
      memos: ['Unexpected expenses this month', 'Topping up the checking balance'],
    },
    cashWithdrawal: {
      titles: ['ATM withdrawal', 'Cash withdrawal'],
      memos: ['Cash for the week', 'Small expenses'],
    },
    walletTopUp: {
      titles: ['Wallet top-up', 'Mobile wallet reload'],
      memos: ['Reloaded from the bank', 'Autoload'],
    },
    transitTopUp: {
      titles: ['Transit card reload', 'Transit pass top-up'],
      memos: ['Added balance at the station', 'Autoload'],
    },
    interest: {
      titles: ['Savings interest'],
      memos: ['Quarterly interest', 'Interest credited'],
    },
    freelance: {
      titles: ['Freelance payment', 'Side project invoice'],
      memos: ['Invoice paid', 'Weekend project'],
    },
    refund: {
      titles: ['Refund', 'Returned item'],
      memos: ['Sent it back', 'Charged twice, refunded', 'Did not fit'],
    },
    bankFee: {
      titles: ['Bank fee', 'Annual card fee'],
      memos: ['Account maintenance', 'Yearly charge'],
    },
  },
};
