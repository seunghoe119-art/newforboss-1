import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Mic, Loader2, Trash2, TrendingUp, Calendar as CalendarIcon, List, Target, Hand, Footprints, Users, Shield } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Link, useParams } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { BasketballSession, BasketballStat } from "@shared/schema";

const CATEGORY_CONFIG: Record<string, {
  name: string;
  nameEn: string;
  icon: any;
  color: string;
  gradient: string;
  placeholder: string;
  statTypes: string[];
}> = {
  ballhandling: {
    name: "볼 핸들링",
    nameEn: "Ball Handling",
    icon: Hand,
    color: "text-orange-400",
    gradient: "from-orange-500 to-orange-600",
    placeholder: "예: 파워 드리블 5분, 한 손 드리블 100회",
    statTypes: ["파워 드리블", "한 손 드리블", "피겨8", "스피드 드리블"],
  },
  shooting: {
    name: "슈팅",
    nameEn: "Shooting",
    icon: Target,
    color: "text-rose-400",
    gradient: "from-rose-500 to-rose-600",
    placeholder: "예: 3점 30개 중 10개 성공",
    statTypes: ["3PT", "2PT", "FT", "LAYUP", "MIDRANGE"],
  },
  dribble: {
    name: "드리블",
    nameEn: "Dribble",
    icon: Footprints,
    color: "text-blue-400",
    gradient: "from-blue-500 to-blue-600",
    placeholder: "예: 크로스오버 50회, 비하인드 백 30회",
    statTypes: ["크로스오버", "비하인드 백", "스핀 무브", "헤지테이션"],
  },
  passing: {
    name: "패스",
    nameEn: "Passing",
    icon: Users,
    color: "text-emerald-400",
    gradient: "from-emerald-500 to-emerald-600",
    placeholder: "예: 체스트 패스 50회, 바운스 패스 30회",
    statTypes: ["체스트 패스", "바운스 패스", "오버헤드 패스", "노룩 패스"],
  },
  defense: {
    name: "수비",
    nameEn: "Defense",
    icon: Shield,
    color: "text-violet-400",
    gradient: "from-violet-500 to-violet-600",
    placeholder: "예: 슬라이드 스텝 5분, 클로즈아웃 30회",
    statTypes: ["슬라이드 스텝", "클로즈아웃", "박싱아웃", "헬프 디펜스"],
  },
};

function ProgressRing({ percentage, size = 200, strokeWidth = 12, color = "url(#gradient)", offset = 0 }: { percentage: number; size?: number; strokeWidth?: number; color?: string; offset?: number }) {
  const radius = (size - strokeWidth) / 2 - offset;
  const circumference = radius * 2 * Math.PI;
  const strokeOffset = circumference - (percentage / 100) * circumference;
  
  return (
    <motion.circle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeDasharray={circumference}
      initial={{ strokeDashoffset: circumference }}
      animate={{ strokeDashoffset: strokeOffset }}
      transition={{ duration: 1.2, ease: "easeOut" }}
    />
  );
}

