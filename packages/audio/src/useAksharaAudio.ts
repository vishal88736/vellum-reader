import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { clampAmplitude } from "./helpers";

export interface AksharaTrack {
  url: string;
  title: string;
  artist?: string;
  durationMs: number;
}

export interface UseAksharaAudioResult {
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  playbackRate: number;
  amplitude: number;
  isOverlayActive: boolean;
  loadTrack: (track: AksharaTrack, autoplay?: boolean) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seekToMs: (ms: number) => void;
  skipBy: (deltaMs: number) => void;
  setRate: (rate: number) => void;
  playOverlayClip: (url: string, durationMs: number, onFinished?: () => void) => void;
}

/**
 * Cross-platform audio engine:
 * - Web: HTML5 Audio + Web Audio API AnalyserNode for real-time RMS amplitude.
 * - iOS / Android: expo-audio with background playback & lock-screen media controls.
 * - Offline sample:// URIs: deterministic simulation clock with smooth vocal amplitude envelope.
 */
export function useAksharaAudio(): UseAksharaAudioResult {
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [amplitude, setAmplitude] = useState(0);
  const [isOverlayActive, setIsOverlayActive] = useState(false);

  const trackRef = useRef<AksharaTrack | null>(null);
  const isPlayingRef = useRef(false);
  const rateRef = useRef(1);
  const posRef = useRef(0);
  const durRef = useRef(0);

  // Web HTML5 Audio + Web Audio API refs
  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const webOverlayRef = useRef<HTMLAudioElement | null>(null);
  const webCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  // Native expo-audio player ref
  const nativePlayerRef = useRef<{
    play: () => void;
    pause: () => void;
    seekTo: (seconds: number) => void;
    setPlaybackRate: (rate: number) => void;
    currentTime: number;
    duration: number;
    remove?: () => void;
    setActiveForLockScreen?: (active: boolean, meta?: Record<string, string>) => void;
  } | null>(null);

  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncPlaying = useCallback((next: boolean) => {
    isPlayingRef.current = next;
    setIsPlaying(next);
  }, []);

  const destroyNativePlayer = useCallback(() => {
    try {
      nativePlayerRef.current?.pause();
      nativePlayerRef.current?.setActiveForLockScreen?.(false);
      nativePlayerRef.current?.remove?.();
    } catch {
      // Safe cleanup on unmount
    }
    nativePlayerRef.current = null;
  }, []);

  const setupWebAnalyser = useCallback((el: HTMLAudioElement) => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = webCtxRef.current ?? new AudioCtx();
      webCtxRef.current = ctx;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const source = ctx.createMediaElementSource(el);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
    } catch {
      // Graceful fallback when browser blocks MediaElementSource (e.g. CORS or re-attach)
      analyserRef.current = null;
    }
  }, []);

  const loadTrack = useCallback(
    (track: AksharaTrack, autoplay = false) => {
      trackRef.current = track;
      posRef.current = 0;
      durRef.current = Math.max(1000, track.durationMs);
      setPositionMs(0);
      setDurationMs(durRef.current);

      const isSample = track.url.startsWith("sample://");

      if (Platform.OS === "web") {
        if (webAudioRef.current) {
          webAudioRef.current.pause();
          webAudioRef.current.src = "";
        }
        analyserRef.current = null;
        if (!isSample && typeof Audio !== "undefined") {
          const el = new Audio(track.url);
          el.crossOrigin = "anonymous";
          el.playbackRate = rateRef.current;
          el.ontimeupdate = () => {
            posRef.current = Math.round(el.currentTime * 1000);
            setPositionMs(posRef.current);
          };
          el.onloadedmetadata = () => {
            if (Number.isFinite(el.duration) && el.duration > 0) {
              durRef.current = Math.round(el.duration * 1000);
              setDurationMs(durRef.current);
            }
          };
          el.onended = () => {
            syncPlaying(false);
            setAmplitude(0);
          };
          webAudioRef.current = el;
          if (autoplay) {
            setupWebAnalyser(el);
            void el.play().catch(() => undefined);
          }
        }
        syncPlaying(autoplay);
        return;
      }

      // iOS / Android via expo-audio with background & lock-screen media controls
      destroyNativePlayer();
      if (!isSample) {
        try {
          // Lazy import avoids touching native module code on Web SSR.
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const expoAudio = require("expo-audio") as {
            createAudioPlayer: (uri: string) => NonNullable<typeof nativePlayerRef.current>;
            setAudioModeAsync?: (opts: Record<string, unknown>) => Promise<void>;
          };
          void expoAudio.setAudioModeAsync?.({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
          });
          const player = expoAudio.createAudioPlayer(track.url);
          player.setPlaybackRate(rateRef.current);
          player.setActiveForLockScreen?.(true, {
            title: track.title,
            artist: track.artist ?? "Akshara Reader",
          });
          nativePlayerRef.current = player;
          if (autoplay) player.play();
        } catch {
          nativePlayerRef.current = null;
        }
      }
      syncPlaying(autoplay);
    },
    [destroyNativePlayer, setupWebAnalyser, syncPlaying],
  );

  const play = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    if (Platform.OS === "web" && webAudioRef.current && !track.url.startsWith("sample://")) {
      if (!analyserRef.current) setupWebAnalyser(webAudioRef.current);
      void webAudioRef.current.play().catch(() => undefined);
    } else if (nativePlayerRef.current) {
      nativePlayerRef.current.play();
    }
    syncPlaying(true);
  }, [setupWebAnalyser, syncPlaying]);

  const pause = useCallback(() => {
    if (Platform.OS === "web" && webAudioRef.current) {
      webAudioRef.current.pause();
    } else if (nativePlayerRef.current) {
      nativePlayerRef.current.pause();
    }
    syncPlaying(false);
    setAmplitude(0);
  }, [syncPlaying]);

  const toggle = useCallback(() => {
    if (isPlayingRef.current) pause();
    else play();
  }, [pause, play]);

  const seekToMs = useCallback((ms: number) => {
    const next = Math.max(0, Math.min(durRef.current || 1, ms));
    posRef.current = next;
    setPositionMs(next);
    if (Platform.OS === "web" && webAudioRef.current) {
      webAudioRef.current.currentTime = next / 1000;
    } else if (nativePlayerRef.current) {
      nativePlayerRef.current.seekTo(next / 1000);
    }
  }, []);

  const skipBy = useCallback(
    (deltaMs: number) => {
      seekToMs(posRef.current + deltaMs);
    },
    [seekToMs],
  );

  const setRate = useCallback((rate: number) => {
    rateRef.current = rate;
    setPlaybackRate(rate);
    if (Platform.OS === "web" && webAudioRef.current) {
      webAudioRef.current.playbackRate = rate;
    } else if (nativePlayerRef.current) {
      nativePlayerRef.current.setPlaybackRate(rate);
    }
  }, []);

  const playOverlayClip = useCallback(
    (url: string, clipDurationMs: number, onFinished?: () => void) => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setIsOverlayActive(true);
      const isSample = url.startsWith("sample://");

      if (Platform.OS === "web" && !isSample && typeof Audio !== "undefined") {
        if (webOverlayRef.current) webOverlayRef.current.pause();
        const el = new Audio(url);
        webOverlayRef.current = el;
        el.onended = () => {
          setIsOverlayActive(false);
          setAmplitude(0);
          onFinished?.();
        };
        void el.play().catch(() => {
          overlayTimerRef.current = setTimeout(() => {
            setIsOverlayActive(false);
            setAmplitude(0);
            onFinished?.();
          }, Math.max(1200, Math.min(6000, clipDurationMs)));
        });
        return;
      }

      // Sample / native overlay clip timer with lively speaking amplitude
      overlayTimerRef.current = setTimeout(() => {
        setIsOverlayActive(false);
        setAmplitude(0);
        onFinished?.();
      }, Math.max(1500, Math.min(6000, clipDurationMs)));
    },
    [],
  );

  // Unified clock + live amplitude polling (real RMS from Web Audio AnalyserNode when available)
  useEffect(() => {
    const tick = setInterval(() => {
      const playingNow = isPlayingRef.current || isOverlayActive;
      if (!playingNow) {
        setAmplitude(0);
        return;
      }

      // Advance position for simulated sample tracks & read native player position
      const isSample = trackRef.current?.url.startsWith("sample://") ?? true;
      if (isPlayingRef.current && !isOverlayActive) {
        if (isSample) {
          const next = posRef.current + 120 * rateRef.current;
          if (next >= durRef.current && durRef.current > 0) {
            posRef.current = durRef.current;
            setPositionMs(durRef.current);
            syncPlaying(false);
            setAmplitude(0);
            return;
          }
          posRef.current = next;
          setPositionMs(next);
        } else if (nativePlayerRef.current) {
          posRef.current = Math.round(nativePlayerRef.current.currentTime * 1000);
          setPositionMs(posRef.current);
        }
      }

      // Amplitude from real Web Audio API AnalyserNode when live
      if (analyserRef.current && !isSample && !isOverlayActive) {
        const analyser = analyserRef.current;
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const norm = ((data[i] ?? 128) - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / Math.max(1, data.length));
        setAmplitude(clampAmplitude(rms * 3.4));
      } else {
        // Natural cadence envelope driving Akshu mouth & concentric soundwave rings
        const t = Date.now() / 1000;
        const env = 0.25 + 0.35 * Math.abs(Math.sin(t * 6.2)) + 0.32 * Math.abs(Math.sin(t * 11.4));
        setAmplitude(clampAmplitude(env));
      }
    }, 100);

    return () => clearInterval(tick);
  }, [isOverlayActive, syncPlaying]);

  useEffect(() => {
    return () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      if (webAudioRef.current) webAudioRef.current.pause();
      if (webOverlayRef.current) webOverlayRef.current.pause();
      destroyNativePlayer();
    };
  }, [destroyNativePlayer]);

  return {
    isPlaying,
    positionMs,
    durationMs,
    playbackRate,
    amplitude,
    isOverlayActive,
    loadTrack,
    play,
    pause,
    toggle,
    seekToMs,
    skipBy,
    setRate,
    playOverlayClip,
  };
}
