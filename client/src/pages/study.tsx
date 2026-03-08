import { motion } from "framer-motion";
import { 
  Search, 
  Menu, 
  X, 
  Calendar as CalendarIcon, 
  ShoppingBag, 
  Target, 
  FileText, 
  Globe, 
  Newspaper,
  BookOpen,
  ArrowLeft,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { useState, useEffect, useRef } from "react";
import { DrillCounter, type DrillCounterHandle } from "@/components/drill-counter-comp";
import { getStudyStats, updateStudyStats, updateStopwatchState, getWeeklyStudyTotal, supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Play, Pause, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, startOfWeek, endOfWeek } from "date-fns";

export default function Study() {
  const [lang] = useState<"ko" | "en">("ko");
  const [goal, setGoal] = useState("Not set");
  const [time, setTime] = useState("0:00");
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Stopwatch state
  const [stopwatchTime, setStopwatchTime] = useState(0);
  const [isStopwatchRunning, setIsStopwatchRunning] = useState(false);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [weeklyTotal, setWeeklyTotal] = useState(0);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDateStats, setSelectedDateStats] = useState<{count: number, duration: number, studyTime: number} | null>(null);
  const [historyData, setHistoryData] = useState<Record<string, {count: number}>>({});
  
  const drillCounterRef = useRef<DrillCounterHandle>(null);
  const sessionStartMsRef = useRef(0);
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      const data = await getStudyStats();
      setGoal(data.goal);
      setTime(data.time);
      
      let currentAccumulated = data.stopwatch_accumulated_ms || 0;
      if (data.stopwatch_running && data.stopwatch_start_time) {
        const start = new Date(data.stopwatch_start_time).getTime();
        const now = new Date().getTime();
        const diff = now - start;
        currentAccumulated += diff;
        setAccumulatedMs(currentAccumulated);
        setIsStopwatchRunning(true);
        sessionStartMsRef.current = currentAccumulated;
      } else {
        setAccumulatedMs(currentAccumulated);
        setIsStopwatchRunning(false);
        sessionStartMsRef.current = currentAccumulated;
      }

      const total = await getWeeklyStudyTotal();
      setWeeklyTotal(total);
    };

    fetchData();

    // Refresh weekly total every 30 seconds to keep it updated with current session
    const interval = setInterval(async () => {
      const total = await getWeeklyStudyTotal();
      setWeeklyTotal(total);
    }, 30000);

    // Fetch history for calendar dots
    supabase.from('drill_counts')
      .select('date, count')
      .eq('drill_id', 'study-main')
      .then(({ data }) => {
        if (data) {
          const map: Record<string, {count: number}> = {};
          data.forEach(item => {
            map[item.date] = { count: item.count };
          });
          setHistoryData(map);
        }
      });
  }, []);

  const handleDateClick = async (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    
    // Fetch both drill count and study stats for that date
    const [drillRes, studyRes] = await Promise.all([
      supabase
        .from('drill_counts')
        .select('count, best_duration')
        .eq('drill_id', 'study-main')
        .eq('date', dateStr)
        .single(),
      supabase
        .from('study_stats')
        .select('stopwatch_accumulated_ms')
        .eq('date', dateStr)
        .single()
    ]);
    
    setSelectedDateStats({ 
      count: drillRes.data?.count || 0, 
      duration: drillRes.data?.best_duration || 0,
      studyTime: studyRes.data?.stopwatch_accumulated_ms || 0
    });
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isStopwatchRunning) {
      const startTime = Date.now();
      const initialAccumulated = accumulatedMs;
      interval = setInterval(() => {
        const now = Date.now();
        setStopwatchTime(initialAccumulated + (now - startTime));
      }, 10);
    } else {
      setStopwatchTime(accumulatedMs);
    }
    return () => clearInterval(interval);
  }, [isStopwatchRunning, accumulatedMs]);

  const toggleStopwatch = async (forceState?: boolean, skipDrillSync?: boolean) => {
    const newRunning = typeof forceState === 'boolean' ? forceState : !isStopwatchRunning;
    if (newRunning === isStopwatchRunning) return;
    
    const now = new Date().toISOString();
    
    try {
      await updateStopwatchState(newRunning, newRunning ? now : null, stopwatchTime);
      
      if (newRunning) {
        sessionStartMsRef.current = stopwatchTime;
        console.log('[Study] Start session, sessionStartMs:', stopwatchTime);
        if (!skipDrillSync && drillCounterRef.current) {
          drillCounterRef.current.startTimer();
        }
      } else {
        const sessionDurationMs = stopwatchTime - sessionStartMsRef.current;
        console.log('[Study] Pause session, stopwatchTime:', stopwatchTime, 'sessionStartMs:', sessionStartMsRef.current, 'sessionDuration:', sessionDurationMs);
        setAccumulatedMs(stopwatchTime);
        if (!skipDrillSync && drillCounterRef.current) {
          drillCounterRef.current.pauseAndIncrement(sessionDurationMs);
        }
      }
      setIsStopwatchRunning(newRunning);
    } catch (err) {
      console.error("Stopwatch toggle error:", err);
      toast({ title: "상태 저장 실패", variant: "destructive" });
    }
  };

  const resetStopwatch = async () => {
    if (confirm("스탑워치를 초기화하시겠습니까?")) {
      try {
        await updateStopwatchState(false, null, 0);
        setAccumulatedMs(0);
        setStopwatchTime(0);
        setIsStopwatchRunning(false);
      } catch (err) {
        toast({ title: "초기화 실패", variant: "destructive" });
      }
    }
  };

  const formatStopwatch = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const milliseconds = Math.floor((ms % 1000) / 10);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(2, '0')}`;
  };

  const handleSaveStats = async () => {
    setIsSaving(true);
    try {
      await updateStudyStats(goal, time);
      setIsEditing(false);
      toast({ title: "저장 완료" });
    } catch (err) {
      toast({ title: "저장 실패", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col p-6 max-md:max-w-md mx-auto">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-500/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-500/5 blur-[120px] rounded-full" />
      </div>

      <header className="relative z-10 flex items-center justify-between mb-8">
        <Link href="/">
          <Button variant="ghost" size="icon" className="rounded-full">
            <ArrowLeft className="w-6 h-6" />
          </Button>
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">{lang === "ko" ? "학습 관리" : "Study"}</h1>
        <div className="w-10" />
      </header>

      <main className="relative z-10 flex flex-col gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl p-6 bg-accent/30 border border-border/50"
        >
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-semibold">
              {lang === "ko" ? "오늘의 목표" : "Today's Goal"}
            </h2>
            <Button 
              variant="outline" 
              size="sm" 
              className="text-xs h-7 rounded-lg bg-white/50 dark:bg-black/20 border-border/50 hover:bg-accent"
              onClick={() => isEditing ? handleSaveStats() : setIsEditing(true)}
              disabled={isSaving}
            >
              {isSaving ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
              {isEditing ? "저장" : "수정"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {lang === "ko" 
              ? "학습 목표를 설정하고 진행 상황을 추적하세요." 
              : "Track your study goals and progress."}
          </p>
          
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white/50 dark:bg-black/20 border border-border/50">
              <h3 className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Goal</h3>
              {isEditing ? (
                <textarea 
                  className="bg-transparent border-none p-0 text-sm font-medium w-full focus:ring-0 outline-none resize-none min-h-[40px]"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  autoFocus
                  rows={2}
                />
              ) : (
                <p className="text-sm font-medium whitespace-pre-wrap">{goal}</p>
              )}
            </div>
            <div className="p-4 rounded-2xl bg-white/50 dark:bg-black/20 border border-border/50">
              <h3 className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Time</h3>
              {isEditing ? (
                <input 
                  className="bg-transparent border-none p-0 text-sm font-medium w-full focus:ring-0 outline-none"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              ) : (
                <p className="text-sm font-medium">{time}</p>
              )}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-border/50">
            <h3 className="text-xs font-medium text-muted-foreground mb-4">Stopwatch</h3>
            <div className="flex flex-col items-center gap-4">
              <div className="text-3xl font-mono tracking-wider tabular-nums">
                {formatStopwatch(stopwatchTime)}
              </div>
              <div className="flex gap-2 w-full">
                <Button 
                  variant="outline" 
                  className="flex-1 rounded-xl h-10" 
                  onClick={resetStopwatch}
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reset
                </Button>
                <Button 
                  variant={isStopwatchRunning ? "secondary" : "default"} 
                  className="flex-1 rounded-xl h-10" 
                  onClick={toggleStopwatch}
                >
                  {isStopwatchRunning ? <Pause className="w-4 h-4 mr-2" /> : <Play className="w-4 h-4 mr-2" />}
                  {isStopwatchRunning ? "Pause" : "Start"}
                </Button>
              </div>
            </div>
            
            <div 
              className="mt-8 p-4 rounded-2xl bg-blue-500/5 border border-blue-500/10 flex items-center justify-between cursor-pointer hover:bg-blue-500/10 transition-colors"
              onClick={() => setIsCalendarOpen(true)}
            >
              <div>
                <p className="text-[10px] text-blue-500 font-bold uppercase tracking-widest mb-1">Weekly Cumulative</p>
                <p className="text-xl font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {formatStopwatch(weeklyTotal + (isStopwatchRunning ? (stopwatchTime - accumulatedMs) : 0)).split('.')[0]}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-blue-500/10">
                <CalendarIcon className="w-4 h-4 text-blue-500" />
              </div>
            </div>
          </div>
        </motion.div>

        <Dialog open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
          <DialogContent className="sm:max-w-md rounded-3xl p-0 overflow-hidden border-none bg-background/80 backdrop-blur-2xl">
            <div className="p-6">
              <DialogHeader className="flex flex-row items-center justify-between space-y-0 mb-6">
                <DialogTitle className="text-lg font-semibold">
                  {format(currentMonth, "MMMM yyyy")}
                </DialogTitle>
                <div className="flex gap-1">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 rounded-full"
                    onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 rounded-full"
                    onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </DialogHeader>

              <div className="grid grid-cols-7 mb-2">
                {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
                  <div key={i} className="text-center text-[10px] font-bold text-muted-foreground uppercase">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {(() => {
                  const monthStart = startOfMonth(currentMonth);
                  const monthEnd = endOfMonth(monthStart);
                  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
                  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
                  
                  return eachDayOfInterval({ start: startDate, end: endDate }).map((day, i) => {
                    const isSelected = isSameDay(day, new Date());
                    const isCurrentMonth = isSameMonth(day, monthStart);
                    const dateStr = format(day, 'yyyy-MM-dd');
                    const hasData = historyData[dateStr];

                    return (
                      <button
                        key={i}
                        onClick={() => handleDateClick(day)}
                        className={`
                          relative h-10 w-10 rounded-xl flex flex-col items-center justify-center text-sm transition-all
                          ${!isCurrentMonth ? "opacity-20" : "opacity-100"}
                          ${isSelected ? "bg-primary text-primary-foreground font-semibold" : "hover:bg-accent"}
                        `}
                      >
                        {format(day, "d")}
                        {hasData && (
                          <div className={`absolute bottom-1.5 w-1 h-1 rounded-full ${isSelected ? "bg-primary-foreground" : "bg-blue-500"}`} />
                        )}
                      </button>
                    );
                  });
                })()}
              </div>

              {selectedDateStats && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 p-4 rounded-2xl bg-accent/50 border border-border/50 space-y-4"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">Study Time</p>
                      <p className="text-xl font-semibold font-mono">{formatStopwatch(selectedDateStats.studyTime).split('.')[0]}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">Drill Count</p>
                      <p className="text-sm font-medium">{selectedDateStats.count} sets</p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-border/50 flex justify-between items-center">
                    <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Best Duration</p>
                    <p className="text-xs font-medium">
                      {selectedDateStats.duration > 0 ? `${(selectedDateStats.duration / 1000).toFixed(2)}s` : "-"}
                    </p>
                  </div>
                </motion.div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-3xl p-6 bg-accent/30 border border-border/50"
        >
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-lg font-semibold">
              {lang === "ko" ? "훈련 카운터" : "Drill Counter"}
            </h2>
            <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20">
              <Target className="w-4 h-4 text-blue-500" />
            </div>
          </div>

          <DrillCounter 
            ref={drillCounterRef}
            drillId="study-main" 
            drillName="Study Drill" 
            onToggle={(isRunning) => {
              toggleStopwatch(isRunning, true);
            }}
          />
        </motion.div>
      </main>
    </div>
  );
}
