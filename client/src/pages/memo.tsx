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

  const { data: memos = [], isLoading } = useQuery<Memo[]>({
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
                    : "flex flex-col gap-3 p-5"}>
                    
                    <div className={`flex-1 min-w-0 flex ${viewMode === "list" ? "flex-row items-center justify-between" : "flex-col"} ${
                      viewMode === "list" ? "h-auto" : "min-h-[200px] max-h-[300px]"
                    } overflow-hidden relative`}>
                      <h3 className={`${viewMode === "list" ? "text-base font-medium" : "text-lg font-semibold"} text-foreground truncate shrink-0`} data-testid={`text-memo-title-${memo.id}`}>
                        {memo.title}
                      </h3>

                      {viewMode === "list" && (
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs text-muted-foreground font-mono" data-testid={`text-memo-date-${memo.id}`}>
                            {formatDate(memo.createdAt)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={`rounded-full h-8 w-8 ${memo.status === 'done' ? 'text-emerald-500 bg-emerald-500/10' : 'text-muted-foreground hover:text-emerald-500 hover:bg-emerald-500/5'}`}
                            onClick={(e) => handleStatusToggle(memo, e)}
                            data-testid={`button-status-toggle-${memo.id}`}
                          >
                            {memo.status === 'done' ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                          </Button>
                        </div>
                      )}

                      {viewMode === "card" && (
                        <>
                          {memo.imageUrl && (
                            <div className="w-full h-32 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 mt-3 mb-1">
                              <img src={memo.imageUrl} alt={memo.title} className="w-full h-full object-cover" />
                            </div>
                          )}
                          {memo.content && (
                            <div className="flex-1 min-h-0 overflow-hidden relative mt-1">
                              <div 
                                className="text-sm text-gray-900 dark:text-gray-100 pb-14 transition-all duration-300 h-full"
                                style={{
                                  maskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
                                  WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
                                  maskSize: '100% 100%',
                                  WebkitMaskSize: '100% 100%',
                                  opacity: 1
                                }}
                              >
                                <div className="line-clamp-[10] group-hover:line-clamp-[10] prose prose-sm dark:prose-invert max-w-none" data-testid={`text-memo-content-${memo.id}`}>
                                  <ReactMarkdown>
                                    {memo.content}
                                  </ReactMarkdown>
                                </div>
                              </div>
                              
                              <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 z-20 bg-transparent px-4 py-2 flex items-center justify-between">
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  {formatDate(memo.createdAt)}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={`rounded-full h-7 w-7 ${memo.status === 'done' ? 'text-emerald-500 bg-emerald-500/10' : 'text-muted-foreground hover:text-emerald-500 hover:bg-emerald-500/5'}`}
                                  onClick={(e) => handleStatusToggle(memo, e)}
                                  data-testid={`button-status-toggle-${memo.id}`}
                                >
                                  {memo.status === 'done' ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                                </Button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>

      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogTrigger asChild>
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="fixed bottom-8 right-8 w-14 h-14 rounded-full rainbow-gradient-bg shadow-lg flex items-center justify-center text-white z-50"
            data-testid="button-add-memo"
          >
            <Plus className="w-6 h-6" />
          </motion.button>
        </DialogTrigger>
        <DialogContent className="glassmorphism border-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Add New Memo</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newMemo.title.trim()) {
                createMutation.mutate(newMemo);
              }
            }}
            className="space-y-4 pt-4"
          >
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={newMemo.title}
                onChange={(e) => setNewMemo({ ...newMemo, title: e.target.value })}
                placeholder="Memo title"
                data-testid="input-memo-title"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Content</Label>
              <Textarea
                id="content"
                value={newMemo.content}
                onChange={(e) => setNewMemo({ ...newMemo, content: e.target.value })}
                placeholder="Memo content..."
                className="min-h-[120px]"
                data-testid="input-memo-content"
              />
            </div>
            <div className="space-y-2">
              <Label>Image (Optional)</Label>
              <div className="flex flex-col gap-2">
                {newMemo.imageUrl && (
                  <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                    <img src={newMemo.imageUrl} className="w-full h-full object-cover" />
                    <Button 
                      type="button"
                      variant="destructive" 
                      size="icon" 
                      className="absolute top-2 right-2 h-8 w-8 rounded-full"
                      onClick={() => setNewMemo({ ...newMemo, imageUrl: null })}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )}
                {!newMemo.imageUrl && (
                  <ObjectUploader
                    onGetUploadParameters={async (file) => ({
                      method: "PUT" as const,
                      url: "/api/uploads/supabase-uppy",
                      headers: { "Content-Type": file.type || "application/octet-stream" },
                    })}
                    onComplete={(result) => {
                      if (result.successful && result.successful.length > 0) {
                        const resBody = result.successful[0].response?.body as any;
                        const imageUrl = resBody?.uploadURL || result.successful[0].uploadURL?.split('?')[0];
                        if (imageUrl) {
                          setNewMemo({ ...newMemo, imageUrl });
                        }
                      }
                    }}
                    buttonClassName="w-full h-10 border-dashed border-2 hover:border-primary/50"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Upload Image
                  </ObjectUploader>
                )}
              </div>
            </div>
            <Button
              type="submit"
              className="w-full rainbow-gradient-bg text-white border-0"
              disabled={!newMemo.title.trim() || createMutation.isPending}
              data-testid="button-submit-memo"
            >
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Memo"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="glassmorphism border-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Edit Memo</DialogTitle>
          </DialogHeader>
          {editingMemo && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingMemo.title.trim()) {
                  updateMutation.mutate(editingMemo);
                }
              }}
              className="space-y-4 pt-4"
            >
              <div className="space-y-2">
                <Label htmlFor="edit-title">Title</Label>
                <Input
                  id="edit-title"
                  value={editingMemo.title}
                  onChange={(e) => setEditingMemo({ ...editingMemo, title: e.target.value })}
                  placeholder="Memo title"
                  data-testid="input-edit-memo-title"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-content">Content</Label>
                <Textarea
                  id="edit-content"
                  value={editingMemo.content || ""}
                  onChange={(e) => setEditingMemo({ ...editingMemo, content: e.target.value })}
                  placeholder="Memo content..."
                  className="min-h-[120px]"
                  data-testid="input-edit-memo-content"
                />
              </div>
              <div className="space-y-2">
                <Label>Image (Optional)</Label>
                <div className="flex flex-col gap-2">
                  {editingMemo.imageUrl && (
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                      <img src={editingMemo.imageUrl} className="w-full h-full object-cover" />
                      <Button 
                        type="button"
                        variant="destructive" 
                        size="icon" 
                        className="absolute top-2 right-2 h-8 w-8 rounded-full"
                        onClick={() => setEditingMemo({ ...editingMemo, imageUrl: null })}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                  {!editingMemo.imageUrl && (
                    <ObjectUploader
                      onGetUploadParameters={async (file) => ({
                        method: "PUT" as const,
                        url: "/api/uploads/supabase-uppy",
                        headers: { "Content-Type": file.type || "application/octet-stream" },
                      })}
                      onComplete={(result) => {
                        if (result.successful && result.successful.length > 0) {
                          const resBody = result.successful[0].response?.body as any;
                          const imageUrl = resBody?.uploadURL || result.successful[0].uploadURL?.split('?')[0];
                          if (imageUrl) {
                            setEditingMemo({ ...editingMemo, imageUrl });
                          }
                        }
                      }}
                      buttonClassName="w-full h-10 border-dashed border-2 hover:border-primary/50"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Upload Image
                    </ObjectUploader>
                  )}
                </div>
              </div>
              <Button
                type="submit"
                className="w-full rainbow-gradient-bg text-white border-0"
                disabled={!editingMemo.title.trim() || updateMutation.isPending}
                data-testid="button-update-memo"
              >
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Update Memo"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="glassmorphism border-0 max-w-2xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-2 shrink-0">
            <DialogTitle className="text-xl font-bold tracking-tight">{selectedMemo?.title}</DialogTitle>
          </DialogHeader>
          {selectedMemo && (
            <div className="flex-1 flex flex-col min-h-0 px-6 pb-6">
              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4">
                {selectedMemo.imageUrl && (
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 shrink-0 shadow-sm">
                    <img src={selectedMemo.imageUrl} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <div className="text-foreground text-lg leading-relaxed font-light">
                    <ReactMarkdown>
                      {refinedPreview || selectedMemo.content || "No content"}
                    </ReactMarkdown>
                  </div>
                  {refinedPreview && (
                    <div className="mt-4 p-3 bg-primary/5 border border-primary/20 rounded-lg animate-pulse">
                      <p className="text-xs font-bold text-primary flex items-center gap-2">
                        <span>✨ AI가 정리한 미리보기입니다. 저장하시겠습니까?</span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-800 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">
                      {formatDate(selectedMemo.createdAt)}
                    </span>
                    {!refinedPreview ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full h-8 px-4 text-xs font-medium hover-elevate bg-primary/5 border-primary/10 text-primary hover:bg-primary/10"
                        onClick={async () => {
                          try {
                            setIsRefining(true);
                            const res = await apiRequest("POST", "/api/memos/refine", { content: selectedMemo.content });
                            const { refinedContent } = await res.json();
                            setRefinedPreview(refinedContent);
                          } catch (err) {
                            console.error("Refine error:", err);
                          } finally {
                            setIsRefining(false);
                          }
                        }}
                        disabled={isRefining}
                      >
                        {isRefining ? (
                          <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                        ) : (
                          <motion.div
                            animate={{ rotate: [0, 15, -15, 0] }}
                            transition={{ repeat: Infinity, duration: 2 }}
                            className="mr-2"
                          >
                            ✨
                          </motion.div>
                        )}
                        AI 정리하기
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="default"
                          size="sm"
                          className="rounded-full h-8 px-4 text-xs font-medium bg-primary text-white hover-elevate"
                          onClick={() => {
                            updateMutation.mutate({ ...selectedMemo, content: refinedPreview });
                            setSelectedMemo({ ...selectedMemo, content: refinedPreview });
                            setRefinedPreview(null);
                          }}
                          disabled={updateMutation.isPending}
                        >
                          {updateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" /> : "저장"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full h-8 px-4 text-xs font-medium hover:bg-gray-100 dark:hover:bg-gray-800"
                          onClick={() => setRefinedPreview(null)}
                        >
                          취소
                        </Button>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`rounded-full h-9 px-4 hover-elevate ${selectedMemo.status === 'done' ? 'text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20' : 'text-muted-foreground hover:text-emerald-500'}`}
                      onClick={(e) => {
                        handleStatusToggle(selectedMemo, e as any);
                        setSelectedMemo({ ...selectedMemo, status: selectedMemo.status === 'done' ? 'pending' : 'done' });
                      }}
                      data-testid="button-detail-status-toggle"
                    >
                      {selectedMemo.status === 'done' ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 mr-2" />
                          Completed
                        </>
                      ) : (
                        <>
                          <Circle className="w-4 h-4 mr-2" />
                          Mark Done
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="rounded-full h-9 px-4 hover-elevate"
                      onClick={() => {
                        setEditingMemo(selectedMemo);
                        setIsDetailsOpen(false);
                        setIsEditDialogOpen(true);
                      }}
                      data-testid="button-detail-edit"
                    >
                      <Edit2 className="w-4 h-4 mr-2" />
                      Edit
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="rounded-full h-9 px-4 hover-elevate bg-red-500/10 text-red-500 hover:bg-red-500/20 border-0"
                      onClick={() => deleteMutation.mutate(selectedMemo.id)}
                      disabled={deleteMutation.isPending}
                      data-testid="button-detail-delete"
                    >
                      {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
