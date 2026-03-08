import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Menu, 
  X, 
  Check, 
  Home, 
  Search as SearchIcon, 
  ChevronDown, 
  ChevronUp, 
  ArrowRight, 
  Loader2, 
  Calendar as CalendarIcon, 
  Clock,
  BookOpen,
  FileText,
  ShoppingBag,
  Target
} from "lucide-react";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, isSameMonth, isSameDay, addDays, setHours, setMinutes, startOfDay } from "date-fns";
import { ko } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";

interface ScheduleCategory {
  id: string;
  name: string;
  color: string;
}

interface Schedule {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  categoryId: string;
  category?: ScheduleCategory;
}

type ViewMode = "month" | "week" | "day";

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [visibleCategories, setVisibleCategories] = useState<Set<string>>(new Set());
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null);
  
  const [newSchedule, setNewSchedule] = useState({
    title: "",
    description: "",
    startHour: "09",
    startMinute: "00",
    endHour: "10",
    endMinute: "00",
    categoryId: "",
  });

  const [editSchedule, setEditSchedule] = useState({
    id: "",
    title: "",
    description: "",
    startHour: "09",
    startMinute: "00",
    endHour: "10",
    endMinute: "00",
    categoryId: "",
  });
  
  const [newCategory, setNewCategory] = useState({ name: "", color: "#3b82f6" });
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [isMonthSelectorOpen, setIsMonthSelectorOpen] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [stayOnPage, setStayOnPage] = useState(true);
  const [activeAiResult, setActiveAiResult] = useState<any>(null);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [draggingScheduleId, setDraggingScheduleId] = useState<string | null>(null);
  const isDraggingRef = useRef(false);

  const { data: categories = [] } = useQuery<ScheduleCategory[]>({
    queryKey: ["/api/schedule-categories"],
  });

  const { data: schedules = [] } = useQuery<Schedule[]>({
    queryKey: ["/api/schedules"],
  });

  // Initialize visible categories when data loads
  useEffect(() => {
    if (categories.length > 0 && visibleCategories.size === 0) {
      setVisibleCategories(new Set(categories.map(c => c.id)));
    }
  }, [categories]);

  const createScheduleMutation = useMutation({
    mutationFn: async (schedule: any) => {
      const response = await apiRequest("POST", "/api/schedules", schedule);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedules"] });
      setIsAddModalOpen(false);
      setNewSchedule({ title: "", description: "", startHour: "09", startMinute: "00", endHour: "10", endMinute: "00", categoryId: "" });
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (category: { name: string; color: string }) => {
      const response = await apiRequest("POST", "/api/schedule-categories", category);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedule-categories"] });
      setVisibleCategories(prev => {
        const arr = Array.from(prev);
        arr.push(data.id);
        return new Set(arr);
      });
      setIsCategoryModalOpen(false);
      setNewCategory({ name: "", color: "#3b82f6" });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async ({ id, category }: { id: string; category: { name: string; color: string } }) => {
      const response = await apiRequest("PATCH", `/api/schedule-categories/${id}`, category);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedule-categories"] });
      setEditingCategoryId(null);
    },
  });

  const updateScheduleMutation = useMutation({
    mutationFn: async ({ id, schedule }: { id: string; schedule: any }) => {
      const response = await apiRequest("PATCH", `/api/schedules/${id}`, schedule);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedules"] });
      setIsEditModalOpen(false);
      setSelectedSchedule(null);
    },
  });

  const updateScheduleDateMutation = useMutation({
    mutationFn: async ({ id, startTime, endTime }: { id: string; startTime: string; endTime: string }) => {
      const response = await apiRequest("PATCH", `/api/schedules/${id}`, { startTime, endTime });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedules"] });
    },
  });

  const deleteScheduleMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/schedules/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/schedules"] });
    },
  });

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    setIsAddModalOpen(true);
  };

  const handleEditClick = (schedule: Schedule) => {
    setSelectedSchedule(schedule);
    const startDate = new Date(schedule.startTime);
    const endDate = new Date(schedule.endTime);
    
    setEditSchedule({
      id: schedule.id,
      title: schedule.title,
      description: schedule.description || "",
      startHour: format(startDate, "HH"),
      startMinute: format(startDate, "mm"),
      endHour: format(endDate, "HH"),
      endMinute: format(endDate, "mm"),
      categoryId: schedule.categoryId || "",
    });
    setIsEditModalOpen(true);
  };

  const handleAddSchedule = () => {
    if (!selectedDate || !newSchedule.title.trim()) return;
    
    const startTime = setMinutes(setHours(selectedDate, parseInt(newSchedule.startHour)), parseInt(newSchedule.startMinute));
    const endTime = setMinutes(setHours(selectedDate, parseInt(newSchedule.endHour)), parseInt(newSchedule.endMinute));
    
    createScheduleMutation.mutate({
      title: newSchedule.title,
      description: newSchedule.description,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      categoryId: newSchedule.categoryId || null,
    });
  };

  const handleUpdateSchedule = () => {
    if (!selectedSchedule || !editSchedule.title.trim()) return;
    
    const baseDate = new Date(selectedSchedule.startTime);
    const startTime = setMinutes(setHours(baseDate, parseInt(editSchedule.startHour)), parseInt(editSchedule.startMinute));
    const endTime = setMinutes(setHours(baseDate, parseInt(editSchedule.endHour)), parseInt(editSchedule.endMinute));
    
    updateScheduleMutation.mutate({
      id: editSchedule.id,
      schedule: {
        title: editSchedule.title,
        description: editSchedule.description,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        categoryId: editSchedule.categoryId || null,
      }
    });
  };

  const handleAiProcess = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!aiInput.trim() || isAiLoading) return;

    setIsAiLoading(true);
    try {
      const response = await apiRequest("POST", "/api/process-intent", { 
        text: aiInput,
        currentKstTime: new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" })
      });
      
      if (!response.ok) {
        throw new Error("Failed to process request");
      }

      const result = await response.json();
      
      if (result.category === "schedule" && result.details) {
        setActiveAiResult(result);
        setActiveCategoryIndex(0);
      } else {
        alert("일정 관련 내용이 아닙니다. 다시 입력해주세요.");
      }
    } catch (error) {
      console.error("AI processing error:", error);
      alert("처리 중 오류가 발생했습니다.");
    } finally {
      setIsAiLoading(false);
    }
  };

  const toggleCategory = (categoryId: string) => {
    setVisibleCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(categoryId)) {
        newSet.delete(categoryId);
      } else {
        newSet.add(categoryId);
      }
      return newSet;
    });
  };

  const filteredSchedules = schedules.filter(s => 
    !s.categoryId || visibleCategories.has(s.categoryId)
  );

  const getSchedulesForDate = (date: Date) => {
    return filteredSchedules.filter(s => isSameDay(new Date(s.startTime), date));
  };

  const searchedSchedules = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return schedules.filter(s => 
      s.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      s.description?.toLowerCase().includes(searchQuery.toLowerCase())
    ).sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [schedules, searchQuery]);

  // Mini Calendar Component
  const MiniCalendar = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);

    const rows = [];
    let days = [];
    let day = startDate;

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const cloneDay = day;
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isToday = isSameDay(day, new Date());
        const isSelected = selectedDate && isSameDay(day, selectedDate);

        days.push(
          <div
            key={day.toString()}
            onClick={() => {
              setSelectedDate(cloneDay);
              setCurrentMonth(cloneDay);
            }}
            className={`w-7 h-7 flex items-center justify-center text-xs cursor-pointer rounded-full transition-colors
              ${!isCurrentMonth ? "text-muted-foreground/40" : "text-foreground"}
              ${isToday ? "bg-primary text-primary-foreground font-bold" : ""}
              ${isSelected && !isToday ? "bg-primary/20 text-primary font-semibold" : ""}
              ${!isToday && !isSelected ? "hover:bg-accent" : ""}
            `}
          >
            {format(day, "d")}
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(<div key={day.toString()} className="grid grid-cols-7 gap-0.5">{days}</div>);
      days = [];
    }

    return (
      <div className="p-4 border rounded-lg bg-card">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold">{format(currentMonth, "yyyy년 M월")}</span>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-0.5 mb-1">
          {["일", "월", "화", "수", "목", "금", "토"].map((d, i) => (
            <div key={i} className="w-7 h-6 flex items-center justify-center text-[10px] font-medium text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
        {rows}
      </div>
    );
  };

  // Category List Component
  const CategoryList = () => (
    <div className="mt-6">
      <h3 className="text-sm font-semibold text-muted-foreground mb-3">내 일정 카테고리</h3>
      <div className="space-y-2">
        {categories.map((cat) => (
          <div key={cat.id} className="flex items-center gap-2 group">
            <Checkbox
              id={`cat-${cat.id}`}
              checked={visibleCategories.has(cat.id)}
              onCheckedChange={() => toggleCategory(cat.id)}
              className="border-2"
              style={{ borderColor: cat.color, backgroundColor: visibleCategories.has(cat.id) ? cat.color : 'transparent' }}
            />
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
            {editingCategoryId === cat.id ? (
              <Input
                value={editingCategoryName}
                onChange={(e) => setEditingCategoryName(e.target.value)}
                onBlur={() => {
                  if (editingCategoryName.trim() && editingCategoryName !== cat.name) {
                    updateCategoryMutation.mutate({ id: cat.id, category: { name: editingCategoryName, color: cat.color } });
                  } else {
                    setEditingCategoryId(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (editingCategoryName.trim() && editingCategoryName !== cat.name) {
                      updateCategoryMutation.mutate({ id: cat.id, category: { name: editingCategoryName, color: cat.color } });
                    } else {
                      setEditingCategoryId(null);
                    }
                  } else if (e.key === "Escape") {
                    setEditingCategoryId(null);
                  }
                }}
                className="h-7 text-sm py-0 px-2"
                autoFocus
              />
            ) : (
              <label 
                htmlFor={`cat-${cat.id}`} 
                className="text-sm cursor-pointer hover:underline decoration-muted-foreground/30"
                onClick={(e) => {
                  if (e.detail === 2) { // Double click
                    setEditingCategoryId(cat.id);
                    setEditingCategoryName(cat.name);
                  }
                }}
              >
                {cat.name}
              </label>
            )}
          </div>
        ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-4 w-full justify-start text-muted-foreground hover:text-foreground"
        onClick={() => setIsCategoryModalOpen(true)}
      >
        <Plus className="h-4 w-4 mr-2" />
        카테고리 추가
      </Button>
    </div>
  );

  // Sidebar Content
  const SidebarContent = () => (
    <div className="p-4 h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Link href="/">
            <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-accent">
              <Home className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-lg font-bold">캘린더</h1>
        </div>
      </div>
      <MiniCalendar />
      <CategoryList />
    </div>
  );

  // Main Calendar Grid
  const MainCalendar = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);

    const rows = [];
    let days = [];
    let day = startDate;

    const renderSchedules = (day: Date) => {
      const daySchedules = getSchedulesForDate(day);
      
      return (
        <div className="space-y-0.5 relative z-20">
          {daySchedules.slice(0, 3).map((schedule) => {
            const category = categories.find(c => c.id === schedule.categoryId);
            
            return (
              <motion.div
                key={schedule.id}
                drag
                dragSnapToOrigin
                onDragStart={() => {
                  isDraggingRef.current = true;
                  setDraggingScheduleId(schedule.id);
                }}
                onDragEnd={(_, info) => {
                  setTimeout(() => {
                    isDraggingRef.current = false;
                    setDraggingScheduleId(null);
                  }, 150);

                  // If the drag distance is small, treat it as a click and don't move the schedule
                  const dragDistance = Math.sqrt(Math.pow(info.offset.x, 2) + Math.pow(info.offset.y, 2));
                  if (dragDistance < 5) return;

                  // Temporarily hide the dragged element to find what's underneath
                  const draggedElement = _.target as HTMLElement;
                  const originalVisibility = draggedElement.style.visibility;
                  draggedElement.style.visibility = 'hidden';
                  
                  const element = document.elementFromPoint(info.point.x, info.point.y);
                  
                  // Restore visibility
                  draggedElement.style.visibility = originalVisibility;

                  const dateCell = element?.closest('[data-date]');
                  if (dateCell) {
                    const newDateStr = dateCell.getAttribute('data-date');
                    if (newDateStr) {
                      const newDate = new Date(newDateStr);
                      const oldStart = new Date(schedule.startTime);
                      const oldEnd = new Date(schedule.endTime);
                      
                      // Calculate the difference in days correctly
                      const oldDayStart = startOfDay(oldStart);
                      const newDayStart = startOfDay(newDate);
                      const diffDays = Math.round((newDayStart.getTime() - oldDayStart.getTime()) / (1000 * 60 * 60 * 24));
                      
                      // Only update if the date actually changed
                      if (diffDays !== 0) {
                        const newStart = addDays(oldStart, diffDays);
                        const newEnd = addDays(oldEnd, diffDays);
                        updateScheduleDateMutation.mutate({
                          id: schedule.id,
                          startTime: newStart.toISOString(),
                          endTime: newEnd.toISOString()
                        });
                      }
                    }
                  }
                }}
                whileDrag={{
                  scale: 1.05,
                  boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
                  opacity: 0.85,
                  zIndex: 1000,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isDraggingRef.current) return;
                  handleEditClick(schedule);
                }}
                className="text-[10px] md:text-xs px-1.5 py-0.5 rounded truncate text-white font-medium cursor-pointer transition-opacity relative z-20"
                style={{ backgroundColor: schedule.category?.color || "#3b82f6" }}
              >
                {format(new Date(schedule.startTime), "HH:mm")} {schedule.title}
              </motion.div>
            );
          })}
          {daySchedules.length > 3 && (
            <div className="text-[10px] text-muted-foreground pl-1">
              +{daySchedules.length - 3} 더보기
            </div>
          )}
        </div>
      );
    };

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const cloneDay = day;
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isToday = isSameDay(day, new Date());
        const isSelected = selectedDate && isSameDay(day, selectedDate);
        const daySchedules = getSchedulesForDate(day);
        const isDraggingInThisDay = draggingScheduleId && daySchedules.some(s => s.id === draggingScheduleId);

        days.push(
          <div
            key={day.toString()}
            data-date={day.toISOString()}
            onClick={() => setSelectedDate(cloneDay)}
            className={`min-h-[100px] md:min-h-[120px] p-1.5 border-b border-r transition-all duration-300 relative overflow-visible
              ${!isCurrentMonth ? "bg-muted/50" : "bg-card"}
              ${isSelected ? "z-10" : "z-0"}
              ${isDraggingInThisDay ? "!z-50" : ""}
            `}
          >
            {isSelected && (
              <motion.div
                layoutId="day-selection"
                className="absolute inset-0 z-10 pointer-events-none"
                initial={false}
                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
              >
                <div className="siri-glow-border !inset-0 !blur-[2px] !opacity-100" />
              </motion.div>
            )}
            <div className="relative z-10">
              <div className="flex justify-end mb-1">
                <span className={`text-sm w-7 h-7 flex items-center justify-center rounded-full
                  ${isToday ? "bg-primary text-primary-foreground font-bold" : ""}
                  ${!isCurrentMonth ? "text-muted-foreground/50" : "text-foreground"}
                `}>
                  {format(day, "d")}
                </span>
              </div>
              {renderSchedules(cloneDay)}
            </div>
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(<div key={day.toString()} className="grid grid-cols-7">{days}</div>);
      days = [];
    }

    return (
      <div className="flex-1 flex flex-col overflow-visible">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b bg-background sticky top-0 z-10 gap-4">
          <div className="flex items-center gap-2 md:gap-4 flex-1">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setIsMobileSidebarOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            
            {isSearchMode ? (
              <div className="flex items-center gap-2 flex-1 max-w-xl animate-in fade-in slide-in-from-left-2 duration-200">
                <div className="relative flex-1">
                  <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder="일정 검색..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 h-9 bg-muted/50 border-none focus-visible:ring-1"
                    autoFocus
                  />
                  {searchQuery && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-8 hover:bg-transparent"
                      onClick={() => setSearchQuery("")}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <Button variant="ghost" size="sm" className="px-2 h-9" onClick={() => {
                  setIsSearchMode(false);
                  setSearchQuery("");
                }}>
                  닫기
                </Button>
              </div>
            ) : (
              <>
                <div 
                  className="flex items-center gap-1 cursor-pointer hover:bg-accent/50 px-2 py-1 rounded-md transition-colors"
                  onClick={() => setIsMonthSelectorOpen(!isMonthSelectorOpen)}
                >
                  <h2 className="text-lg md:text-2xl font-bold whitespace-nowrap">{format(currentMonth, "yyyy년 M월")}</h2>
                  {isMonthSelectorOpen ? <ChevronUp className="h-4 w-4 md:h-5 md:w-5" /> : <ChevronDown className="h-4 w-4 md:h-5 md:w-5" />}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full px-4 text-xs font-medium"
                  onClick={() => {
                    const today = new Date();
                    setCurrentMonth(today);
                    setSelectedDate(today);
                  }}
                >
                  오늘
                </Button>
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setIsSearchMode(true)}>
                  <SearchIcon className="h-5 w-5" />
                </Button>
              </>
            )}
          </div>
          {!isSearchMode && (
            <div className="hidden md:flex items-center bg-muted rounded-lg p-0.5">
              {(["month", "week", "day"] as ViewMode[]).map((mode) => (
                <Button
                  key={mode}
                  variant={viewMode === mode ? "default" : "ghost"}
                  size="sm"
                  className={`rounded-md px-4 text-xs ${viewMode === mode ? "" : "hover:bg-transparent"}`}
                  onClick={() => setViewMode(mode)}
                >
                  {mode === "month" ? "월" : mode === "week" ? "주" : "일"}
                </Button>
              ))}
            </div>
          )}
        </div>

        <AnimatePresence>
          {isMonthSelectorOpen && !isSearchMode && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-b bg-card overflow-hidden"
            >
              <div className="p-4 overflow-x-auto">
                <div className="flex gap-2 min-w-max pb-2">
                  {Array.from({ length: 12 }, (_, i) => {
                    const date = new Date(currentMonth.getFullYear(), i, 1);
                    const isSelected = currentMonth.getMonth() === i;
                    return (
                      <Button
                        key={i}
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        className="rounded-full px-5 h-10 text-sm font-medium"
                        onClick={() => {
                          setCurrentMonth(date);
                          setIsMonthSelectorOpen(false);
                        }}
                      >
                        {i + 1}월
                      </Button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isSearchMode && searchQuery.trim() ? (
          <div className="flex-1 overflow-y-auto p-4 bg-muted/20 animate-in fade-in duration-300">
            <div className="max-w-4xl mx-auto space-y-4">
              <h3 className="text-sm font-medium text-muted-foreground px-2">
                검색 결과 ({searchedSchedules.length})
              </h3>
              {searchedSchedules.length > 0 ? (
                <div className="bg-card rounded-xl border overflow-hidden shadow-sm">
                  {searchedSchedules.map((schedule, idx) => (
                    <div
                      key={schedule.id}
                      onClick={() => handleEditClick(schedule)}
                      className={`flex items-center p-4 hover:bg-accent/50 cursor-pointer transition-colors ${
                        idx !== searchedSchedules.length - 1 ? "border-b" : ""
                      }`}
                    >
                      <div className="w-2 h-10 rounded-full mr-4 shrink-0" style={{ backgroundColor: schedule.category?.color || "#3b82f6" }} />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold truncate">{schedule.title}</h4>
                        <p className="text-sm text-muted-foreground truncate">
                          {format(new Date(schedule.startTime), "yyyy년 M월 d일(E) HH:mm", { locale: ko })}
                          {schedule.description && ` · ${schedule.description}`}
                        </p>
                      </div>
                      <div className="text-xs font-medium px-2 py-1 rounded bg-muted">
                        {schedule.category?.name || "기본"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                  <SearchIcon className="h-10 w-10 mb-4 opacity-20" />
                  <p>검색 결과가 없습니다.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Days Header */}
            <div className="grid grid-cols-7 border-b bg-muted/30">
              {["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"].map((day, i) => (
                <div key={i} className="py-2 text-center text-xs font-medium text-muted-foreground border-r last:border-r-0">
                  <span className="hidden md:inline">{day}</span>
                  <span className="md:hidden">{day.slice(0, 1)}</span>
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="flex-1 overflow-y-auto">
              {rows}
            </div>
          </>
        )}
      </div>
    );
  };

  const colorOptions = [
    { value: "#3b82f6", label: "파랑" },
    { value: "#ec4899", label: "분홍" },
    { value: "#10b981", label: "초록" },
    { value: "#f59e0b", label: "주황" },
    { value: "#8b5cf6", label: "보라" },
    { value: "#ef4444", label: "빨강" },
  ];

  return (
    <div className="flex h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 border-r bg-card shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      <Sheet open={isMobileSidebarOpen} onOpenChange={setIsMobileSidebarOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SidebarContent />
        </SheetContent>
      </Sheet>

      {/* Main Calendar Section */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        <div className="flex-none">
          <MainCalendar />
        </div>
        
        {/* Interaction Area (Flexible height area below calendar) */}
        <div className="flex-1 relative bg-white dark:bg-gray-950 min-h-0">
          {/* FAB at 33% of the container height */}
          <div className="absolute top-[33%] right-8 -translate-y-1/2 pointer-events-auto z-50">
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="relative group"
            >
              <div className="absolute -inset-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full blur opacity-75 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-pulse"></div>
              <Button
                size="icon"
                className="relative h-16 w-16 rounded-full bg-white dark:bg-gray-900 border-none shadow-2xl flex items-center justify-center overflow-hidden no-default-hover-elevate no-default-active-elevate"
                onClick={() => {
                  if (!selectedDate) setSelectedDate(new Date());
                  setIsAddModalOpen(true);
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-tr from-blue-500/10 via-purple-500/10 to-pink-500/10"></div>
                <Plus className="h-8 w-8 text-foreground relative z-10" />
              </Button>
            </motion.div>
          </div>

          {/* AI Input Section at 66% of the container height */}
          <div className="absolute top-[66%] left-0 right-0 -translate-y-1/2 p-6 pointer-events-auto z-40">
            <div className="max-w-3xl mx-auto relative">
              <AnimatePresence>
                {activeAiResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="glassmorphism rounded-3xl p-6 shadow-2xl border-white/20 absolute bottom-[calc(100%+16px)] left-0 right-0 z-50"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shrink-0">
                        <CalendarIcon className="w-6 h-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-blue-500/80">
                            Schedule
                          </span>
                          <div className="flex items-center gap-2">
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground"
                                >
                                  날짜수정
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-4 rounded-3xl glassmorphism border-white/20 shadow-2xl" align="end">
                                <div className="space-y-4">
                                  <CalendarComponent
                                    mode="single"
                                    selected={activeAiResult?.details?.startTime ? new Date(activeAiResult.details.startTime) : new Date()}
                                    onSelect={(date) => {
                                      if (!date || !activeAiResult?.details) return;
                                      const current = new Date(activeAiResult.details.startTime);
                                      date.setHours(current.getHours());
                                      date.setMinutes(current.getMinutes());
                                      setActiveAiResult({
                                        ...activeAiResult,
                                        details: {
                                          ...activeAiResult.details,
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
                                      value={activeAiResult?.details?.startTime ? format(new Date(activeAiResult.details.startTime), "HH") : "09"}
                                      onValueChange={(h) => {
                                        if (!activeAiResult?.details) return;
                                        const date = new Date(activeAiResult.details.startTime);
                                        date.setHours(parseInt(h));
                                        setActiveAiResult({
                                          ...activeAiResult,
                                          details: {
                                            ...activeAiResult.details,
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
                                      value={activeAiResult?.details?.startTime ? format(new Date(activeAiResult.details.startTime), "mm") : "00"}
                                      onValueChange={(m) => {
                                        if (!activeAiResult?.details) return;
                                        const date = new Date(activeAiResult.details.startTime);
                                        date.setMinutes(parseInt(m));
                                        setActiveAiResult({
                                          ...activeAiResult,
                                          details: {
                                            ...activeAiResult.details,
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
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground"
                              onClick={() => setActiveAiResult(null)}
                            >
                              취소
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 px-4 rounded-full text-xs bg-blue-500 hover:bg-blue-600 text-white shadow-md border-0"
                              onClick={async () => {
                                const selectedCatId = categories[activeCategoryIndex]?.id || null;
                                await createScheduleMutation.mutateAsync({
                                  title: activeAiResult.details.title,
                                  description: activeAiResult.details.description || "",
                                  startTime: activeAiResult.details.startTime,
                                  endTime: activeAiResult.details.endTime,
                                  categoryId: selectedCatId,
                                });
                                setActiveAiResult(null);
                                setAiInput("");
                              }}
                            >
                              <Check className="w-3 h-3 mr-1" />
                              실행
                            </Button>
                          </div>
                        </div>
                        <h3 className="text-lg font-semibold text-foreground mb-1 truncate">
                          {activeAiResult.details.title}
                        </h3>
                        <p className="text-sm text-muted-foreground/80 leading-relaxed">
                          {format(new Date(activeAiResult.details.startTime), "M월 d일 (EEEE) · p", { locale: ko })}
                          {activeAiResult.details.endTime && ` ~ ${format(new Date(activeAiResult.details.endTime), "p", { locale: ko })}`}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="relative group z-40"
              >
                <div className="siri-glow-container rounded-full">
                  <div 
                    className={`siri-glow-border rounded-full ${isAiLoading ? "processing" : ""}`}
                  />
                  <div className="relative bg-white dark:bg-gray-900 rounded-full shadow-lg overflow-hidden">
                    <form onSubmit={handleAiProcess} className="flex-1 flex items-center gap-2">
                      <Input
                        value={aiInput}
                        onChange={(e) => setAiInput(e.target.value)}
                        placeholder="추가할 일정을 말해보세요"
                        className="w-full px-8 h-16 bg-transparent border-none focus-visible:ring-0 text-base md:text-lg font-light focus:outline-none disabled:opacity-50"
                        disabled={isAiLoading}
                      />
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        <Button
                          type="submit"
                          size="icon"
                          variant="ghost"
                          disabled={!aiInput.trim() || isAiLoading}
                          className="text-muted-foreground/50 hover:text-muted-foreground h-12 w-12"
                        >
                          {isAiLoading ? (
                            <Loader2 className="h-6 w-6 animate-spin" />
                          ) : (
                            <ArrowRight className="h-6 w-6" />
                          )}
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </main>

      {/* Add Schedule Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>새 일정 추가</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>제목</Label>
              <Input
                placeholder="일정 제목 입력"
                value={newSchedule.title}
                onChange={(e) => setNewSchedule({ ...newSchedule, title: e.target.value })}
              />
            </div>
            
            <div className="space-y-2">
              <Label>날짜</Label>
              <div className="text-sm text-muted-foreground">
                {selectedDate && format(selectedDate, "yyyy년 M월 d일 eeee", { locale: ko })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>시작 시간</Label>
                <div className="flex gap-2">
                  <Select value={newSchedule.startHour} onValueChange={(v) => setNewSchedule({ ...newSchedule, startHour: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0")).map((h) => (
                        <SelectItem key={h} value={h}>{h}시</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={newSchedule.startMinute} onValueChange={(v) => setNewSchedule({ ...newSchedule, startMinute: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["00", "15", "30", "45"].map((m) => (
                        <SelectItem key={m} value={m}>{m}분</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>종료 시간</Label>
                <div className="flex gap-2">
                  <Select value={newSchedule.endHour} onValueChange={(v) => setNewSchedule({ ...newSchedule, endHour: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0")).map((h) => (
                        <SelectItem key={h} value={h}>{h}시</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={newSchedule.endMinute} onValueChange={(v) => setNewSchedule({ ...newSchedule, endMinute: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["00", "15", "30", "45"].map((m) => (
                        <SelectItem key={m} value={m}>{m}분</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>카테고리</Label>
              <Select value={newSchedule.categoryId} onValueChange={(v) => setNewSchedule({ ...newSchedule, categoryId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="카테고리 선택" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                        {cat.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>내용</Label>
              <Textarea
                placeholder="일정 내용 입력 (선택사항)"
                value={newSchedule.description}
                onChange={(e) => setNewSchedule({ ...newSchedule, description: e.target.value })}
                className="min-h-[80px]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setIsAddModalOpen(false)}>
                취소
              </Button>
              <Button
                className="flex-1"
                onClick={handleAddSchedule}
                disabled={!newSchedule.title.trim() || createScheduleMutation.isPending}
              >
                추가
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Schedule Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>일정 수정</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>제목</Label>
              <Input
                placeholder="일정 제목 입력"
                value={editSchedule.title}
                onChange={(e) => setEditSchedule({ ...editSchedule, title: e.target.value })}
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>시작 시간</Label>
                <div className="flex gap-2">
                  <Select value={editSchedule.startHour} onValueChange={(v) => setEditSchedule({ ...editSchedule, startHour: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0")).map((h) => (
                        <SelectItem key={h} value={h}>{h}시</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={editSchedule.startMinute} onValueChange={(v) => setEditSchedule({ ...editSchedule, startMinute: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["00", "15", "30", "45"].map((m) => (
                        <SelectItem key={m} value={m}>{m}분</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>종료 시간</Label>
                <div className="flex gap-2">
                  <Select value={editSchedule.endHour} onValueChange={(v) => setEditSchedule({ ...editSchedule, endHour: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0")).map((h) => (
                        <SelectItem key={h} value={h}>{h}시</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={editSchedule.endMinute} onValueChange={(v) => setEditSchedule({ ...editSchedule, endMinute: v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["00", "15", "30", "45"].map((m) => (
                        <SelectItem key={m} value={m}>{m}분</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>카테고리</Label>
              <Select value={editSchedule.categoryId} onValueChange={(v) => setEditSchedule({ ...editSchedule, categoryId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="카테고리 선택" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                        {cat.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>내용</Label>
              <Textarea
                placeholder="일정 내용 입력 (선택사항)"
                value={editSchedule.description}
                onChange={(e) => setEditSchedule({ ...editSchedule, description: e.target.value })}
                className="min-h-[80px]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button 
                variant="destructive" 
                className="flex-1" 
                onClick={() => {
                  if (confirm("일정을 삭제하시겠습니까?")) {
                    deleteScheduleMutation.mutate(editSchedule.id);
                    setIsEditModalOpen(false);
                  }
                }}
                disabled={deleteScheduleMutation.isPending}
              >
                삭제
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => setIsEditModalOpen(false)}>
                취소
              </Button>
              <Button
                className="flex-1"
                onClick={handleUpdateSchedule}
                disabled={!editSchedule.title.trim() || updateScheduleMutation.isPending}
              >
                저장
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Category Modal */}
      <Dialog open={isCategoryModalOpen} onOpenChange={setIsCategoryModalOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>카테고리 추가</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>카테고리 이름</Label>
              <Input
                placeholder="예: 개인, 업무, 회의..."
                value={newCategory.name}
                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>색상</Label>
              <div className="flex gap-2 flex-wrap">
                {colorOptions.map((color) => (
                  <button
                    key={color.value}
                    onClick={() => setNewCategory({ ...newCategory, color: color.value })}
                    className={`w-8 h-8 rounded-full transition-all ${newCategory.color === color.value ? "ring-2 ring-offset-2 ring-primary" : ""}`}
                    style={{ backgroundColor: color.value }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setIsCategoryModalOpen(false)}>
                취소
              </Button>
              <Button
                className="flex-1"
                onClick={() => createCategoryMutation.mutate(newCategory)}
                disabled={!newCategory.name.trim() || createCategoryMutation.isPending}
              >
                추가
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
