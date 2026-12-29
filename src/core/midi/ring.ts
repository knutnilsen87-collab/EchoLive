/** Fixed-capacity ring buffer. Pushing never allocates beyond `capacity`; the oldest entry is dropped. */
export class RingBuffer<T> {
  private buf: Array<T | undefined>;
  private head = 0; // next write position
  private count = 0;
  /** Total number of items ever pushed (also counts dropped ones). */
  total = 0;

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('capacity must be a positive integer');
    this.buf = new Array<T | undefined>(capacity);
  }

  push(item: T): void {
    this.buf[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
    this.total++;
  }

  get size(): number {
    return this.count;
  }

  get dropped(): number {
    return this.total - this.count;
  }

  /** Oldest first. */
  toArray(): T[] {
    const out: T[] = [];
    const start = (this.head - this.count + this.capacity) % this.capacity;
    for (let i = 0; i < this.count; i++) out.push(this.buf[(start + i) % this.capacity] as T);
    return out;
  }

  /** Newest first, at most n items. */
  latest(n: number): T[] {
    const out: T[] = [];
    for (let i = 0; i < Math.min(n, this.count); i++) out.push(this.buf[(this.head - 1 - i + this.capacity * 2) % this.capacity] as T);
    return out;
  }

  clear(): void {
    this.buf = new Array<T | undefined>(this.capacity);
    this.head = 0;
    this.count = 0;
    this.total = 0;
  }
}
