import { useState, useEffect, useCallback, useImperativeHandle, forwardRef, useRef } from "react";
import { RotateCcw, Save, Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTodayDrillCount, updateDrillCount } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

interface DrillCounterProps {
  drillId?: string;
  drillName?: string;
  onToggle?: (isRunning: boolean) => void;
}

export interface DrillCounterHandle {
  incrementCount: () => void;
  startTimer: () => void;
  pauseAndIncrement: (sessionDurationMs?: number) => void;
}

export const DrillCounter = forwardRef<DrillCounterHandle, DrillCounterProps>(
  ({ drillId = "default", drillName = "훈련 카운터", onToggle }, ref) => {
  const [count, setCount] = useState(0);
  const [bestDuration, setBestDuration] = useState(0);
  const [totalSets, setTotalSets] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionHistory, setSessionHistory] = useState<{session: number, duration: number}[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  const countRef = useRef(0);
  const isRunningRef = useRef(false);
  const internalTimerRef = useRef(0);
  const [displayDuration, setDisplayDuration] = useState(0);

  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDurationFull = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const doIncrementWithDuration = useCallback((sessionDurationSec: number) => {
    const currentCount = countRef.current;
    const newCount = currentCount + 1;
    countRef.current = newCount;
    setCount(newCount);

    console.log('[DrillCounter] increment:', { newCount, sessionDurationSec });

    if (sessionDurationSec > 0) {
      setSessionHistory(prev => [...prev, { session: newCount, duration: sessionDurationSec }]);
      updateDrillCount(drillId, newCount, sessionDurationSec).catch(err =>
        console.error('Failed to update count:', err)
      );
    } else {
      updateDrillCount(drillId, newCount).catch(err =>
        console.error('Failed to update count:', err)
      );
    }
  }, [drillId]);

  useImperativeHandle(ref, () => ({
    incrementCount: () => {
      console.log('[DrillCounter] incrementCount via ref');
      doIncrementWithDuration(0);
    },
    startTimer: () => {
      console.log('[DrillCounter] startTimer via ref');
      if (!isRunningRef.current) {
        isRunningRef.current = true;
        setIsRunning(true);
      }
    },
    pauseAndIncrement: (sessionDurationMs?: number) => {
      const sessionSec = sessionDurationMs ? Math.round(sessionDurationMs / 1000) : 0;
      console.log('[DrillCounter] pauseAndIncrement via ref, sessionMs:', sessionDurationMs, 'sessionSec:', sessionSec);
      doIncrementWithDuration(sessionSec);
      isRunningRef.current = false;
      setIsRunning(false);
      internalTimerRef.current = 0;
      setDisplayDuration(0);
    },
  }), [doIncrementWithDuration]);

  const handleIncrement = useCallback(() => {
    const sessionDurationSec = internalTimerRef.current;
    doIncrementWithDuration(sessionDurationSec);
    // Reset timer for next set if desired, or keep it running. 
    // Usually manual increment means finishing a set.
    internalTimerRef.current = 0;
    setDisplayDuration(0);
  }, [doIncrementWithDuration]);

  const fetchTodayCount = useCallback(async () => {
    try {
      const data = await getTodayDrillCount(drillId);
      const c = data.count || 0;
      setCount(c);
      countRef.current = c;
      setBestDuration(data.best_duration || 0);
      setTotalSets(data.total_sets || 0);
      const history = data.session_history;
      if (Array.isArray(history) && history.length > 0) {
        setSessionHistory(history.map((h: any) => ({
          session: h.count || h.session || 0,
          duration: h.duration || 0
        })));
      }
    } catch (err) {
      console.error('Failed to fetch count:', err);
    } finally {
      setIsLoading(false);
    }
  }, [drillId]);

  useEffect(() => {
    fetchTodayCount();
  }, [fetchTodayCount]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRunning) {
      interval = setInterval(() => {
        internalTimerRef.current += 1;
        setDisplayDuration(internalTimerRef.current);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRunning]);

  const handleDecrement = async () => {
    const newCount = Math.max(0, countRef.current - 1);
    countRef.current = newCount;
    setCount(newCount);
    try {
      await updateDrillCount(drillId, newCount);
    } catch (err) {
      console.error('Failed to decrement count:', err);
    }
  };

  const handleReset = async () => {
    if (confirm("카운트를 초기화하시겠습니까?")) {
      countRef.current = 0;
      internalTimerRef.current = 0;
      setCount(0);
      setDisplayDuration(0);
      setSessionHistory([]);
      await updateDrillCount(drillId, 0);
      toast({ title: "초기화 완료" });
    }
  };

  if (isLoading) return null;

  return (
    <div className="flex flex-col w-full max-w-md mx-auto" data-testid="drill-counter">
      <div className="grid grid-cols-3 gap-2 mb-6">
        <div className="text-center p-2 rounded-xl bg-white/5 border border-white/10">
          <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1">Today</p>
          <p className="text-sm font-bold" data-testid="text-today-count">{count}</p>
        </div>
        <div className="text-center p-2 rounded-xl bg-white/5 border border-white/10">
          <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1">Sets</p>
          <p className="text-sm font-bold">{totalSets}</p>
        </div>
        <div className="text-center p-2 rounded-xl bg-white/5 border border-white/10">
          <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1">Best</p>
          <p className="text-sm font-bold">{bestDuration > 0 ? formatDuration(bestDuration) : '--:--'}</p>
        </div>
      </div>

      {sessionHistory.length > 0 && (
        <div className="mb-6 p-3 rounded-2xl bg-white/5 border border-white/10 w-full">
          <p className="text-[10px] text-white/40 uppercase tracking-widest mb-2">Session History</p>
          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
            {sessionHistory.map((session, idx) => (
              <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/10">
                <span className="text-xs font-bold text-blue-400">#{session.session}</span>
                <span className="text-xs font-mono text-foreground">{formatDuration(session.duration)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col items-center justify-center mb-8">
        <div className="text-sm font-mono text-white/40 mb-4 tabular-nums">
          {formatDurationFull(displayDuration)}
        </div>

        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleIncrement}
          className="w-56 h-56 rounded-full glassmorphism border-2 border-white/10 flex flex-col items-center justify-center shadow-2xl relative group overflow-visible"
          data-testid="button-tap-count"
        >
          <div className="absolute inset-0 rounded-full bg-blue-500/5 group-hover:bg-blue-500/10 transition-colors" />
          <span className="text-7xl font-bold tracking-tighter z-10" data-testid="text-main-count">{count}</span>
          <span className="text-[10px] text-white/40 mt-2 uppercase tracking-widest z-10">Tap to Count</span>
        </motion.button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" className="flex-1 rounded-xl bg-white/5 border-white/10 hover:bg-white/10" onClick={handleReset} data-testid="button-reset-drill">
          <RotateCcw className="w-4 h-4 mr-2" /> Reset
        </Button>
        <Button variant="default" className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-500 text-white" onClick={handleIncrement} data-testid="button-increment-drill">
          <Play className="w-4 h-4 mr-2" /> 카운트업
        </Button>
        <Button variant="secondary" className="flex-1 rounded-xl" onClick={handleDecrement} data-testid="button-decrement-drill">
          <Pause className="w-4 h-4 mr-2" /> 카운트 다운
        </Button>
      </div>
    </div>
  );
});
