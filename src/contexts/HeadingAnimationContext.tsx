import React, { createContext, useContext, useMemo } from 'react';
import { HeadingAnimationSettings } from '../types';
import {
  DEFAULT_HEADING_ANIMATION_SETTINGS,
  normalizeHeadingAnimationSettings,
} from '../utils/headingAnimation';

interface HeadingAnimationContextValue {
  settings: HeadingAnimationSettings;
}

const HeadingAnimationContext = createContext<HeadingAnimationContextValue>({
  settings: DEFAULT_HEADING_ANIMATION_SETTINGS,
});

export const HeadingAnimationProvider: React.FC<{
  settings?: Partial<HeadingAnimationSettings> | null;
  children: React.ReactNode;
}> = ({ settings, children }) => {
  const normalized = useMemo(() => normalizeHeadingAnimationSettings(settings), [settings]);
  const value = useMemo(() => ({ settings: normalized }), [normalized]);
  return (
    <HeadingAnimationContext.Provider value={value}>
      {children}
    </HeadingAnimationContext.Provider>
  );
};

export function useHeadingAnimationSettings(): HeadingAnimationSettings {
  return useContext(HeadingAnimationContext).settings;
}
