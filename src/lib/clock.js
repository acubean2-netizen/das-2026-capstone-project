export class Clock {
  constructor(source = () => new Date()) {
    if (typeof source === 'function') {
      this.source = source;
    } else if (source && typeof source.now === 'function') {
      this.source = () => source.now();
    } else {
      this.source = () => source;
    }
  }

  now() {
    const value = this.source();
    return value instanceof Date ? value : new Date(value);
  }
}

export function createClock(source) {
  return new Clock(source);
}

export default Clock;
