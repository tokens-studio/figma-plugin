import React, {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { useDispatch, useSelector } from 'react-redux';
import TermsUpdateModal from '../TermsUpdateModal';
import LegacyLicenseSignInNotice from '../LegacyLicenseSignInNotice';
import App from '../App';
import FigmaLoading from '../FigmaLoading';
import LaunchScreen from '../LaunchScreen/LaunchScreen';
import ConsentDialog from '../LaunchScreen/ConsentDialog';
import { OAuthDeviceCodeModal } from '../Login/OAuthDeviceCodeModal';
import { useAuthStore } from '@/app/store/useAuthStore';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { AsyncMessageTypes, StartupMessage } from '@/types/AsyncMessages';
import type { Dispatch, RootState } from '@/app/store';
import { Tabs } from '@/constants/Tabs';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { useStartupProcess } from './useStartupProcess';
import { ProcessStepStatus } from '@/hooks';
import { ApplicationInitSteps } from './ApplicationInitSteps';
import ConfirmDialog from '../ConfirmDialog';
import WindowResizer from '../WindowResizer';
import ImportedTokensDialog from '../ImportedTokensDialog';
import PushDialog from '../PushDialog';
import OnboardingFlow from '../OnboardingFlow';
import { Initiator } from '../Initiator';
import { globalStyles } from '../globalStyles';
import { AuthContextProvider } from '@/context/AuthContext';
import SecondScreenSync from '../SecondScreenSync';
import AuthModal from '../AuthModal';
import PullDialog from '../PullDialog';
import { useFigmaTheme } from '@/hooks/useFigmaTheme';
import Box from '../Box';
import { getLastopened } from '@/selectors';
import { darkThemeMode, lightThemeMode } from '@/stitches.config';
import BitbucketMigrationDialog from '../BitbucketMigrationDialog';
import BitbucketSecurityNotice from '../BitbucketSecurityNotice';
import GenericVersionedHeaderMigrationDialog from '../GenericVersionedHeaderMigrationDialog';

type Props = StartupMessage & {
  // @README only for unit testing purposes
  startupProcess?: ReturnType<typeof useStartupProcess>;
};

const applicationInitStepLabels = {
  [ApplicationInitSteps.SAVE_PLUGIN_DATA]: 'Receiving local data',
  [ApplicationInitSteps.ADD_LICENSE]: 'Verifying license',
  [ApplicationInitSteps.SAVE_STORAGE_INFORMATION]: 'Checking storage type',
  [ApplicationInitSteps.PULL_TOKENS]: 'Fetching (remote) tokens',
};

export const AppContainer = (params: Props) => {
  const { authData } = params;
  const { isDarkTheme } = useFigmaTheme();
  const dispatch = useDispatch<Dispatch>();
  const startupProcess = useStartupProcess(params);
  const [showLoadingScreen, setShowLoadingScreen] = useState(true);
  const hasConsented = useSelector((state: RootState) => state.settings.acceptedStudioConsent);
  const launchScreenPending = useSelector((state: RootState) => state.settings.launchScreenPending);
  // 0 only on the first-ever launch; anyone who opened the plugin before never sees the launch screen.
  const isFirstLaunch = useSelector(getLastopened) === 0;
  // lastOpened stays 0 for this session, so "Continue without Account" is also remembered here.
  const [launchScreenDismissed, setLaunchScreenDismissed] = useState(false);
  const firstLaunchHandled = useRef(false);

  const handleCreateAccount = useCallback(() => {
    window.open(`https://${TOKENS_STUDIO_APP_URL}/register`, '_blank');
  }, []);

  const {
    loginWithOAuth, logout, isAuthenticated, isLoading: isLoggingIn, error: loginError,
  } = useAuthStore();

  // New users keep seeing the launch screen until they log in or continue without an account.
  const showLaunchScreen = !isAuthenticated && !launchScreenDismissed && (isFirstLaunch || !!launchScreenPending);
  const showConsentDialog = isAuthenticated && !hasConsented && !showLoadingScreen;

  // On the first launch, save that the launch screen is pending so it comes back if the plugin is closed.
  useEffect(() => {
    if (showLoadingScreen || firstLaunchHandled.current || !isFirstLaunch) return;
    firstLaunchHandled.current = true;
    if (!isAuthenticated) dispatch.settings.setLaunchScreenPending(true);
  }, [dispatch, showLoadingScreen, isFirstLaunch, isAuthenticated]);

  const handleContinueWithoutAccount = useCallback(() => {
    setLaunchScreenDismissed(true);
    dispatch.settings.setLaunchScreenPending(false);
  }, [dispatch]);

  const handleLogIn = useCallback(async () => {
    try {
      await loginWithOAuth();
    } catch (error) {
      // Error is already handled in the store
      console.error('OAuth login failed:', error);
    }
  }, [loginWithOAuth]);

  // A completed login (on startup or via Log In) clears the pending launch screen.
  useEffect(() => {
    if (isAuthenticated && launchScreenPending) dispatch.settings.setLaunchScreenPending(false);
  }, [dispatch, isAuthenticated, launchScreenPending]);

  // Signed-in users must accept the terms once.
  const handleConsentAgree = useCallback(() => {
    dispatch.settings.setAcceptedStudioConsent(true);
  }, [dispatch]);

  // The terms are required, so declining signs the user out and returns to the launch screen.
  const handleConsentDecline = useCallback(() => {
    logout();
    setLaunchScreenDismissed(false);
    dispatch.settings.setLaunchScreenPending(true);
  }, [dispatch, logout]);

  const handleCancelLoadingScreen = useCallback(() => {
    startupProcess.cancelToken.cancel();
    dispatch.uiState.setActiveTab(Tabs.START);
    AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.CANCEL_OPERATION,
    });

    setShowLoadingScreen(false);
  }, [dispatch, startupProcess]);

  const handlePerformStartup = useCallback(async () => {
    if (
      !startupProcess.isComplete
      && startupProcess.currentStatus !== ProcessStepStatus.FAILED
      && startupProcess.currentStatus !== ProcessStepStatus.CANCELED
    ) {
      if (startupProcess.currentStep === null) {
        await startupProcess.start();
      } else if (startupProcess.currentStatus === ProcessStepStatus.DONE) {
        await startupProcess.next();
      }
    } else if (startupProcess.isComplete) {
      setShowLoadingScreen(false);
    }
  }, [startupProcess]);

  useEffect(() => {
    handlePerformStartup();
  }, [handlePerformStartup]);

  useEffect(() => {
    if (isDarkTheme) {
      document.body.className = darkThemeMode;
    } else {
      document.body.className = lightThemeMode;
    }
  }, [isDarkTheme]);

  globalStyles();

  const appContent = (
    <Box css={{ backgroundColor: '$bgDefault', color: '$fgDefault' }}>
      <TermsUpdateModal />
      <LegacyLicenseSignInNotice />
      <FigmaLoading
        isLoading={showLoadingScreen}
        label={startupProcess.currentStep ? applicationInitStepLabels[startupProcess.currentStep] : undefined}
        onCancel={handleCancelLoadingScreen}
      >
        {showLaunchScreen ? (
          <>
            <LaunchScreen
              onCreateAccount={handleCreateAccount}
              onLogIn={handleLogIn}
              onContinueWithoutAccount={handleContinueWithoutAccount}
              isLoggingIn={isLoggingIn}
              error={loginError}
            />
            <OAuthDeviceCodeModal />
          </>
        ) : <App />}
      </FigmaLoading>
      <ConsentDialog
        isOpen={showConsentDialog}
        onAgree={handleConsentAgree}
        onCancel={handleConsentDecline}
      />
      <Initiator />
      <ConfirmDialog />
      <ImportedTokensDialog />
      <PushDialog />
      {
        !showLoadingScreen && <PullDialog />
      }
      <WindowResizer />
      {/* On a first launch, wait until the launch screen and consent dialog are gone. */}
      {!showLaunchScreen && !showConsentDialog && <OnboardingFlow />}
      <SecondScreenSync />
      <AuthModal />
      <BitbucketMigrationDialog />
      <BitbucketSecurityNotice />
      <GenericVersionedHeaderMigrationDialog />
    </Box>
  );

  return <AuthContextProvider authData={authData}>{appContent}</AuthContextProvider>;
};
