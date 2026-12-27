import { CanceledError } from './CanceledError';

type Job = { run: () => Promise<void>; cancel: () => void };

export class Worker {
  private queue = new Set<Job>();

  private running = new Set<Job>();

  private timer: ReturnType<typeof setTimeout> | null = null;

  private started = false;

  constructor(private batchSize = 30) {}

  public setBatchSize(size: number) {
    this.batchSize = Math.max(1, size);
  }

  private wake() {
    if (!this.started || !this.queue.size || this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.batch();
      this.wake();
    }, 0);
  }

  private batch() {
    const active: Promise<void>[] = [];
    for (const job of this.queue) {
      this.queue.delete(job);
      this.running.add(job);
      active.push(job.run().finally(() => this.running.delete(job)));
      if (active.length >= this.batchSize) break;
    }
    return active;
  }

  public schedule = <R>(fn: () => Promise<R>) => new Promise<R>((resolve, reject) => {
    this.queue.add({
      run: async () => {
        try {
          resolve(await fn());
        } catch (error) {
          reject(error);
        }
      },
      cancel: () => reject(new CanceledError()),
    });
    this.wake();
  });

  public cancel = () => {
    this.queue.forEach((job) => job.cancel());
    this.queue.clear();
    this.running.forEach((job) => job.cancel());
  };

  public start = () => {
    this.started = true;
    this.wake();
  };

  public stop = () => {
    this.started = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  };

  public async flush(): Promise<void> {
    while (this.queue.size) await Promise.all(this.batch());
  }
}

export const defaultWorker = new Worker();
defaultWorker.start();

export const variableWorker = new Worker(100);
variableWorker.start();