export default function BasketballTraining() {
  const params = useParams<{ category: string }>();
  const category = params.category || "shooting";
  const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.shooting;
  const IconComponent = config.icon;

  const [input, setInput] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  const { data: rawData = [], isLoading } = useQuery<BasketballSession[]>({
    queryKey: ["/api/basketball", category],
    queryFn: async () => {
      const res = await fetch(`/api/basketball/${category}`);
      return res.json();
    },
  });

  const sessions = Array.isArray(rawData) ? rawData : [];

  const parseMutation = useMutation({
    mutationFn: async (inputText: string) => {
      const parseRes = await apiRequest("POST", "/api/basketball/parse", { input: inputText });
      const parseData = await parseRes.json();
      
      if (!parseData.success) throw new Error("Parse failed");
      
      const result = parseData.result;
      const totalMade = result.stats?.reduce((acc: number, s: BasketballStat) => acc + (s.made || 0), 0) || 0;
      const totalAttempts = result.stats?.reduce((acc: number, s: BasketballStat) => acc + (s.attempts || 0), 0) || 0;
      const accuracy = totalAttempts > 0 ? Math.round((totalMade / totalAttempts) * 100) : null;
      
      const createRes = await apiRequest("POST", "/api/basketball", {
        category: category,
        sessionName: result.sessionName,
        stats: result.stats,
        accuracy,
        condition: result.condition,
        tags: result.tags,
        feedback: result.feedback,
        rawInput: inputText,
      });
      
      return createRes.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/basketball"] });
      setInput("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/basketball/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/basketball"] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      parseMutation.mutate(input.trim());
    }
  };

  const safeParseStats = (rawStats: unknown): BasketballStat[] => {
    if (!Array.isArray(rawStats)) return [];
    return rawStats.map(s => ({
      type: (s as any)?.type || "",
      made: Number((s as any)?.made) || 0,
      attempts: Number((s as any)?.attempts) || 0,
    })).filter(s => s.type);
  };

  const filteredSessions = sessions.filter(s => {
    const sessionDate = new Date(s.createdAt).toDateString();
    if (viewMode === "calendar") {
      return sessionDate === selectedDate.toDateString();
    }
    return true;
  });

  const today = new Date().toDateString();
  const todaySessions = sessions.filter(s => new Date(s.createdAt).toDateString() === today);

  const totalStats = todaySessions.reduce((acc, s) => {
    const stats = safeParseStats(s.stats);
    stats.forEach(stat => {
      if (!acc[stat.type]) acc[stat.type] = { made: 0, attempts: 0, count: 0 };
      acc[stat.type].made += stat.made;
      acc[stat.type].attempts += stat.attempts;
      acc[stat.type].count += 1;
    });
    return acc;
  }, {} as Record<string, { made: number; attempts: number; count: number }>);

  const getConditionBadge = (condition: string | null) => {
    switch (condition) {
      case "Good":
        return { bg: "bg-emerald-500", text: "text-white", label: "Perfect" };
      case "Bad":
        return { bg: "bg-blue-900/50", text: "text-blue-300", label: "Cold" };
      default:
        return { bg: "bg-yellow-500/20", text: "text-yellow-400", label: "Solid" };
    }
  };

  const overallMade = Object.values(totalStats).reduce((a, b) => a + b.made, 0);
  const overallAttempts = Object.values(totalStats).reduce((a, b) => a + b.attempts, 0);
  const overallAccuracy = overallAttempts > 0 ? Math.round((overallMade / overallAttempts) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <header className={`px-6 py-4 flex items-center gap-3 border-b border-white/5 bg-gradient-to-r ${config.gradient}`}>
        <Link href="/basketball">
          <Button variant="ghost" size="icon" className="rounded-full text-white/70 hover:text-white hover:bg-white/10">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <IconComponent className="w-6 h-6 text-white" />
        <h1 className="text-lg font-semibold">{config.name}</h1>
      </header>

      <div className="px-6 py-6">
        <form onSubmit={handleSubmit}>
          <div className={`siri-glow-container ${isFocused ? 'focused' : ''}`}>
            <div className={`siri-glow-border ${isFocused ? 'focused' : ''} ${parseMutation.isPending ? 'processing' : ''}`} />
            <div className="relative flex items-center gap-3 px-5 py-4 rounded-full bg-gray-900/80 backdrop-blur-xl border border-white/10">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={`shrink-0 rounded-full bg-gradient-to-r ${config.gradient} text-white h-10 w-10`}
              >
                <Mic className="w-5 h-5" />
              </Button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder={config.placeholder}
                className="flex-1 bg-transparent text-white placeholder:text-gray-500 focus:outline-none font-mono text-sm"
                data-testid={`input-${category}`}
              />
              <Button
                type="submit"
                disabled={!input.trim() || parseMutation.isPending}
                className="shrink-0 rounded-full rainbow-gradient-bg text-white px-6 h-10 font-semibold"
                data-testid={`button-submit-${category}`}
              >
                {parseMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit"}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <main className="px-6 pb-24">
        <div className="grid md:grid-cols-2 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10"
          >
            <div className="flex items-center gap-2 mb-6">
              <TrendingUp className={`w-5 h-5 ${config.color}`} />
              <h2 className="text-lg font-semibold">Today's {config.nameEn}</h2>
            </div>
            
            <div className="flex justify-center">
              {Object.keys(totalStats).length > 0 ? (
                <div className="relative">
                  <svg width={200} height={200} className="transform -rotate-90">
                    <defs>
                      <linearGradient id={`gradient-${category}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#60a5fa" />
                        <stop offset="50%" stopColor="#a78bfa" />
                        <stop offset="100%" stopColor="#f472b6" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx={100}
                      cy={100}
                      r={88}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth={14}
                    />
                    <ProgressRing
                      percentage={overallAccuracy}
                      size={200}
                      strokeWidth={14}
                      color={`url(#gradient-${category})`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-bold rainbow-gradient-text font-mono">{overallAccuracy}%</span>
                    <span className="text-sm text-gray-400">Overall</span>
                  </div>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center text-gray-500">
                  <p>No {config.nameEn.toLowerCase()} data for today</p>
                </div>
              )}
            </div>

            {Object.keys(totalStats).length > 0 && (
              <div className="flex flex-wrap justify-center gap-4 mt-6">
                {Object.entries(totalStats).map(([type, stats]) => {
                  const pct = stats.attempts > 0 ? Math.round((stats.made / stats.attempts) * 100) : 0;
                  return (
                    <div key={type} className="text-center px-3">
                      <p className="text-xs text-gray-500">{type}</p>
                      <p className={`text-sm font-mono ${config.color}`}>{stats.attempts > 0 ? `${pct}%` : `${stats.count}회`}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10"
          >
            <h2 className="text-lg font-semibold mb-4">Today's Sessions</h2>
            
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
              </div>
            ) : todaySessions.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p>No sessions recorded today</p>
                <p className="text-sm mt-1">Start by entering your stats above</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {todaySessions.map((session) => {
                  const stats = safeParseStats(session.stats);
                  const mainStat = stats[0];
                  const pct = mainStat && mainStat.attempts > 0 
                    ? Math.round((mainStat.made / mainStat.attempts) * 100) 
                    : 0;
                  const badge = getConditionBadge(session.condition);

                  return (
                    <motion.div
                      key={session.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="p-4 rounded-xl bg-gradient-to-r from-gray-800/50 to-gray-800/30 border border-white/5 group"
                      data-testid={`card-session-${session.id}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <h3 className="font-medium text-gray-200">{session.sessionName}</h3>
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${badge.bg} ${badge.text}`}>
                              {badge.label}
                            </span>
                          </div>
                          {mainStat && mainStat.attempts > 0 && (
                            <p className="text-lg font-mono text-white">
                              {mainStat.type}: {mainStat.made}/{mainStat.attempts} ({pct}%)
                            </p>
                          )}
                          {mainStat && !mainStat.attempts && (
                            <p className="text-lg font-mono text-white">
                              {mainStat.type}
                            </p>
                          )}
                          {session.feedback && (
                            <p className="mt-2 text-xs text-gray-500">{session.feedback}</p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="opacity-0 group-hover:opacity-100 transition-opacity rounded-full text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                          onClick={() => deleteMutation.mutate(session.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-6 p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10"
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold">Training History</h2>
            <div className="flex items-center gap-2 bg-gray-900/50 p-1 rounded-lg border border-white/5">
              <Button
                variant={viewMode === "list" ? "secondary" : "ghost"}
                size="sm"
                className="h-8 gap-2"
                onClick={() => setViewMode("list")}
              >
                <List className="w-4 h-4" />
                List
              </Button>
              <Button
                variant={viewMode === "calendar" ? "secondary" : "ghost"}
                size="sm"
                className="h-8 gap-2"
                onClick={() => setViewMode("calendar")}
              >
                <CalendarIcon className="w-4 h-4" />
                Calendar
              </Button>
            </div>
          </div>

          {viewMode === "calendar" && (
            <div className="flex flex-col md:flex-row gap-6 mb-6">
              <div className="p-4 bg-gray-900/50 rounded-xl border border-white/5 inline-block mx-auto md:mx-0">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(date) => date && setSelectedDate(date)}
                  className="bg-transparent text-white"
                />
              </div>
              <div className="flex-1 space-y-3">
                <h3 className="text-sm font-medium text-gray-400 mb-2">
                  {format(selectedDate, "PPP")} Sessions
                </h3>
                {filteredSessions.length === 0 ? (
                  <p className="text-sm text-gray-500 py-4">No sessions on this date</p>
                ) : (
                  filteredSessions.map((session) => {
                    const stats = safeParseStats(session.stats);
                    const mainStat = stats[0];
                    const pct = mainStat && mainStat.attempts > 0 
                      ? Math.round((mainStat.made / mainStat.attempts) * 100) 
                      : 0;
                    return (
                      <div key={session.id} className="p-4 rounded-xl bg-gray-800/30 border border-white/5 flex items-center justify-between">
                        <div>
                          <p className="font-medium">{session.sessionName}</p>
                          {mainStat && mainStat.attempts > 0 && (
                            <p className="text-xs text-gray-400 font-mono">{mainStat.type}: {mainStat.made}/{mainStat.attempts} ({pct}%)</p>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-500">
                          {format(new Date(session.createdAt), "HH:mm")}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {viewMode === "list" && (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-2">
              {sessions.length === 0 ? (
                <p className="text-sm text-gray-500 py-4 text-center">No training history yet</p>
              ) : (
                sessions.map((session) => {
                  const stats = safeParseStats(session.stats);
                  const mainStat = stats[0];
                  const pct = mainStat && mainStat.attempts > 0 
                    ? Math.round((mainStat.made / mainStat.attempts) * 100) 
                    : 0;

                  return (
                    <div
                      key={session.id}
                      className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-white/5 hover:bg-gray-800/50 transition-colors"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-3">
                          <span className={`${config.color} font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/5`}>
                            {format(new Date(session.createdAt), "MM.dd")}
                          </span>
                          <span className="text-gray-200 font-medium">{session.sessionName}</span>
                        </div>
                        {mainStat && mainStat.attempts > 0 && (
                          <span className="font-mono text-gray-500 text-xs pl-12">
                            {mainStat.type} Accuracy: <span className="text-white">{pct}%</span> ({mainStat.made}/{mainStat.attempts})
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <div className={`px-2 py-0.5 rounded text-[10px] font-medium inline-block ${getConditionBadge(session.condition).bg} ${getConditionBadge(session.condition).text}`}>
                          {getConditionBadge(session.condition).label}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
