import { AppUpdateBanner } from './AppUpdateBanner';
import { useAppUpdate } from './useAppUpdate';

/** Update banner with its store subscription; loaded after first paint (RF-308). */
export function AppUpdateRegion() {
  const appUpdate = useAppUpdate();
  return (
    <AppUpdateBanner
      snapshot={appUpdate.snapshot}
      onApply={appUpdate.apply}
      onDismiss={appUpdate.dismiss}
    />
  );
}
