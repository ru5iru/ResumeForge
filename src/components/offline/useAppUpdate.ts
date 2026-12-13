import { useCallback, useSyncExternalStore } from 'react';
import {
  applyAppUpdate,
  dismissAppUpdate,
  getAppUpdateSnapshot,
  subscribeAppUpdate,
  type AppUpdateSnapshot,
} from '../../modules/offline';

export function useAppUpdate(): {
  readonly snapshot: AppUpdateSnapshot;
  readonly apply: () => void;
  readonly dismiss: () => void;
} {
  const snapshot = useSyncExternalStore(
    subscribeAppUpdate,
    getAppUpdateSnapshot,
    getAppUpdateSnapshot,
  );
  const apply = useCallback(() => void applyAppUpdate(), []);
  return { snapshot, apply, dismiss: dismissAppUpdate };
}
