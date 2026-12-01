'use client';

import { useEffect, useState } from 'react';
import { playSignalAudio, subscribeAudioPlayback } from '@/audio/webAudioEngine';

export function useAudioPlayback(onError?: (msg: string | null) => void) {
  const [state, setState] = useState<{ key: string | null; progress: number }>({
    key: null,
    progress: 0,
  });

  useEffect(() => {
    return subscribeAudioPlayback(({ key, progress, error }) => {
      setState({ key, progress });
      if (error && onError) {
        onError(error);
      }
    });
  }, [onError]);

  const togglePlay = async (samples: number[], fs: number, key: string) => {
    try {
      await playSignalAudio(samples, fs, key);
    } catch (err) {
      if (onError) {
        onError(err instanceof Error ? err.message : 'No se pudo reproducir el audio.');
      }
    }
  };

  return {
    playingKey: state.key,
    progress: state.progress,
    togglePlay,
  };
}
