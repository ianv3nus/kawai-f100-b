import { memo, useEffect, useRef, type RefObject } from 'react';
import type { Kawai100FEngine, VcfTopologyMode } from '../audio/kawai100fEngine';

interface SynthOscilloscopeProps {
  engineRef: RefObject<Kawai100FEngine | null>;
  audioOn: boolean;
  scopeMode: 'wave' | 'fft';
  topologyMode: VcfTopologyMode;
  onToggleMode: () => void;
}

// Memoized oscilloscope: owns canvasRef and rAF loop; idle sleep when silent/hidden/off.
export const SynthOscilloscope = memo(function SynthOscilloscope({
  engineRef,
  audioOn,
  scopeMode,
  topologyMode,
  onToggleMode,
}: SynthOscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const timeData = new Uint8Array(1024);
    const freqData = new Uint8Array(512);
    let silentFrames = 0;
    let sleepTimer: number | null = null;
    let cancelled = false;

    const drawBaseline = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.fillStyle = '#090C10';
      ctx2d.fillRect(0, 0, w, h);
      ctx2d.strokeStyle = '#19212B';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();
    };

    if (!audioOn) {
      drawBaseline();
      return;
    }

    const scheduleProbe = () => {
      if (cancelled || sleepTimer !== null) return;
      sleepTimer = window.setTimeout(() => {
        sleepTimer = null;
        if (cancelled) return;
        if (document.hidden) {
          scheduleProbe();
          return;
        }
        const analyser = engineRef.current?.getAnalyser();
        if (!analyser) {
          scheduleProbe();
          return;
        }
        analyser.getByteTimeDomainData(timeData);
        let maxDev = 0;
        for (let i = 0; i < timeData.length; i += 8) {
          const d = Math.abs(timeData[i] - 128);
          if (d > maxDev) maxDev = d;
        }
        if (maxDev > 1) {
          silentFrames = 0;
          rafRef.current = requestAnimationFrame(draw);
        } else {
          scheduleProbe();
        }
      }, 180);
    };

    // 30 fps is plenty for a small scope and halves its main-thread cost.
    let lastDraw = 0;
    const draw = (now: number) => {
      if (cancelled) return;
      if (document.hidden) {
        scheduleProbe();
        return;
      }
      if (now - lastDraw < 30) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;

      const analyser = engineRef.current?.getAnalyser();
      if (!analyser) {
        drawBaseline();
        scheduleProbe();
        return;
      }

      analyser.getByteTimeDomainData(timeData);
      let maxDev = 0;
      for (let i = 0; i < timeData.length; i += 4) {
        const d = Math.abs(timeData[i] - 128);
        if (d > maxDev) maxDev = d;
      }

      if (maxDev <= 1) {
        silentFrames++;
        if (silentFrames >= 10) {
          drawBaseline();
          scheduleProbe();
          return;
        }
      } else {
        silentFrames = 0;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx2d.fillStyle = '#090C10';
      ctx2d.fillRect(0, 0, w, h);

      ctx2d.strokeStyle = '#19212B';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      const stroke = topologyMode === 'mod470' ? '#34D399' : '#46B2E8';
      ctx2d.strokeStyle = stroke;
      ctx2d.lineWidth = 1.8;
      if (scopeMode === 'wave') {
        ctx2d.beginPath();
        const slice = w / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * h) / 2;
          if (i === 0) ctx2d.moveTo(0, y);
          else ctx2d.lineTo(i * slice, y);
        }
        ctx2d.stroke();
      } else {
        analyser.getByteFrequencyData(freqData);
        const barW = w / 56;
        ctx2d.fillStyle = stroke;
        for (let i = 0; i < 56; i++) {
          const idx = Math.floor(Math.pow(i / 56, 1.8) * (freqData.length - 1));
          const bh = (freqData[idx] / 255) * (h - 2);
          ctx2d.fillRect(i * barW, h - bh, Math.max(2, barW - 1), bh);
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    drawBaseline();
    scheduleProbe();
    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (sleepTimer !== null) window.clearTimeout(sleepTimer);
    };
  }, [engineRef, audioOn, scopeMode, topologyMode]);

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onToggleMode}
        title="Cambiar entre onda y espectro FFT"
        className="px-1.5 h-[24px] text-[9.5px] font-mono rounded bg-[#0D1014] border border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
      >
        {scopeMode === 'wave' ? 'ONDA' : 'FFT'}
      </button>
      <canvas
        ref={canvasRef}
        width={130}
        height={24}
        className="w-[100px] xl:w-[130px] h-[24px] rounded border border-[#242C38] bg-[#090C10] block"
      />
    </div>
  );
});
