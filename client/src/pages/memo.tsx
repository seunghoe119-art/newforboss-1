import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Plus, X, Loader2, CheckCircle2, Circle, Edit2, Trash2, LayoutGrid, List, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Memo } from "@shared/schema";
import ReactMarkdown from 'react-markdown';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ObjectUploader } from "@/components/ObjectUploader";

function formatDate(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).replace(/\. /g, ".").replace(".", ".");
}

export default function MemoPage() {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"card" | "list">("card");
  const [activeTab, setActiveTab] = useState<"pending" | "done">("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [newMemo, setNewMemo] = useState({
    title: "",
    content: "",
    imageUrl: null as string | null,
  });
  const [editingMemo, setEditingMemo] = useState<Memo | null>(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedMemo, setSelectedMemo] = useState<Memo | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [refinedPreview, setRefinedPreview] = useState<string | null>(null);

  const { data: memos = [], isLoading, isError, error } = useQuery<Memo[]>({
    queryKey: ["/api/memos"],
  });

  const filteredMemos = memos
    .filter(memo => activeTab === "pending" ? memo.status === "pending" : memo.status === "done")
    .filter(memo => {
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase();
      return memo.title.toLowerCase().includes(query) || 
             (memo.content && memo.content.toLowerCase().includes(query));
    })
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const createMutation = useMutation({
    mutationFn: async (memo: typeof newMemo) => {
      const response = await apiRequest("POST", "/api/memos", {
        title: memo.title,
        content: memo.content,
        imageUrl: memo.imageUrl,
        status: "pending",
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memos"] });
      setIsAddDialogOpen(false);
      setNewMemo({ title: "", content: "", imageUrl: null });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (memo: Memo) => {
      const response = await apiRequest("PATCH", `/api/memos/${memo.id}`, memo);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memos"] });
      setIsEditDialogOpen(false);
      setEditingMemo(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/memos/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memos"] });
      setIsDetailsOpen(false);
      setSelectedMemo(null);
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await apiRequest("PATCH", `/api/memos/${id}/status`, { status });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memos"] });
    },
  });

  const handleCardClick = (memo: Memo) => {
    setSelectedMemo(memo);
    setIsDetailsOpen(true);
  };

  const handleStatusToggle = (memo: Memo, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStatus = memo.status === "pending" ? "done" : "pending";
    statusMutation.mutate({ id: memo.id, status: nextStatus });
  };

  const handleEdit = (memo: Memo, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingMemo(memo);
    setIsEditDialogOpen(true);
  };

  const handleDelete = (memo: Memo, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this memo?")) {
      deleteMutation.mutate(memo.id);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <header className="px-6 py-6 flex items-center justify-between gap-4 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back" className="rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex flex-col min-w-0">
            <motion.h1 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-xl font-bold text-foreground cursor-pointer tracking-tight truncate"
              data-testid="text-page-title"
              onClick={() => setActiveTab(activeTab === "pending" ? "done" : "pending")}
            >
              {activeTab === "pending" ? "Pending" : "Done"}
            </motion.h1>
          </div>
        </div>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glassmorphism px-4 py-2.5 rounded-xl border border-gray-100/50 dark:border-white/5 shrink-0"
          data-testid="widget-memo-count"
        >
          <div className="flex flex-col items-end">
            <p className="text-[9px] text-muted-foreground mb-0.5 uppercase tracking-wider font-bold">
              Total
            </p>
            <p className="text-lg font-bold font-mono text-foreground" data-testid="text-memo-count">
              {filteredMemos.length}
            </p>
          </div>
        </motion.div>
      </header>

      <main className="pb-24 px-6 max-w-5xl mx-auto pt-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="w-full max-w-2xl mx-auto mb-8"
        >
          <div className="siri-glow-container">
            <div className={`siri-glow-border ${isFocused ? "focused" : ""}`} />
            <div className="relative bg-white dark:bg-gray-900 rounded-full shadow-lg">
              <div className="absolute left-4 top-1/2 -translate-y-1/2">
                <Search className="w-5 h-5 text-muted-foreground/50" />
              </div>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="Search memos by title or content..."
                className="w-full pl-12 pr-10 py-3 md:py-4 bg-transparent text-foreground placeholder:text-muted-foreground/50 text-base font-light focus:outline-none"
                data-testid="input-search-memo"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => setSearchQuery("")}
                  data-testid="button-clear-search"
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </motion.div>

        <div className="flex items-center justify-between mb-8">
          <div className="flex gap-4">
            <Button 
              variant={activeTab === "pending" ? "default" : "ghost"}
              onClick={() => setActiveTab("pending")}
              className={activeTab === "pending" ? "rainbow-gradient-bg border-0 text-white" : ""}
            >
              Pending
            </Button>
            <Button 
              variant={activeTab === "done" ? "default" : "ghost"}
              onClick={() => setActiveTab("done")}
              className={activeTab === "done" ? "bg-emerald-500 hover:bg-emerald-600 text-white" : ""}
            >
              Done
            </Button>
          </div>

          <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-full border border-gray-200 dark:border-gray-700">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("card")}
              className={`h-8 w-10 px-0 rounded-full transition-all ${
                viewMode === "card" 
                  ? "bg-white dark:bg-gray-700 text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("list")}
              className={`h-8 w-10 px-0 rounded-full transition-all ${
                viewMode === "list" 
                  ? "bg-white dark:bg-gray-700 text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : isError ? (
          <div className="text-center py-20 text-red-500">
            <p className="text-lg mb-2">메모를 불러오지 못했습니다.</p>
            <p className="text-sm opacity-70">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          </div>
        ) : filteredMemos.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <p className="text-muted-foreground text-lg mb-4">
              {activeTab === "pending" ? "No pending memos" : "No completed memos"}
            </p>
            <p className="text-sm text-muted-foreground/60">
              {activeTab === "pending" ? "Add memos from the main page or use the + button below" : "Memos you mark as done will appear here"}
            </p>
          </motion.div>
        ) : (
          <div className={viewMode === "list" ? "space-y-2" : "space-y-4"}>
            <AnimatePresence mode="popLayout">
              {filteredMemos.map((memo, index) => (
                <motion.div
                  key={memo.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: index * 0.05 }}
                  className={`${viewMode === "list" 
                    ? "bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 rounded-none hover:bg-gray-50 dark:hover:bg-gray-800/50" 
                    : "floating-card glassmorphism"} group cursor-pointer overflow-visible`}
                  data-testid={`card-memo-${memo.id}`}
                  onClick={() => handleCardClick(memo)}
                >
                  <div className={viewMode === "list" 
                    ? "flex items-center justify-between gap-4 px-4 py-3" 
                    : "p-6 md:p-8"}
                  >
                    <div className={viewMode === "list" ? "flex-1 min-w-0" : "space-y-4"}>
                      <div className="flex items-center gap-3 mb-3">
                        <div className={`w-3 h-3 rounded-full ${memo.status === "pending" ? "bg-pink-400" : "bg-emerald-400"}`} />
                        <Badge variant="outline" className="text-xs font-medium border-0 bg-white/70 dark:bg-gray-800/70 text-muted-foreground backdrop-blur-sm">
                          {memo.status === "pending" ? "Pending" : "Done"}
                        </Badge>
                      </div>
                      <div>
                        <h3 className={`font-bold text-foreground ${viewMode === "list" ? "text-base truncate" : "text-2xl mb-2"}`}>
                          {memo.title}
                        </h3>
                        <p className={`text-muted-foreground ${viewMode === "list" ? "text-sm truncate" : "text-base line-clamp-2"}`}>
                          {memo.content}
                        </p>
                      </div>
                    </div>

                    {viewMode === "list" && (
                      <div className="hidden md:flex items-center gap-2 ml-4 shrink-0">
                        <Button variant="ghost" size="icon" onClick={(e) => handleStatusToggle(memo, e)}>
                          <Circle className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={(e) => handleEdit(memo, e)}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={(e) => handleDelete(memo, e)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
