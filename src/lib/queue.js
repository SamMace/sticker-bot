/**
 * Fila simples para não derreter a CPU com várias conversões ao mesmo tempo.
 */
class Queue {
  constructor(concurrency = 2) {
    this.concurrency = concurrency;
    this.active = 0;
    this.pending = [];
  }

  get size() {
    return this.pending.length + this.active;
  }

  add(task) {
    return new Promise((resolve, reject) => {
      this.pending.push({ task, resolve, reject });
      this.#next();
    });
  }

  #next() {
    while (this.active < this.concurrency && this.pending.length > 0) {
      const { task, resolve, reject } = this.pending.shift();
      this.active += 1;
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          this.active -= 1;
          this.#next();
        });
    }
  }
}

export const conversionQueue = new Queue(2);
