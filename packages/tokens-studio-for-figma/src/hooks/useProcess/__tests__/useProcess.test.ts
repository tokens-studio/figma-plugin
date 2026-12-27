import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { ProcessStepStatus } from '../ProcessStepStatus';
import { ProcessStep, useProcess } from '../useProcess';

describe('useProcess', () => {
  const mockUser = {
    userId: 1,
    name: 'Jan Six',
    accessKey: 'figma-tokens',
  };

  it('should work', async () => {
    const { result: useStateResult } = renderHook(() => useState<typeof mockUser | null>(null));

    const steps: ProcessStep<string>[] = [
      {
        key: 'fetch-user-data',
        fn: async () => {
          useStateResult.current[1](mockUser);
        },
      },
      {
        key: 'verify-user-data',
        fn: async () => {},
      },
      {
        key: 'checkout',
        fn: async () => {},
      },
    ];

    const { result: useProcessResult } = renderHook(() => useProcess(steps));
    expect(useProcessResult.current.currentStep).toEqual(null);
    expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.IDLE);

    await act(() => useProcessResult.current.start());
    await waitFor(() => {
      expect(useProcessResult.current.currentStep).toEqual('fetch-user-data');
      expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.DONE);
      expect(useProcessResult.current.isComplete).toEqual(false);
      expect(useStateResult.current[0]).toEqual(mockUser);
    });

    await act(() => useProcessResult.current.next());
    await waitFor(() => {
      expect(useProcessResult.current.currentStep).toEqual('verify-user-data');
      expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.DONE);
      expect(useProcessResult.current.isComplete).toEqual(false);
    });

    await act(() => useProcessResult.current.next());
    await waitFor(() => {
      expect(useProcessResult.current.currentStep).toEqual('checkout');
      expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.DONE);
      expect(useProcessResult.current.isComplete).toEqual(true);
    });

    act(() => useProcessResult.current.reset());
    await waitFor(() => {
      expect(useProcessResult.current.currentStep).toEqual(null);
      expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.IDLE);
    });
  });

  it('should error', async () => {
    const steps: ProcessStep<string>[] = [
      {
        key: 'fetch-user-data',
        fn: async () => {
          throw new Error('network error');
        },
      },
    ];

    const { result: useProcessResult } = renderHook(() => useProcess(steps));
    // Catch inside act(): when the act() callback rejects, React doesn't flush the state updates.
    let error: unknown;
    await act(async () => {
      try {
        await useProcessResult.current.start();
      } catch (err) {
        error = err;
      }
    });
    await waitFor(() => {
      expect((error as Error).message).toEqual('network error');
    });
    await waitFor(() => {
      expect(useProcessResult.current.currentStep).toEqual('fetch-user-data');
      expect(useProcessResult.current.currentStatus).toEqual(ProcessStepStatus.FAILED);
      expect(useProcessResult.current.isComplete).toEqual(false);
    });
  });

  it('settles cancellation immediately and ignores late completions after a retry', async () => {
    let finish!: () => void;
    const fn = jest.fn().mockImplementationOnce(() => new Promise<void>((resolve) => {
      finish = resolve;
    })).mockResolvedValue(undefined);
    const { result } = renderHook(() => useProcess([{ key: 'load', fn }]));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.start();
      result.current.start();
    });
    expect(fn).toHaveBeenCalledTimes(1);
    const previous = result.current.cancelToken;
    await act(async () => {
      previous.cancel();
      await pending;
    });
    expect(result.current.currentStatus).toBe(ProcessStepStatus.CANCELED);
    act(() => result.current.reset());
    expect(result.current.cancelToken).not.toBe(previous);
    await act(() => result.current.start());
    await act(async () => { finish(); });
    expect(result.current.isComplete).toBe(true);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does not advance an old run after reset', async () => {
    const next = jest.fn();
    const { result } = renderHook(() => useProcess([
      { key: 'load', fn: () => new Promise<void>(() => {}) },
      { key: 'apply', fn: next },
    ]));
    await act(async () => {
      const pending = result.current.start();
      result.current.reset();
      await pending;
      await result.current.next();
    });
    expect(result.current.currentStatus).toBe(ProcessStepStatus.IDLE);
    expect(next).not.toHaveBeenCalled();
  });
});

it('will not restart a canceled process until reset', async () => {
  const fn = jest.fn(async () => {});
  const { result } = renderHook(() => useProcess([{ key: 'start', fn }]));
  result.current.cancelToken.cancel();
  await act(async () => result.current.start());
  expect(fn).not.toHaveBeenCalled();
  act(() => result.current.reset());
  await act(async () => result.current.start());
  expect(fn).toHaveBeenCalledTimes(1);
});

it('retries only the failed step and ignores retries before or after failure', async () => {
  const first = jest.fn(async () => {});
  const second = jest.fn(async () => {}).mockRejectedValueOnce(new Error('offline'));
  const { result } = renderHook(() => useProcess([{ key: 'first', fn: first }, { key: 'second', fn: second }]));
  await act(async () => {
    await result.current.retry();
    await result.current.start();
    await expect(result.current.next()).rejects.toThrow('offline');
  });
  expect(result.current.currentStatus).toBe(ProcessStepStatus.FAILED);
  await act(async () => {
    await result.current.retry();
    await result.current.retry();
  });
  expect(result.current.isComplete).toBe(true);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);
});
