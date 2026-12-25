declare module 'mersenne-twister' {
  export default class MersenneTwister {
    constructor(words: number[]);
    random_int(): number;
    random_long(): number;
  }
}
