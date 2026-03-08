import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Mic, Send, Loader2, Target, Hand, Footprints, Users, Shield, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { BasketballSession, BasketballStat } from "@shared/schema";

const SECTIONS = [
  { id: "ballhandling", name: "볼 핸들링", nameEn: "Ball Handling", icon: Hand, color: "from-orange-500 to-orange-600", description: "파워 드리블, 한 손" },
  { id: "shooting", name: "슈팅", nameEn: "Shooting", icon: Target, color: "from-rose-500 to-rose-600", description: "자유투" },
  { id: "dribble", name: "드리블", nameEn: "Dribble", icon: Footprints, color: "from-blue-500 to-blue-600", description: "파워 드리블, 크로스오버" },
  { id: "passing", name: "패스", nameEn: "Passing", icon: Users, color: "from-emerald-500 to-emerald-600", description: "체스트 패스" },
  { id: "defense", name: "수비", nameEn: "Defense", icon: Shield, color: "from-violet-500 to-violet-600", description: "맨투맨 수비" },
  { id: "tips", name: "팁 & 노하우", nameEn: "Tips", icon: Lightbulb, color: "from-amber-500 to-amber-600", description: "경기 운영 및 전술 팁" },
];

function ProgressRing({ percentage, size = 200, strokeWidth = 12, color = "url(#gradient)" }: { percentage: number; size?: number; strokeWidth?: number; color?: string }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percentage / 100) * circumference;
  
  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <defs>
        <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="33%" stopColor="#a78bfa" />
          <stop offset="66%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#fb923c" />
        </linearGradient>
      </defs>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth={strokeWidth}
      />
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
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
    </svg>
  );
}

