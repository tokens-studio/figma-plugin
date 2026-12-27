import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { ProcessCancelToken } from './ProcessCancelToken';
import { ProcessStepStatus } from './ProcessStepStatus';

export type ProcessStep<T extends string> = {
  key: T
  fn: (cancelToken: ProcessCancelToken) => Promise<void>
};

function initialState<T extends string>() {
  return {
    currentStep: null as T | null,
    currentStatus: ProcessStepStatus.IDLE,
    cancelToken: new ProcessCancelToken(),
  };
}

export function useProcess<T extends string = string>(steps: ProcessStep<T>[]) {
  const [state, setState] = useState(initialState<T>);
  // The ref also guards against two calls before React renders the pending state.
  const active = useRef(state);
  const transition = useCallback((next: typeof state) => {
    active.current = next;
    setState(next);
  }, []);

  useEffect(() => () => {
    active.current.cancelToken.cancel();
    active.current = initialState<T>();
  }, []);

  const perform = useCallback(async (step?: ProcessStep<T>) => {
    if (!step || active.current.currentStatus === ProcessStepStatus.PENDING) return;
    const { cancelToken } = active.current;
    if (cancelToken.signal.aborted) return;
    const pending = { currentStep: step.key, currentStatus: ProcessStepStatus.PENDING, cancelToken };
    transition(pending);
    let unsubscribe: () => void;
    const canceled = new Promise<void>((resolve) => {
      unsubscribe = cancelToken.on('canceled', resolve);
    });
    try {
      await Promise.race([canceled, step.fn(cancelToken)]);
      if (active.current === pending) {
        transition({ ...pending, currentStatus: cancelToken.signal.aborted ? ProcessStepStatus.CANCELED : ProcessStepStatus.DONE });
      }
    } catch (error) {
      if (active.current !== pending || cancelToken.signal.aborted) return;
      transition({ ...pending, currentStatus: ProcessStepStatus.FAILED });
      throw error;
    } finally {
      unsubscribe!();
    }
  }, [transition]);

  const start = useCallback(() => perform(steps[0]), [steps, perform]);
  const next = useCallback(async () => {
    if (active.current.currentStatus !== ProcessStepStatus.DONE) return;
    const index = steps.findIndex(({ key }) => key === active.current.currentStep);
    if (index >= 0) await perform(steps[index + 1]);
  }, [steps, perform]);
  const retry = useCallback(async () => {
    if (active.current.currentStatus !== ProcessStepStatus.FAILED) return;
    await perform(steps.find(({ key }) => key === active.current.currentStep));
  }, [steps, perform]);
  const reset = useCallback(() => {
    active.current.cancelToken.cancel();
    transition(initialState<T>());
  }, [transition]);

  return {
    ...state,
    isComplete: state.currentStatus === ProcessStepStatus.DONE && state.currentStep === steps[steps.length - 1]?.key,
    start,
    next,
    retry,
    reset,
  };
}
