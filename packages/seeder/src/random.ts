export type Choice<Item> = readonly [Item, number];

export type Choices<Item> = readonly [Choice<Item>, ...Choice<Item>[]];

export type Random = {
  readonly int: (min: number, max: number) => number;
  readonly chance: (probability: number) => boolean;
  readonly pick: <Item>(items: readonly [Item, ...Item[]]) => Item;
  readonly weighted: <Item>(choices: Choices<Item>) => Item;
};

const TWO_POW_32 = 2 ** 32;

function startOf(seed: number): number {
  const low = seed % TWO_POW_32;
  const high = Math.floor(seed / TWO_POW_32);
  return (Math.imul(low | 0, 0x9e3779b1) ^ Math.imul(high | 0, 0x85ebca6b) ^ 0x2545f491) >>> 0;
}

export function createRandom(seed: number): Random {
  let state = startOf(seed);

  const unit = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / TWO_POW_32;
  };

  const int = (min: number, max: number): number => min + Math.floor(unit() * (max - min + 1));

  return {
    int,
    chance: (probability) => unit() < probability,
    pick: ([head, ...tail]) => {
      const chosen = int(0, tail.length);
      return tail.reduce(
        (picked, item, position) => (position + 1 === chosen ? item : picked),
        head,
      );
    },
    weighted: (choices) => {
      const total = choices.reduce((sum, [, weight]) => sum + weight, 0);
      const target = unit() * total;
      return choices.reduce(
        (reached, [item, weight]) => {
          const upTo = reached.upTo + weight;
          return {
            upTo,
            picked: target >= reached.upTo && target < upTo ? item : reached.picked,
          };
        },
        { upTo: 0, picked: choices[0][0] },
      ).picked;
    },
  };
}
