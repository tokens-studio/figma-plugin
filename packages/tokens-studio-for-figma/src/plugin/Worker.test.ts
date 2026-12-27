import { Worker } from './Worker';
import { cancelExports, exportCheckpoint, CanceledError } from './CanceledError';

it('propagates rejections, allows nested scheduling and only wakes for pending work', async () => {
  const worker = new Worker();
  worker.setBatchSize(1);
  worker.start();
  worker.stop();
  const task = worker.schedule(async () => worker.schedule(async () => 'done'));
  worker.start();
  await expect(task).resolves.toBe('done');
  await expect(worker.schedule(async () => { throw new Error('failed'); })).rejects.toThrow('failed');
  worker.stop();
  const pending = worker.schedule(async () => 1);
  await worker.flush();
  await expect(pending).resolves.toBe(1);
});

it('cancels outstanding work without cancelling a later export', async () => {
  const worker = new Worker();
  const active = exportCheckpoint();
  const task = worker.schedule(async () => true);
  worker.cancel();
  cancelExports();
  await expect(task).rejects.toBeInstanceOf(CanceledError);
  expect(active).toThrow(CanceledError);
  expect(exportCheckpoint()).not.toThrow();
});