export default function Basketball() {
  const [, navigate] = useLocation();
  const [input, setInput] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const { data: rawData = [], isLoading } = useQuery<BasketballSession[]>({
    queryKey: ["/api/basketball"],
  });

  const sessions = Array.isArray(rawData) ? rawData : [];

  const parseMutation = useMutation({
    mutationFn: async (inputText: string) => {
      const parseRes = await apiRequest("POST", "/api/basketball/parse", { input: inputText });
      const parseData = await parseRes.json();
      
      if (!parseData.success) throw new Error("Parse failed");
      
      const result = parseData.result;
      const totalMade = result.stats?.reduce((acc: number, s: BasketballStat) => acc + s.made, 0) || 0;
      const totalAttempts = result.stats?.reduce((acc: number, s: BasketballStat) => acc + s.attempts, 0) || 0;
      const accuracy = totalAttempts > 0 ? Math.round((totalMade / totalAttempts) * 100) : 0;
      
      const createRes = await apiRequest("POST", "/api/basketball", {
        category: result.category,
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      parseMutation.mutate(input.trim());
    }
  };

  // Helper function to safely parse stats
  const safeParseStats = (rawStats: unknown): BasketballStat[] => {
    if (!Array.isArray(rawStats)) return [];
    return rawStats.map(s => ({
      type: (s as any)?.type || "3PT",
      made: Number((s as any)?.made) || 0,
      attempts: Number((s as any)?.attempts) || 0,
    })).filter(s => s.attempts > 0);
  };

  // Calculate today's overall stats
  const today = new Date().toDateString();
  const todaySessions = sessions.filter(s => new Date(s.createdAt).toDateString() === today);
  
  const shootingSessions = todaySessions.filter(s => s.category === "shooting");
  const totalStats = shootingSessions.reduce((acc, s) => {
    const stats = safeParseStats(s.stats);
    stats.forEach(stat => {
      if (!acc[stat.type]) acc[stat.type] = { made: 0, attempts: 0 };
      acc[stat.type].made += stat.made;
      acc[stat.type].attempts += stat.attempts;
    });
    return acc;
  }, {} as Record<string, { made: number; attempts: number }>);

  const overallMade = Object.values(totalStats).reduce((a, b) => a + b.made, 0);
  const overallAttempts = Object.values(totalStats).reduce((a, b) => a + b.attempts, 0);
  const overallAccuracy = overallAttempts > 0 ? Math.round((overallMade / overallAttempts) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-white/5">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Button variant="ghost" size="icon" className="rounded-full text-white/70 hover:text-white hover:bg-white/10">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <h1 className="text-lg font-semibold">BT AI C - Basketball Training AI Coach</h1>
        </div>
      </header>

      {/* Omni Input */}
      <div className="px-6 py-6">
        <form onSubmit={handleSubmit}>
          <div className={`siri-glow-container ${isFocused ? 'focused' : ''}`}>
            <div className={`siri-glow-border ${isFocused ? 'focused' : ''} ${parseMutation.isPending ? 'processing' : ''}`} />
            <div className="relative flex items-center gap-3 px-5 py-4 rounded-full bg-gray-900/80 backdrop-blur-xl border border-white/10">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 text-white h-10 w-10"
              >
                <Mic className="w-5 h-5" />
              </Button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="Record your session... (e.g., 3pt 3/30, Layups 10/10)"
                className="flex-1 bg-transparent text-white placeholder:text-gray-500 focus:outline-none font-mono text-sm"
                data-testid="input-basketball"
              />
              <Button
                type="submit"
                disabled={!input.trim() || parseMutation.isPending}
                className="shrink-0 rounded-full rainbow-gradient-bg text-white px-6 h-10 font-semibold"
                data-testid="button-submit-basketball"
              >
                {parseMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit"}
              </Button>
            </div>
          </div>
        </form>

        {/* AI Feedback Toast */}
        <AnimatePresence>
          {parseMutation.isSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 backdrop-blur-xl"
            >
              <p className="text-emerald-400 text-sm font-medium">Session recorded successfully!</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Training Sections */}
      <main className="px-6 pb-24">
        <p className="text-sm text-gray-500 mb-4">모든 루키 변들</p>
        
        <div className="space-y-2">
          {SECTIONS.map((section, index) => (
            <motion.div
              key={section.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              onClick={() => navigate(`/basketball/${section.id}`)}
              className={`cursor-pointer relative overflow-hidden rounded-lg bg-gradient-to-r ${section.color} p-4`}
              data-testid={`card-section-${section.id}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white">{section.name}</h3>
                  <p className="text-white/70 text-sm">{section.description}</p>
                </div>
                <section.icon className="w-8 h-8 text-white/50" />
              </div>
              <div className="mt-2 flex items-center gap-2 text-white/60 text-xs">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                  모든 루키 변들
                </span>
                <span>&gt;</span>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Today's Performance Summary (if shooting data exists) */}
        {overallAttempts > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10"
          >
            <h2 className="text-lg font-semibold mb-6">Today's Performance</h2>
            <div className="flex justify-center">
              <div className="relative">
                <ProgressRing percentage={overallAccuracy} size={180} strokeWidth={14} />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold rainbow-gradient-text font-mono">{overallAccuracy}%</span>
                  <span className="text-sm text-gray-400">Overall</span>
                </div>
              </div>
            </div>
            <div className="flex justify-center gap-8 mt-6">
              {Object.entries(totalStats).map(([type, stats]) => {
                const pct = stats.attempts > 0 ? Math.round((stats.made / stats.attempts) * 100) : 0;
                return (
                  <div key={type} className="text-center">
                    <p className="text-sm rainbow-gradient-text font-semibold">{type}</p>
                    <p className="text-lg font-mono text-white">{pct}%</p>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Recent Sessions */}
        {todaySessions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-6 p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Session Log</h2>
              <span className="text-emerald-400">+</span>
            </div>
            <div className="space-y-3">
              {todaySessions.slice(0, 5).map((session) => {
                const stats = safeParseStats(session.stats);
                const mainStat = stats[0];
                const pct = mainStat && mainStat.attempts > 0 
                  ? Math.round((mainStat.made / mainStat.attempts) * 100) 
                  : 0;
                
                const conditionBadge = session.condition === "Good" 
                  ? { bg: "bg-emerald-500/20", text: "text-emerald-400", label: "Perfect" }
                  : session.condition === "Bad"
                  ? { bg: "bg-red-500/20", text: "text-red-400", label: "Cold" }
                  : { bg: "bg-blue-500/20", text: "text-blue-400", label: "Solid" };

                return (
                  <div
                    key={session.id}
                    className="p-4 rounded-xl bg-gray-800/50 border border-white/5"
                    data-testid={`card-session-${session.id}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold">{session.sessionName}</h3>
                      <span className="text-xs text-gray-500">
                        {new Date(session.createdAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${conditionBadge.bg} ${conditionBadge.text}`}>
                        {conditionBadge.label}
                      </span>
                      {mainStat && (
                        <span className="text-sm font-mono text-gray-300">
                          {mainStat.type}: {mainStat.made}/{mainStat.attempts} ({pct}%)
                        </span>
                      )}
                    </div>
                    {session.feedback && (
                      <p className="mt-2 text-xs text-gray-500">{session.feedback}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
