import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Search, 
  Menu, 
  X, 
  Calendar, 
  ShoppingBag, 
  Target, 
  FileText, 
  Globe, 
  Newspaper,
  BookOpen,
  Loader2,
  Play,
  Check,
  Image as ImageIcon,
  Clock,
  Camera,
  Mic,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Timer
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link, useLocation } from "wouter";
import type { ClassificationResult, BasketballStat } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useUpload } from "@/hooks/use-upload";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

const categoryIcons: Record<string, typeof Calendar> = {
  schedule: Calendar,
  news: Newspaper,
  resell: ShoppingBag,
  memo: FileText,
  basketball: Target,
};

const categoryLabels: Record<string, string> = {
  schedule: "Schedule",
  news: "News",
  resell: "Resell",
  memo: "Memo",
  basketball: "Basketball",
};

const categoryColors: Record<string, string> = {
  schedule: "from-blue-500 to-blue-600",
  news: "from-purple-500 to-purple-600",
  resell: "from-pink-500 to-pink-600",
  memo: "from-orange-500 to-orange-600",
  basketball: "from-rose-500 to-rose-600",
};

interface AgentResponse {
  success: boolean;
  result: ClassificationResult;
}

const USD_TO_KRW = 1350;

export default function Home() {
  const [input, setInput] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [lang, setLang] = useState<"ko" | "en">("ko");
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { uploadFile, isUploading: isImageUploading } = useUpload();
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ClassificationResult | null>(null);
  const [stayOnLanding, setStayOnLanding] = useState(false);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);

  const { data: categories = [] } = useQuery<any[]>({
    queryKey: ["/api/schedule-categories"],
  });

  const agentMutation = useMutation({
    mutationFn: async ({ userInput, imageUrl }: { userInput: string; imageUrl?: string }) => {
      const response = await apiRequest("POST", "/api/agent", { input: userInput, imageUrl, lang });
      const data = await response.json() as AgentResponse;
      
      // If AI identified it's a resell item and we have an image, 
      // make sure the image URL is passed to the final resell creation
      if (data.result.category === "resell" && imageUrl) {
        data.result.details = { ...data.result.details, imageUrl };
      }
      
      return data;
    },
    onSuccess: (data) => {
      setActiveResult(data.result);
      setActiveCategoryIndex(0);
    }
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const response = await uploadFile(file);
      if (response?.uploadURL) {
        const imageUrl = response.uploadURL.split('?')[0];
        setUploadedImageUrl(imageUrl);
        toast({
          title: lang === "ko" ? "이미지 업로드 완료" : "Image uploaded",
          description: lang === "ko" ? "AI가 이미지를 분석할 준비가 되었습니다." : "AI is ready to analyze the image.",
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to upload image",
      });
    }
  };

  const [isActionPending, setIsActionPending] = useState(false);

  const resellMutation = useMutation({
    mutationFn: async (details: any) => {
      setIsActionPending(true);
      try {
        const priceKrwRaw = typeof details.priceKrw === 'number' ? details.priceKrw : 
                           (typeof details.priceUsd === 'number' ? details.priceUsd * USD_TO_KRW : 0);
        const priceKrw = Math.round(priceKrwRaw / 100) * 100;
        
        const priceUsd = typeof details.priceUsd === 'number' ? details.priceUsd : 
                        (priceKrw / USD_TO_KRW);
        
        const quantity = typeof details.quantity === 'number' ? details.quantity :
                        typeof details.quantity === 'string' ? parseInt(details.quantity) : 1;
        
        const profit = details.intent === "sale" ? 0 : 40000;
        const targetPriceKrw = priceKrw + profit;

        const response = await apiRequest("POST", "/api/resell", {
          itemName: String(details.itemName || "Unnamed Item"),
          quantity: quantity || 1,
          purchasePriceUsd: priceUsd.toFixed(2),
          purchasePriceKrw: priceKrw,
          targetSellPriceKrw: targetPriceKrw,
          status: "hold",
          purchaseDate: new Date().toISOString(),
          isSold: false,
          notes: "",
          imageUrl: details.imageUrl || null,
        });
        return await response.json();
      } finally {
        setIsActionPending(false);
      }
    },
    onSuccess: () => {
      toast({
        title: lang === "ko" ? "성공" : "Success",
        description: lang === "ko" ? "리셀 항목이 추가되었습니다." : "Resell item has been added.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      agentMutation.reset();
      setInput("");
      if (!stayOnLanding) {
        setLocation("/resell");
      }
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: lang === "ko" ? "오류" : "Error",
        description: lang === "ko" ? "저장에 실패했습니다." : "Failed to save item.",
      });
    }
  });

  const basketballMutation = useMutation({
    mutationFn: async (inputText: string) => {
      // First parse the input
      const parseRes = await apiRequest("POST", "/api/basketball/parse", { input: inputText });
      const parseData = await parseRes.json();
      
      if (!parseData.success) throw new Error("Parse failed");
      
      const result = parseData.result;
      const stats = result.stats as BasketballStat[] || [];
      const totalMade = stats.reduce((acc: number, s: BasketballStat) => acc + s.made, 0);
      const totalAttempts = stats.reduce((acc: number, s: BasketballStat) => acc + s.attempts, 0);
      const accuracy = totalAttempts > 0 ? Math.round((totalMade / totalAttempts) * 100) : 0;
      
      // Then create the session
      const createRes = await apiRequest("POST", "/api/basketball", {
        category: result.category || "shooting",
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
      toast({
        title: lang === "ko" ? "성공" : "Success",
        description: lang === "ko" ? "농구 세션이 기록되었습니다." : "Basketball session has been recorded.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/basketball"] });
      agentMutation.reset();
      setInput("");
      if (!stayOnLanding) {
        setLocation("/basketball");
      }
    },
  });

  const memoMutation = useMutation({
    mutationFn: async (details: any) => {
      setIsActionPending(true);
      try {
        const response = await apiRequest("POST", "/api/memos", {
          title: details.title || details.summary || input.substring(0, 50),
          content: details.content || input,
          imageUrl: details.imageUrl || null,
          status: "pending",
        });
        return await response.json();
      } finally {
        setIsActionPending(false);
      }
    },
    onSuccess: () => {
      toast({
        title: lang === "ko" ? "성공" : "Success",
        description: lang === "ko" ? "메모가 저장되었습니다." : "Memo has been saved.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/memos"] });
      agentMutation.reset();
      setInput("");
      if (!stayOnLanding) {
        setLocation("/memo");
      }
    },
    onError: () => {
      toast({
        variant: "destructive",
        title: lang === "ko" ? "오류" : "Error",
        description: lang === "ko" ? "메모 저장에 실패했습니다." : "Failed to save memo.",
      });
    }
  });

  const scheduleMutation = useMutation({
    mutationFn: async (details: any) => {
      setIsActionPending(true);
      try {
        const selectedCatId = categories[activeCategoryIndex]?.id || null;
        const response = await apiRequest("POST", "/api/schedules", {
          title: details.title || input.substring(0, 30),
          description: details.description || input,
          startTime: details.startTime || new Date().toISOString(),
          endTime: details.endTime || details.startTime || new Date().toISOString(),
          categoryId: selectedCatId
        });
        return await response.json();
      } finally {
        setIsActionPending(false);
      }
    },
    onSuccess: () => {
      toast({
        title: lang === "ko" ? "성공" : "Success",
        description: lang === "ko" ? "일정이 저장되었습니다." : "Schedule has been saved.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/schedules"] });
      agentMutation.reset();
      setInput("");
      if (!stayOnLanding) {
        setLocation("/calendar");
      }
    },
    onError: () => {
      toast({
        variant: "destructive",
        title: lang === "ko" ? "오류" : "Error",
        description: lang === "ko" ? "일정 저장에 실패했습니다." : "Failed to save schedule.",
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((input.trim() || uploadedImageUrl) && !agentMutation.isPending) {
      agentMutation.mutate({ 
        userInput: input.trim() || (lang === "ko" ? "이미지 분석해줘" : "Analyze this image"), 
        imageUrl: uploadedImageUrl || undefined 
        });
      setUploadedImageUrl(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, []);

  const CategoryIcon = activeResult?.category 
    ? categoryIcons[activeResult.category] 
    : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-gray-50/50 dark:from-gray-950 dark:to-gray-900 flex flex-col">

      <header className="fixed top-0 left-0 right-0 z-50 px-6 py-4 flex items-center justify-between">
        <motion.h1 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-sm font-light tracking-wide text-foreground/80"
          data-testid="text-logo"
        >
          Executive OS
        </motion.h1>
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2"
        >
          <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-full border border-gray-200 dark:border-gray-700">
            <button
              onClick={() => setLang("ko")}
              className={`px-3 py-1 text-xs font-medium rounded-full transition-all ${
                lang === "ko" 
                  ? "bg-white dark:bg-gray-700 text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid="button-lang-ko"
            >
              KO
            </button>
            <button
              onClick={() => setLang("en")}
              className={`px-3 py-1 text-xs font-medium rounded-full transition-all ${
                lang === "en" 
                  ? "bg-white dark:bg-gray-700 text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid="button-lang-en"
            >
              EN
            </button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowMenu(!showMenu)}
            className="text-foreground/60"
            data-testid="button-menu"
          >
            <Menu className="w-5 h-5" />
          </Button>
        </motion.div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-32 md:pb-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="w-full max-w-2xl"
        >
          <form onSubmit={handleSubmit} className="relative">
            <div className="siri-glow-container rounded-full">
              <div 
                className={`siri-glow-border rounded-full ${isFocused ? "focused" : ""} ${agentMutation.isPending ? "processing" : ""}`}
              />
              <div className="relative bg-white dark:bg-gray-900 rounded-full shadow-lg overflow-hidden">
                <div className="flex-1 flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onFocus={() => setIsFocused(true)}
                    onFocusCapture={() => agentMutation.reset()}
                    onBlur={() => setIsFocused(false)}
                    onKeyDown={handleKeyDown}
                    placeholder={lang === "ko" ? "Executive OS에게 물어보세요..." : "Ask Executive OS..."}
                    disabled={agentMutation.isPending || isImageUploading}
                    className="w-full px-6 py-4 md:py-5 pr-28 bg-transparent text-foreground placeholder:text-muted-foreground/50 text-base md:text-lg font-light focus:outline-none disabled:opacity-50"
                    data-testid="input-query"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <input
                      id="home-camera-upload"
                      type="file"
                      className="hidden"
                      accept="image/*"
                      onChange={handleImageUpload}
                    />
                    <label
                      htmlFor="home-camera-upload"
                      className={`inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 hover:bg-accent hover:text-accent-foreground h-9 w-9 text-muted-foreground/50 hover:text-muted-foreground cursor-pointer ${uploadedImageUrl ? "text-primary bg-primary/5" : ""} ${isImageUploading ? "opacity-50 cursor-wait" : ""}`}
                      data-testid="button-camera"
                    >
                      {isImageUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground/50 hover:text-muted-foreground"
                      data-testid="button-microphone"
                    >
                      <Mic className="w-5 h-5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            {uploadedImageUrl && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2 px-4 py-2 bg-primary/10 rounded-lg flex items-center justify-between"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <ImageIcon className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-xs text-primary truncate">Image ready for analysis</span>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-6 w-6 text-primary hover:bg-primary/20"
                  onClick={() => setUploadedImageUrl(null)}
                >
                  <X className="w-3 h-3" />
                </Button>
              </motion.div>
            )}
          </form>

          <AnimatePresence mode="wait">
            {agentMutation.isPending && (
              <motion.div
                key="loading"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-6"
              >
                <div className="glassmorphism rounded-2xl p-6" data-testid="card-loading">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span className="text-sm" data-testid="text-analyzing">{lang === "ko" ? "분석 중" : "Analyzing"}</span>
                      <ArrowRight className="w-4 h-4" />
                      <span className="text-sm font-medium text-foreground" data-testid="text-processing">{lang === "ko" ? "요청을 처리하고 있습니다..." : "Processing your request..."}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {agentMutation.isSuccess && activeResult && (
              <motion.div
                key="result"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-6"
              >
                <div className="glassmorphism rounded-3xl p-6 shadow-2xl border-white/20" data-testid="card-result">
                  <div className="flex items-start gap-4" data-testid="result-content">
                    <div className={`flex-shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br ${categoryColors[activeResult.category]} flex items-center justify-center shadow-lg`} data-testid={`icon-category-${activeResult.category}`}>
                      {CategoryIcon && <CategoryIcon className="w-6 h-6 text-white" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-blue-500/80" data-testid="text-category-label">
                          {categoryLabels[activeResult.category]}
                        </span>
                        <div className="flex items-center gap-2">
                          {activeResult.category === "schedule" && categories.length > 0 && (
                            <div className="flex items-center gap-2 bg-muted/50 rounded-full px-3 py-1 border border-border/50">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 rounded-full"
                                onClick={() => setActiveCategoryIndex(prev => (prev - 1 + categories.length) % categories.length)}
                              >
                                <ChevronLeft className="h-4 w-4" />
                              </Button>
                              <div className="flex items-center gap-2 min-w-[80px] justify-center">
                                <div 
                                  className="w-2.5 h-2.5 rounded-full shadow-sm" 
                                  style={{ backgroundColor: categories[activeCategoryIndex]?.color || "#3b82f6" }} 
                                />
                                <span className="text-xs font-medium text-foreground/80">
                                  {categories[activeCategoryIndex]?.name || "기본"}
                                </span>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 rounded-full"
                                onClick={() => setActiveCategoryIndex(prev => (prev + 1) % categories.length)}
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground"
                              >
                                {lang === "ko" ? "날짜수정" : "Edit Date"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-4 rounded-3xl glassmorphism border-white/20 shadow-2xl" align="end">
                              <div className="space-y-4">
                                <CalendarComponent
                                  mode="single"
                                  selected={activeResult?.details?.startTime ? new Date(activeResult.details.startTime) : new Date()}
                                  onSelect={(date) => {
                                    if (!date || !activeResult?.details) return;
                                    const current = new Date(activeResult.details.startTime);
                                    date.setHours(current.getHours());
                                    date.setMinutes(current.getMinutes());
                                    setActiveResult({
                                      ...activeResult,
                                      details: {
                                        ...activeResult.details,
                                        startTime: date.toISOString(),
                                        endTime: new Date(date.getTime() + 60 * 60 * 1000).toISOString()
                                      }
                                    });
                                  }}
                                  className="rounded-2xl border-0"
                                />
                                <div className="flex items-center gap-2 p-2 bg-muted/30 rounded-2xl border border-white/10">
                                  <Clock className="w-4 h-4 text-muted-foreground" />
                                  <Select 
                                    value={activeResult?.details?.startTime ? format(new Date(activeResult.details.startTime), "HH") : "09"}
                                    onValueChange={(h) => {
                                      if (!activeResult?.details) return;
                                      const date = new Date(activeResult.details.startTime);
                                      date.setHours(parseInt(h));
                                      setActiveResult({
                                        ...activeResult,
                                        details: {
                                          ...activeResult.details,
                                          startTime: date.toISOString(),
                                          endTime: new Date(date.getTime() + 60 * 60 * 1000).toISOString()
                                        }
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-8 border-0 bg-transparent focus:ring-0">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {Array.from({ length: 24 }).map((_, i) => (
                                        <SelectItem key={i} value={i.toString().padStart(2, "0")}>
                                          {i.toString().padStart(2, "0")}시
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <Select 
                                    value={activeResult?.details?.startTime ? format(new Date(activeResult.details.startTime), "mm") : "00"}
                                    onValueChange={(m) => {
                                      if (!activeResult?.details) return;
                                      const date = new Date(activeResult.details.startTime);
                                      date.setMinutes(parseInt(m));
                                      setActiveResult({
                                        ...activeResult,
                                        details: {
                                          ...activeResult.details,
                                          startTime: date.toISOString(),
                                          endTime: new Date(date.getTime() + 60 * 60 * 1000).toISOString()
                                        }
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-8 border-0 bg-transparent focus:ring-0">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {["00", "15", "30", "45"].map((m) => (
                                        <SelectItem key={m} value={m}>
                                          {m}분
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              if (!activeResult) return;
                              const cats: ("resell" | "memo" | "basketball" | "schedule" | "news")[] = ["resell", "memo", "basketball", "schedule", "news"];
                              const currentIndex = cats.indexOf(activeResult.category as any);
                              const nextCategory = cats[(currentIndex + 1) % cats.length];
                              setActiveResult({
                                ...activeResult,
                                category: nextCategory
                              });
                            }}
                          >
                            {lang === "ko" ? "카테고리 변경" : "Change Category"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              agentMutation.reset();
                              setActiveResult(null);
                            }}
                            data-testid="button-cancel-action"
                          >
                            {lang === "ko" ? "취소" : "Cancel"}
                          </Button>
                          <Button
                            size="sm"
                            className="h-8 px-4 rounded-full text-xs bg-blue-500 hover:bg-blue-600 text-white shadow-md border-0"
                            onClick={() => {
                              if (activeResult.category === "basketball") {
                                basketballMutation.mutate(input);
                              } else if (activeResult.category === "memo") {
                                memoMutation.mutate(activeResult.details);
                              } else if (activeResult.category === "schedule") {
                                scheduleMutation.mutate(activeResult.details);
                              } else {
                                resellMutation.mutate(activeResult.details);
                              }
                            }}
                            disabled={resellMutation.isPending || basketballMutation.isPending || memoMutation.isPending || scheduleMutation.isPending}
                            data-testid="button-execute-action"
                          >
                            {(resellMutation.isPending || basketballMutation.isPending || memoMutation.isPending || scheduleMutation.isPending) ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5 mr-1" />
                            )}
                            {lang === "ko" ? "실행" : "Execute"}
                          </Button>
                        </div>
                      </div>
                      
                      {activeResult.category === "schedule" ? (
                        <>
                          <h3 className="text-lg font-semibold text-foreground mb-1 truncate" data-testid="text-result-title">
                            {activeResult.details?.title}
                          </h3>
                          <p className="text-sm text-muted-foreground/80 leading-relaxed">
                            {activeResult.details?.startTime ? format(new Date(activeResult.details.startTime), "M월 d일 (EEEE) · p", { locale: ko }) : ""}
                            {activeResult.details?.endTime && ` ~ ${format(new Date(activeResult.details.endTime), "p", { locale: ko })}`}
                          </p>
                        </>
                      ) : activeResult.category === "resell" ? (
                        <>
                          <h3 className="text-lg font-semibold text-foreground mb-1 truncate" data-testid="text-result-title">
                            {activeResult.details?.name || activeResult.summary}
                          </h3>
                          <div className="text-sm text-muted-foreground/80 space-y-1">
                            {activeResult.details?.priceUsd && (
                              <p>USD: {activeResult.details.priceUsd}</p>
                            )}
                            {activeResult.details?.priceKrw && (
                              <p>KRW: {activeResult.details.priceKrw}</p>
                            )}
                            {activeResult.details?.lowestAsk && (
                              <p>Lowest Ask: {activeResult.details.lowestAsk}</p>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <h3 className="text-lg font-semibold text-foreground mb-1 truncate" data-testid="text-result-title">
                            {activeResult.summary}
                          </h3>
                          {activeResult.details && Object.keys(activeResult.details).length > 0 && (
                            <div className="text-sm text-muted-foreground/80 space-y-1" data-testid="result-details">
                              {Object.entries(activeResult.details).map(([key, value]) => {
                                if (key === "imageUrl" || key === "title") return null;
                                let displayKey = key;
                                if (key === "priceUsd") displayKey = "USD";
                                if (key === "priceKrw") displayKey = "KRW";
                                return (
                                  <div key={key} className="flex gap-2">
                                    <span className="capitalize font-medium w-20 shrink-0">{displayKey}:</span>
                                    <span className="truncate">{String(value)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                      
                      <div className="mt-4 pt-4 border-t border-white/10 flex items-center gap-2">
                        <Checkbox 
                          id="stay-on-landing" 
                          checked={stayOnLanding}
                          onCheckedChange={(checked) => setStayOnLanding(!!checked)}
                        />
                        <Label htmlFor="stay-on-landing" className="text-xs text-muted-foreground cursor-pointer">
                          {lang === "ko" ? "계속해서 예정" : "Stay on landing page"}
                        </Label>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {agentMutation.isError && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-6"
              >
                <div className="glassmorphism rounded-2xl p-6 border-red-200 dark:border-red-800/50" data-testid="card-error">
                  <p className="text-destructive text-sm" data-testid="text-error-message">
                    {lang === "ko" ? "문제가 발생했습니다. 다시 시도해 주세요." : "Something went wrong. Please try again."}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </main>

      <AnimatePresence>
        {showMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40"
              onClick={() => setShowMenu(false)}
              data-testid="overlay-menu-backdrop"
            />
            <motion.div
              initial={{ opacity: 0, x: 100 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 100 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-72 glassmorphism z-50 p-6"
            >
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-lg font-medium">Menu</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowMenu(false)}
                  data-testid="button-close-menu"
                >
                  <Menu className="w-5 h-5" />
                </Button>
              </div>
              <nav className="space-y-2">
                <Link href="/calendar">
                  <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-schedule">
                    <Calendar className="w-4 h-4" />
                    Schedule
                  </Button>
                </Link>
                <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-news">
                  <Newspaper className="w-4 h-4" />
                  News
                </Button>
                <Link href="/resell">
                  <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-resell">
                    <ShoppingBag className="w-4 h-4" />
                    Resell
                  </Button>
                </Link>
                <Link href="/basketball">
                  <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-basketball">
                    <Target className="w-4 h-4" />
                    Basketball
                  </Button>
                </Link>
                <Link href="/memo">
                  <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-memo">
                    <FileText className="w-4 h-4" />
                    Memo
                  </Button>
                </Link>
                <Link href="/study">
                  <Button variant="ghost" className="w-full justify-start gap-3" data-testid="link-study">
                    <BookOpen className="w-4 h-4" />
                    Study
                  </Button>
                </Link>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
