/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ConfirmDialog, ToastContainer } from './components/CommonUI';
import { EditorWorkspace } from './components/EditorWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeatureStatusModal } from './components/FeatureStatusModal';
import { HomeScreen } from './components/HomeScreen';
import { NewProjectModal } from './components/NewProjectModal';
import { PremiumModal } from './components/PremiumModal';
import { SettingsView } from './components/SettingsView';
import { TemplatesHubView } from './components/TemplatesHubView';
import { TutorialOverlay } from './components/TutorialOverlay';
import { VexoraSplashScreen } from './components/VexoraLogo';
import { VexoraProvider, useVexora } from './state/useVexoraStore';

const VexoraShell: React.FC = () => {
  const { screen, setScreen, toasts, dismissToast, confirmDialog, closeConfirm } = useVexora();
  const [booting, setBooting] = useState(true);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('template')) {
      setScreen('templates');
    }
  }, [setScreen]);

  return (
    <>
      {booting && <VexoraSplashScreen onDone={() => setBooting(false)} />}

      {screen === 'home' && (
        <HomeScreen
          onOpenNewProject={() => setNewProjectOpen(true)}
          onOpenStatus={() => setStatusOpen(true)}
        />
      )}

      {screen === 'templates' && <TemplatesHubView />}

      {screen === 'editor' && (
        <EditorWorkspace
          onOpenNewProject={() => setNewProjectOpen(true)}
          onOpenStatus={() => setStatusOpen(true)}
        />
      )}

      {screen === 'settings' && (
        <SettingsView onOpenStatus={() => setStatusOpen(true)} />
      )}

      <TutorialOverlay />
      <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
      <FeatureStatusModal open={statusOpen} onClose={() => setStatusOpen(false)} />
      <PremiumModal />
      <ConfirmDialog dialog={confirmDialog} onClose={closeConfirm} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <VexoraProvider>
        <VexoraShell />
      </VexoraProvider>
    </ErrorBoundary>
  );
}
