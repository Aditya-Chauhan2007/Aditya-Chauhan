import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConceptBundle, VideoScene } from '../types/concept';

interface VideoExplainerProps {
  concept: ConceptBundle;
}

const ACCENT_HEX: Record<VideoScene['accentColor'], { main: string; light: string; glow: string }> = {
  cobalt: { main: '#0284C7', light: '#38BDF8', glow: 'rgba(2, 132, 199, 0.16)' },
  emerald: { main: '#059669', light: '#34D399', glow: 'rgba(5, 150, 105, 0.16)' },
  amber: { main: '#D97706', light: '#FBBF24', glow: 'rgba(217, 119, 6, 0.16)' },
};

function base64ToWavUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const VideoExplainer: React.FC<VideoExplainerProps> = ({ concept }) => {
  const { videoScenes, topic } = concept;
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1 within current scene
  const [showCaptions, setShowCaptions] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1 | 1.25>(1);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const audioBufferRef = useRef<Map<string, ArrayBuffer>>(new Map());
  const audioPromiseRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const progressRef = useRef(0);
  const animTimeRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);

  const currentScene = videoScenes[sceneIndex] ?? videoScenes[0];
  progressRef.current = progress;

  const totalDuration = useMemo(
    () => videoScenes.reduce((acc, s) => acc + s.durationSec, 0),
    [videoScenes]
  );

  // Reset when topic changes
  useEffect(() => {
    setSceneIndex(0);
    setIsPlaying(false);
    setProgress(0);
    progressRef.current = 0;
    setAudioNotice(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    audioCacheRef.current.clear();
    audioBufferRef.current.clear();
    audioPromiseRef.current.clear();
  }, [concept.id]);

  // Cleanup audio URLs on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      audioCacheRef.current.clear();
      audioBufferRef.current.clear();
    };
  }, []);

  const fetchSceneAudio = useCallback(async (scene: VideoScene): Promise<string | null> => {
    const cached = audioCacheRef.current.get(scene.id);
    if (cached) return cached;

    const inflight = audioPromiseRef.current.get(scene.id);
    if (inflight) return inflight;

    const task = (async () => {
      try {
        const res = await fetch('/api/narrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: scene.narration, voice: 'Kore' }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Voiceover synthesis unavailable.');
        }
        const data = await res.json();
        if (!data.audioBase64) {
          throw new Error('Voiceover audio was empty.');
        }
        const url = base64ToWavUrl(data.audioBase64, data.mimeType || 'audio/wav');
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        audioBufferRef.current.set(scene.id, bytes.buffer);
        audioCacheRef.current.set(scene.id, url);
        setAudioNotice(null);
        return url;
      } catch (err) {
        setAudioNotice(
          err instanceof Error
            ? `${err.message} Playing visual storyboard without voiceover.`
            : 'Voiceover unavailable; playing visual storyboard.'
        );
        return null;
      } finally {
        audioPromiseRef.current.delete(scene.id);
      }
    })();

    audioPromiseRef.current.set(scene.id, task);
    return task;
  }, []);

  // Preload the first scene's audio immediately so clicking Play starts sound without delay
  useEffect(() => {
    if (voiceEnabled && videoScenes[0] && !audioCacheRef.current.has(videoScenes[0].id)) {
      void fetchSceneAudio(videoScenes[0]);
    }
  }, [concept.id, voiceEnabled, videoScenes, fetchSceneAudio]);

  // Synchronize audio playback when playing or switching scenes
  useEffect(() => {
    let cancelled = false;
    const audio = audioRef.current;

    if (!isPlaying || !voiceEnabled || !currentScene) {
      if (audio) audio.pause();
      setAudioLoading(false);
      return;
    }

    // Preload next scene narration silently
    const nextScene = videoScenes[sceneIndex + 1];
    if (nextScene && !audioCacheRef.current.has(nextScene.id)) {
      void fetchSceneAudio(nextScene);
    }

    (async () => {
      const alreadyCached = audioCacheRef.current.has(currentScene.id);
      if (!alreadyCached) {
        setAudioLoading(true);
      }
      const url = await fetchSceneAudio(currentScene);
      if (cancelled) return;
      setAudioLoading(false);

      if (!url || !audio) return;

      if (audio.src !== url) {
        audio.src = url;
      }
      audio.muted = false;
      audio.volume = 1;
      audio.playbackRate = playbackRate;

      const startPlayback = async () => {
        if (cancelled) return;
        const pct = progressRef.current;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          const targetTime = pct * audio.duration;
          if (Math.abs(audio.currentTime - targetTime) > 0.35) {
            audio.currentTime = targetTime;
          }
        }
        try {
          await audio.play();
        } catch {
          // If browser autoplay policy rejects delayed playback, user can tap Play again
        }
      };

      if (audio.readyState >= 1) {
        await startPlayback();
      } else {
        const onMeta = () => {
          audio.removeEventListener('loadedmetadata', onMeta);
          void startPlayback();
        };
        audio.addEventListener('loadedmetadata', onMeta);
        void startPlayback();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPlaying, voiceEnabled, sceneIndex, currentScene, playbackRate, fetchSceneAudio, videoScenes]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Handle canvas animation & scene progression loop
  useEffect(() => {
    let rafId = 0;

    const renderFrame = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      if (isPlaying && !audioLoading && currentScene) {
        animTimeRef.current += dt * playbackRate;
        const audio = audioRef.current;
        const audioIsActive =
          voiceEnabled &&
          audio &&
          !audio.paused &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0;

        if (audioIsActive) {
          setProgress(Math.min(1, audio.currentTime / audio.duration));
        } else {
          setProgress((prev) => {
            const dur = Math.max(4, currentScene.durationSec || 10);
            const next = prev + (dt * playbackRate) / dur;
            if (next >= 1) {
              if (sceneIndex < videoScenes.length - 1) {
                setSceneIndex((idx) => idx + 1);
                return 0;
              } else {
                setIsPlaying(false);
                return 1;
              }
            }
            return next;
          });
        }
      }

      const canvas = canvasRef.current;
      if (canvas && currentScene) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawSceneCanvas(ctx, currentScene, sceneIndex, videoScenes.length, topic, animTimeRef.current, progressRef.current, showCaptions);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [
    isPlaying,
    audioLoading,
    playbackRate,
    voiceEnabled,
    currentScene,
    sceneIndex,
    videoScenes.length,
    topic,
    showCaptions,
  ]);

  const handleAudioEnded = () => {
    if (sceneIndex < videoScenes.length - 1) {
      setSceneIndex((idx) => idx + 1);
      setProgress(0);
    } else {
      setIsPlaying(false);
      setProgress(1);
    }
  };

  const handleSelectScene = (index: number) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSceneIndex(index);
    setProgress(0);
  };

  const primeAudioForScene = (targetScene: VideoScene | undefined) => {
    const audio = audioRef.current;
    if (!audio || !voiceEnabled || !targetScene) return;
    const cachedUrl = audioCacheRef.current.get(targetScene.id);
    if (cachedUrl) {
      if (audio.src !== cachedUrl) {
        audio.src = cachedUrl;
      }
      audio.muted = false;
      audio.volume = 1;
      void audio.play().catch(() => {});
    }
  };

  const handleTogglePlay = () => {
    const nextPlaying = !isPlaying;
    let targetScene = currentScene;
    if (nextPlaying && sceneIndex === videoScenes.length - 1 && progress >= 0.99) {
      setSceneIndex(0);
      setProgress(0);
      progressRef.current = 0;
      targetScene = videoScenes[0];
    }
    if (nextPlaying) {
      primeAudioForScene(targetScene);
    }
    setIsPlaying(nextPlaying);
  };

  const handleRestart = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSceneIndex(0);
    setProgress(0);
    progressRef.current = 0;
    primeAudioForScene(videoScenes[0]);
    setIsPlaying(true);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setAudioNotice('Video export is not supported in this browser.');
      return;
    }
    if (!currentScene) return;

    setIsExporting(true);
    setAudioNotice(null);

    let exportAudioCtx: AudioContext | null = null;
    let exportSource: AudioBufferSourceNode | null = null;

    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      let clipDurationMs = Math.min(12000, Math.max(6000, (currentScene.durationSec || 10) * 1000));

      if (voiceEnabled) {
        await fetchSceneAudio(currentScene);
        const rawBuf = audioBufferRef.current.get(currentScene.id);
        if (rawBuf && typeof AudioContext !== 'undefined') {
          try {
            exportAudioCtx = new AudioContext();
            const decoded = await exportAudioCtx.decodeAudioData(rawBuf.slice(0));
            const dest = exportAudioCtx.createMediaStreamDestination();
            exportSource = exportAudioCtx.createBufferSource();
            exportSource.buffer = decoded;
            exportSource.connect(dest);
            tracks.push(...dest.stream.getAudioTracks());
            clipDurationMs = Math.min(16000, Math.max(4000, Math.round(decoded.duration * 1000)));
          } catch {
            // Fall back to video-only track if browser AudioContext fails
          }
        }
      }

      const combinedStream = new MediaStream(tracks);
      const preferredMime = tracks.some((t) => t.kind === 'audio')
        ? MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, { mimeType: preferredMime });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        if (exportSource) {
          try {
            exportSource.stop();
          } catch {
            // ignore
          }
        }
        if (exportAudioCtx) {
          void exportAudioCtx.close();
        }
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-explainer.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setIsExporting(false);
      };

      setProgress(0);
      progressRef.current = 0;
      recorder.start();
      if (exportSource) {
        exportSource.start(0);
      }
      if (!isPlaying) setIsPlaying(true);

      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, clipDurationMs);
    } catch {
      if (exportAudioCtx) {
        void exportAudioCtx.close();
      }
      setIsExporting(false);
      setAudioNotice('Could not export video clip in this browser.');
    }
  };

  if (!currentScene) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        No video scenes available for this concept.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <audio
        ref={audioRef}
        onEnded={handleAudioEnded}
        onError={() => setAudioLoading(false)}
        className="hidden"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            AI Video Explainer Studio
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Animated visual storyboard with Gemini voiceover narration · {videoScenes.length} chapters ·{' '}
            <span className="font-mono tabular-nums">{totalDuration}s</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCaptions((c) => !c)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showCaptions
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Captions className="h-3.5 w-3.5" />
            <span>{showCaptions ? 'Captions On' : 'Captions Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              voiceEnabled
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{voiceEnabled ? 'Voiceover On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportVideo}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{isExporting ? 'Recording With Audio…' : 'Export Clip (.webm)'}</span>
          </button>
        </div>
      </div>

      {audioNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {audioNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="relative bg-slate-950 aspect-video">
            <canvas
              ref={canvasRef}
              width={960}
              height={540}
              className="h-full w-full block"
            />
            {audioLoading && (
              <div className="absolute top-4 right-4 inline-flex items-center gap-2 rounded-md bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                <span>Synthesizing Gemini voiceover…</span>
              </div>
            )}
          </div>

          {/* Player Controls */}
          <div className="border-t border-slate-200 bg-white p-4 space-y-3">
            {/* Scrubber */}
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs tabular-nums text-slate-500 w-10">
                0{sceneIndex + 1}/0{videoScenes.length}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(progress * 100)}
                aria-label="Scene playback progress"
                onChange={(e) => {
                  const pct = Number(e.target.value) / 100;
                  setProgress(pct);
                  if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
                    audioRef.current.currentTime = pct * audioRef.current.duration;
                  }
                }}
                className="flex-1 accent-sky-600 cursor-pointer h-1.5"
              />
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {Math.round(progress * currentScene.durationSec)}s / {currentScene.durationSec}s
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 transition-colors min-h-[40px]"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play Explainer'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectScene(Math.max(0, sceneIndex - 1))}
                  disabled={sceneIndex === 0}
                  aria-label="Previous scene"
                  className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectScene(Math.min(videoScenes.length - 1, sceneIndex + 1))}
                  disabled={sceneIndex === videoScenes.length - 1}
                  aria-label="Next scene"
                  className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  aria-label="Restart explainer"
                  className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
                {([0.75, 1, 1.25] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className={`rounded-md px-2.5 py-1 text-xs font-mono tabular-nums transition-colors ${
                      playbackRate === rate
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Chapters & Script Deck */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-500">Scene Chapters</h3>
            <div className="space-y-2">
              {videoScenes.map((scene, idx) => {
                const active = idx === sceneIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleSelectScene(idx)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-sky-300 bg-sky-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-mono tabular-nums ${active ? 'text-sky-700 font-semibold' : 'text-slate-400'}`}>
                        Chapter 0{idx + 1}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">{scene.durationSec}s</span>
                    </div>
                    <p className={`mt-1 text-sm font-semibold ${active ? 'text-slate-900' : 'text-slate-800'}`}>
                      {scene.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {currentScene && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h4 className="text-xs font-semibold text-slate-500">Current Narration Script</h4>
              <p className="text-sm leading-relaxed text-slate-700">{currentScene.narration}</p>
              {currentScene.equation && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-xs text-slate-800">
                  {currentScene.equation}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

function drawSceneCanvas(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  sceneIndex: number,
  totalScenes: number,
  topic: string,
  t: number,
  progress: number,
  showCaptions: boolean
) {
  const W = 960;
  const H = 540;
  const accent = ACCENT_HEX[scene.accentColor] ?? ACCENT_HEX.cobalt;

  // Clean slate dark studio backdrop for high visual clarity
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Soft ambient glow behind visual stage
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.45, 340);
  grad.addColorStop(0, accent.glow);
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Top editorial bar inside video
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(`CHAPTER 0${sceneIndex + 1} / 0${totalScenes}  ·  ${topic.toUpperCase().slice(0, 44)}`, 44, 46);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 26px "Bricolage Grotesque", sans-serif';
  const titleLines = wrapCanvasText(ctx, scene.title, W - 88, 1);
  ctx.fillText(titleLines[0] ?? scene.title, 44, 82);

  // Progress bar across top
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(44, 100, W - 88, 3);
  ctx.fillStyle = accent.light;
  ctx.fillRect(44, 100, (W - 88) * Math.max(0.02, progress), 3);

  // Center Animated Visualization Stage
  const cx = 345;
  const cy = 288;

  if (scene.visualStyle === 'wave') {
    // Dual interfering / dispersing waves
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      ctx.strokeStyle = layer === 0 ? accent.light : layer === 1 ? '#FBBF24' : 'rgba(248, 250, 252, 0.35)';
      ctx.lineWidth = layer === 0 ? 3 : 2;
      const freq = 0.022 + layer * 0.008;
      const amp = 44 - layer * 10;
      for (let x = 70; x <= 595; x += 4) {
        const y = cy + Math.sin(x * freq - t * (2.8 + layer * 0.5)) * amp;
        if (x === 70) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Crest marker dot
    const markerX = 220 + ((t * 90) % 300);
    const markerY = cy + Math.sin(markerX * 0.022 - t * 2.8) * 44;
    ctx.beginPath();
    ctx.arc(markerX, markerY, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  } else if (scene.visualStyle === 'network') {
    const layers = [
      [{ x: 135, y: 220 }, { x: 135, y: 290 }, { x: 135, y: 360 }],
      [{ x: 310, y: 190 }, { x: 310, y: 255 }, { x: 310, y: 320 }, { x: 310, y: 385 }],
      [{ x: 485, y: 245 }, { x: 485, y: 330 }],
    ];
    // Connections
    for (let l = 0; l < layers.length - 1; l++) {
      layers[l].forEach((n1, i) => {
        layers[l + 1].forEach((n2, j) => {
          const pulse = (Math.sin(t * 3 + i + j) + 1) / 2;
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.15 + pulse * 0.45})`;
          ctx.lineWidth = 1.4 + pulse;
          ctx.beginPath();
          ctx.moveTo(n1.x, n1.y);
          ctx.lineTo(n2.x, n2.y);
          ctx.stroke();
        });
      });
    }
    // Nodes
    layers.forEach((col, cIdx) => {
      col.forEach((n, nIdx) => {
        const glowR = 14 + Math.sin(t * 3 + cIdx + nIdx) * 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
        ctx.fillStyle = cIdx === 2 ? '#F8FAFC' : accent.main;
        ctx.fill();
        ctx.strokeStyle = accent.light;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    });
  } else if (scene.visualStyle === 'cycle') {
    const radius = 105;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const activeAngle = t * 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, activeAngle, activeAngle + Math.PI * 0.6);
    ctx.strokeStyle = accent.light;
    ctx.lineWidth = 5;
    ctx.stroke();

    const count = Math.max(3, (scene.keyPoints ?? []).length);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      const nx = cx + Math.cos(a) * radius;
      const ny = cy + Math.sin(a) * radius;
      ctx.beginPath();
      ctx.arc(nx, ny, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      ctx.strokeStyle = accent.light;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`0${i + 1}`, nx, ny + 4);
      ctx.textAlign = 'left';
    }
  } else if (scene.visualStyle === 'orbit') {
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = accent.main;
    ctx.fill();
    [70, 115].forEach((r, idx) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.58, idx * 0.6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const angle = t * (2.2 - idx * 0.6);
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r * 0.58;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? accent.light : '#FBBF24';
      ctx.fill();
    });
  } else if (scene.visualStyle === 'bars') {
    const bars = 6;
    for (let i = 0; i < bars; i++) {
      const bh = 60 + Math.abs(Math.sin(t * 2 + i * 0.8)) * 120;
      const bx = 110 + i * 74;
      const by = 390 - bh;
      drawRoundedRect(ctx, bx, by, 44, bh, 6);
      ctx.fillStyle = i % 2 === 0 ? accent.main : accent.light;
      ctx.fill();
    }
  } else {
    // 'flow' default: progressive blocks with traveling energy particles
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const bx = 80 + i * 182;
      const by = cy - 42;
      drawRoundedRect(ctx, bx, by, 136, 84, 12);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      ctx.strokeStyle = accent.light;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      const label = scene.keyPoints[i] ?? `Stage ${i + 1}`;
      const flowLines = wrapCanvasText(ctx, label, 118, 2);
      ctx.textAlign = 'center';
      if (flowLines.length === 1) {
        ctx.fillText(flowLines[0], bx + 68, cy + 5);
      } else {
        ctx.fillText(flowLines[0], bx + 68, cy - 4);
        ctx.fillText(flowLines[1], bx + 68, cy + 14);
      }
      ctx.textAlign = 'left';

      if (i < steps - 1) {
        const px = bx + 136 + ((t * 60) % 46);
        ctx.beginPath();
        ctx.moveTo(bx + 138, cy);
        ctx.lineTo(bx + 180, cy);
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, cy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = accent.light;
        ctx.fill();
      }
    }
  }

  // Right Side Key Callouts Panel inside Video
  const panelX = 620;
  const panelY = 142;
  drawRoundedRect(ctx, panelX, panelY, 296, 276, 12);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = accent.light;
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText('KEY VISUAL TAKEAWAYS', panelX + 20, panelY + 30);

  (scene.keyPoints ?? []).slice(0, 3).forEach((pt, idx) => {
    const itemY = panelY + 62 + idx * 48;
    ctx.fillStyle = accent.main;
    ctx.beginPath();
    ctx.arc(panelX + 28, itemY - 5, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    const lines = wrapCanvasText(ctx, pt, 232, 2);
    ctx.fillText(lines[0] ?? '', panelX + 44, itemY);
    if (lines[1]) {
      ctx.fillText(lines[1], panelX + 44, itemY + 17);
    }
  });

  if (scene.equation) {
    drawRoundedRect(ctx, panelX + 20, panelY + 214, 256, 42, 8);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 13px "IBM Plex Mono", monospace';
    const eqLines = wrapCanvasText(ctx, scene.equation, 232, 1);
    ctx.fillText(eqLines[0] ?? '', panelX + 32, panelY + 240);
  }

  // Bottom Captions Strip
  if (showCaptions && scene.caption) {
    drawRoundedRect(ctx, 44, H - 82, W - 88, 56, 8);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const capLines = wrapCanvasText(ctx, scene.caption, W - 128, 2);
    if (capLines.length <= 1) {
      ctx.fillText(capLines[0] ?? '', W / 2, H - 49);
    } else {
      ctx.fillText(capLines[0], W / 2, H - 59);
      ctx.fillText(capLines[1], W / 2, H - 39);
    }
    ctx.textAlign = 'left';
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) {
        break;
      }
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 1) {
    const lastIdx = maxLines - 1;
    while (ctx.measureText(`${lines[lastIdx]}…`).width > maxWidth && lines[lastIdx].length > 4) {
      lines[lastIdx] = lines[lastIdx].slice(0, -1);
    }
    const joinedWords = lines.join(' ').split(/\s+/).length;
    if (joinedWords < words.length && !lines[lastIdx].endsWith('…')) {
      lines[lastIdx] = `${lines[lastIdx]}…`;
    }
  }
  return lines;
}
