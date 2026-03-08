import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, RotateCcw, Save, Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTodayDrillCount, updateDrillCount } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";

interface DrillCounterProps {
  drillId?: string;
  drillName?: string;
}

export default function DrillCounter({ drillId = "default", drillName = "훈련 카운터" }: DrillCounterProps) {
  const [, setLocation] = useLocation();
  const [count, setCount] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bestDuration, setBestDuration] = useState(0);
  const [totalSets, setTotalSets] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  const fetchTodayCount = useCallback(async () => {
    try {
      const data = await getTodayDrillCount(drillId);
      setCount(data.count);
      setBestDuration(data.best_duration || 0);
      setTotalSets(data.total_sets || 0);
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
        setDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRunning]);

  const handleCountTap = async () => {
    const newCount = count + 1;
    setCount(newCount);
    // Silent background save for count
    updateDrillCount(drillId, newCount).catch(console.error);
  };

  const handleReset = async () => {
    if (confirm("카운트를 초기화하시겠습니까?")) {
      setCount(0);
      setDuration(0);
      await updateDrillCount(drillId, 0);
      toast({ title: "초기화 완료" });
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setIsRunning(false);
    try {
      await updateDrillCount(drillId, count, duration);
      await fetchTodayCount();
      toast({
        title: "저장 완료",
        description: `${count}회, ${formatDuration(duration)} 기록되었습니다.`,
      });
      setDuration(0);
    } catch (err) {
      toast({
        title: "저장 실패",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground animate-pulse">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col p-6 max-w-md mx-auto">
      <header className="flex items-center justify-between mb-8">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/")}>
          <ArrowLeft className="w-6 h-6" />
        </Button>
        <h1 className="text-xl font-semibold">{drillName}</h1>
        <div className="w-10" />
      </header>

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-4 mb-12">
        <div className="text-center p-3 rounded-2xl bg-accent/50 border border-border/50">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Today</p>
          <p className="text-lg font-bold">{count}</p>
        </div>
        <div className="text-center p-3 rounded-2xl bg-accent/50 border border-border/50">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Sets</p>
          <p className="text-lg font-bold">{totalSets}</p>
        </div>
        <div className="text-center p-3 rounded-2xl bg-accent/50 border border-border/50">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Best</p>
          <p className="text-lg font-bold">{bestDuration > 0 ? formatDuration(bestDuration).split(':').slice(1).join(':') : '--:--'}</p>
        </div>
      </div>

      {/* Main Counter Area */}
      <div className="flex-1 flex flex-col items-center justify-center">
        <div className="text-sm font-mono text-muted-foreground mb-4 tabular-nums">
          {formatDuration(duration)}
        </div>
        
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleCountTap}
          className="w-64 h-64 rounded-full glassmorphism border-2 border-primary/20 flex flex-col items-center justify-center shadow-2xl relative group"
        >
          <div className="absolute inset-0 rounded-full bg-primary/5 group-hover:bg-primary/10 transition-colors" />
          <span className="text-7xl font-bold tracking-tighter z-10">{count}</span>
          <span className="text-xs text-muted-foreground mt-2 uppercase tracking-widest z-10">Tap to Count</span>
        </motion.button>
      </div>

      {/* Controls */}
      <div className="mt-auto pt-12 flex items-center justify-between gap-4">
        <Button 
          variant="outline" 
          size="lg" 
          className="flex-1 rounded-2xl h-14"
          onClick={handleReset}
        >
          <RotateCcw className="w-5 h-5 mr-2" />
          Reset
        </Button>
        
        <Button 
          variant={isRunning ? "secondary" : "default"}
          size="lg" 
          className="flex-1 rounded-2xl h-14"
          onClick={() => setIsRunning(!isRunning)}
        >
          {isRunning ? <Pause className="w-5 h-5 mr-2" /> : <Play className="w-5 h-5 mr-2" />}
          {isRunning ? "Pause" : "Start"}
        </Button>

        <Button 
          variant="default" 
          size="lg" 
          className="flex-1 rounded-2xl h-14 bg-blue-600 hover:bg-blue-500 text-white"
          onClick={handleSave}
          disabled={isSaving || count === 0}
        >
          <Save className="w-5 h-5 mr-2" />
          Save
        </Button>
      </div>
    </div>
  );
}
