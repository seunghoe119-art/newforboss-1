import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Plus, ArrowRight, X, Loader2, CheckCircle2, Circle, Edit2, Trash2, Minus, LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { ResellItem } from "@shared/schema";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const USD_TO_KRW = 1350;

function formatNumber(num: number): string {
  return new Intl.NumberFormat("ko-KR").format(num);
}

function formatDate(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).replace(/\. /g, ".").replace(".", ".");
}

import { ObjectUploader } from "@/components/ObjectUploader";

export default function Resell() {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [currency, setCurrency] = useState<"KRW" | "USD">("KRW");
  const [viewMode, setViewMode] = useState<"card" | "list">("card");
  const [activeTab, setActiveTab] = useState<"active" | "sold">("active");
  const [newItem, setNewItem] = useState({
    itemName: "",
    quantity: 1,
    priceUsd: 0,
    priceKrw: 0,
    targetProfit: 40000,
    imageUrl: null as string | null,
  });
  const [editingItem, setEditingItem] = useState<ResellItem | null>(null);

  const [inputValue, setInputValue] = useState("");

  const handlePriceChange = (valueStr: string, isEdit = false) => {
    setInputValue(valueStr);
    const numericValue = parseFloat(valueStr.replace(/,/g, "")) || 0;
    
    if (currency === "USD") {
      const priceKrwRaw = numericValue * USD_TO_KRW;
      const priceKrwRounded = Math.round(priceKrwRaw / 100) * 100;
      if (isEdit && editingItem) {
        const currentProfit = editingItem.targetSellPriceKrw - editingItem.purchasePriceKrw;
        const targetSellPriceKrw = Math.round((priceKrwRounded + (currentProfit || 40000)) / 100) * 100;
        setEditingItem({
          ...editingItem,
          purchasePriceUsd: String(numericValue),
          purchasePriceKrw: priceKrwRounded,
          targetSellPriceKrw: targetSellPriceKrw
        });
      } else {
        setNewItem({
          ...newItem,
          priceUsd: numericValue,
          priceKrw: priceKrwRounded
        });
      }
    } else {
      const priceKrwRounded = Math.round(numericValue / 100) * 100;
      const priceUsd = Math.round((priceKrwRounded / USD_TO_KRW) * 100) / 100;
      if (isEdit && editingItem) {
        const currentProfit = editingItem.targetSellPriceKrw - editingItem.purchasePriceKrw;
        const targetSellPriceKrw = Math.round((priceKrwRounded + (currentProfit || 40000)) / 100) * 100;
        setEditingItem({
          ...editingItem,
          purchasePriceKrw: priceKrwRounded,
          purchasePriceUsd: String(priceUsd),
          targetSellPriceKrw: targetSellPriceKrw
        });
      } else {
        setNewItem({
          ...newItem,
          priceKrw: priceKrwRounded,
          priceUsd: priceUsd
        });
      }
    }
  };

  useEffect(() => {
    if (isAddDialogOpen) {
      setInputValue("");
    }
  }, [isAddDialogOpen]);

  const displayValue = (isEdit = false) => {
    if (inputValue.endsWith(".")) return inputValue;
    
    // If user is currently typing, show the raw input value
    if (inputValue !== "") return inputValue.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    const val = isEdit && editingItem 
      ? (currency === "KRW" ? editingItem.purchasePriceKrw : parseFloat(editingItem.purchasePriceUsd))
      : (currency === "KRW" ? newItem.priceKrw : newItem.priceUsd);
    
    if (val === 0) return "";
    
    return val.toLocaleString(undefined, { 
      maximumFractionDigits: currency === "USD" ? 2 : 0 
    });
  };

  const { data: items = [], isLoading } = useQuery<ResellItem[]>({
    queryKey: ["/api/resell"],
  });

  const { toast } = useToast();
  const [lang] = useState<"ko" | "en">("ko");

  const filteredItems = items.filter(item => 
    activeTab === "active" ? item.status !== "sold" : item.status === "sold"
  );

  const createMutation = useMutation({
    mutationFn: async (item: typeof newItem) => {
      const priceKrw = item.priceKrw;
      // Target profit is only added if 'purchase' is in the name or we assume it's a purchase intent
      // User requested: "구매"라는 단어가 들어가야 +4만원을 해야지. 가격 그대로, target은 +0원
      const isPurchase = item.itemName.includes("구매") || item.itemName.toLowerCase().includes("purchase");
      const profit = isPurchase ? item.targetProfit : 0;
      const targetPriceKrw = Math.round((priceKrw + profit) / 100) * 100;
      
      const response = await apiRequest("POST", "/api/resell", {
        itemName: item.itemName,
        quantity: item.quantity,
        purchasePriceUsd: String(item.priceUsd),
        purchasePriceKrw: priceKrw,
        targetSellPriceKrw: targetPriceKrw,
        status: "hold",
        purchaseDate: new Date(),
        isSold: false,
        imageUrl: item.imageUrl,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      setIsAddDialogOpen(false);
      setNewItem({ itemName: "", quantity: 1, priceUsd: 0, priceKrw: 0, targetProfit: 40000, imageUrl: null });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (item: ResellItem) => {
      const response = await apiRequest("PATCH", `/api/resell/${item.id}`, item);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      setIsEditDialogOpen(false);
      setEditingItem(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/resell/${id}`);
      if (!response.ok) {
        throw new Error("Failed to delete item");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      setIsDetailsOpen(false);
      setSelectedItem(null);
      toast({
        title: lang === "ko" ? "성공" : "Success",
        description: lang === "ko" ? "항목이 삭제되었습니다." : "Item has been deleted.",
      });
    },
    onError: () => {
      toast({
        variant: "destructive",
        title: lang === "ko" ? "오류" : "Error",
        description: lang === "ko" ? "삭제에 실패했습니다." : "Failed to delete item.",
      });
    }
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await apiRequest("PATCH", `/api/resell/${id}/status`, { status });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
    },
  });

  const totalPotentialProfit = items.reduce((acc, item) => {
    if (item.status !== "sold") {
      return acc + (item.targetSellPriceKrw - item.purchasePriceKrw) * item.quantity;
    }
    return acc;
  }, 0);

  const totalInvestment = items.reduce((acc, item) => {
    if (item.status !== "sold") {
      return acc + (item.purchasePriceKrw * item.quantity);
    }
    return acc;
  }, 0);

  const [showProfitOnly, setShowProfitOnly] = useState(true);

  const [selectedItem, setSelectedItem] = useState<ResellItem | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [noteValue, setNoteValue] = useState("");

  const updateNoteMutation = useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      const response = await apiRequest("PATCH", `/api/resell/${id}/notes`, { notes });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
    },
  });

  const handleCardClick = (item: ResellItem) => {
    setSelectedItem(item);
    setNoteValue(item.notes || "");
    setIsDetailsOpen(true);
  };

  const handleStatusToggle = (item: ResellItem) => {
    const nextStatus = item.status === "hold" ? "selling" : item.status === "selling" ? "sold" : "hold";
    statusMutation.mutate({ id: item.id, status: nextStatus });
  };

  const handleSoldToggle = (item: ResellItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStatus = item.status === "sold" ? "hold" : "sold";
    statusMutation.mutate({ id: item.id, status: nextStatus });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "selling":
        return (
          <Badge 
            variant="default" 
            className="bg-emerald-500 text-white border-emerald-600 cursor-pointer"
            data-testid="badge-status-selling"
          >
            Sell Now
          </Badge>
        );
      case "sold":
        return (
          <Badge 
            variant="secondary" 
            className="bg-blue-500 text-white border-blue-600 cursor-pointer"
            data-testid="badge-status-sold"
          >
            Sold
          </Badge>
        );
      default:
        return (
          <Badge 
            variant="secondary" 
            className="bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 cursor-pointer"
            data-testid="badge-status-hold"
          >
            Hold
          </Badge>
        );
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
              onClick={() => setActiveTab(activeTab === "active" ? "sold" : "active")}
            >
              {activeTab === "active" ? "Assets" : "Sold"}
            </motion.h1>
          </div>
        </div>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glassmorphism px-4 py-2.5 rounded-xl cursor-pointer hover:bg-white/10 transition-all border border-gray-100/50 dark:border-white/5 shrink-0"
          data-testid="widget-total-profit"
          onClick={() => setShowProfitOnly(!showProfitOnly)}
        >
          <div className="flex flex-col items-end">
            <p className="text-[9px] text-muted-foreground mb-0.5 uppercase tracking-wider font-bold">
              {showProfitOnly ? "Profit" : "Invest"}
            </p>
            <AnimatePresence mode="wait">
              <motion.p
                key={showProfitOnly ? "profit" : "investment"}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className={`text-lg font-bold font-mono ${showProfitOnly ? "rainbow-gradient-text" : "text-blue-500"}`}
                data-testid="text-total-stats"
              >
                {formatNumber(showProfitOnly ? totalPotentialProfit : totalInvestment)} <span className="text-[10px] font-sans font-normal opacity-70">원</span>
              </motion.p>
            </AnimatePresence>
          </div>
        </motion.div>
      </header>

      <main className="pb-24 px-6 max-w-5xl mx-auto pt-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex gap-4">
            <Button 
              variant={activeTab === "active" ? "default" : "ghost"}
              onClick={() => setActiveTab("active")}
              className={activeTab === "active" ? "rainbow-gradient-bg border-0 text-white" : ""}
            >
              Active
            </Button>
            <Button 
              variant={activeTab === "sold" ? "default" : "ghost"}
              onClick={() => setActiveTab("sold")}
              className={activeTab === "sold" ? "bg-blue-500 hover:bg-blue-600 text-white" : ""}
            >
              Sold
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
        ) : filteredItems.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <p className="text-muted-foreground text-lg mb-4">
              {activeTab === "active" ? "No resell items yet" : "No sold items yet"}
            </p>
            <p className="text-sm text-muted-foreground/60">
              {activeTab === "active" ? "Add items from the main page or use the + button below" : "Items you mark as sold will appear here"}
            </p>
          </motion.div>
        ) : (
          <div className={viewMode === "list" ? "space-y-2" : "space-y-4"}>
            <AnimatePresence mode="popLayout">
              {filteredItems.map((item, index) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: index * 0.05 }}
                  className={`${viewMode === "list" ? "glassmorphism hover:bg-gray-50/50 dark:hover:bg-gray-800/30" : "floating-card"} group cursor-pointer overflow-visible`}
                  data-testid={`card-resell-item-${item.id}`}
                  onClick={() => handleCardClick(item)}
                >
                  <div className={viewMode === "list" 
                    ? "flex items-center gap-4 px-4 py-3" 
                    : "flex flex-col md:flex-row md:items-center gap-4 md:gap-6 p-5"}>
                    
                    <div className="flex-1 min-w-0">
                      {item.imageUrl && (
                        <div className="w-full h-32 mb-3 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                          <img src={item.imageUrl} alt={item.itemName} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <h3 className={`${viewMode === "list" ? "text-sm" : "text-lg"} font-semibold text-foreground truncate`} data-testid={`text-item-name-${item.id}`}>
                        {item.itemName}
                      </h3>
                      {viewMode === "card" && (
                        <Badge variant="secondary" className="mt-1 text-xs" data-testid={`badge-quantity-${item.id}`}>
                          {item.quantity} unit{item.quantity > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>

                    {viewMode === "list" && (
                      <div className="w-16 text-center">
                        <span className="text-xs text-muted-foreground">{item.quantity}개</span>
                      </div>
                    )}

                    <div className={viewMode === "list" ? "w-32 text-right" : "flex flex-col items-start md:items-center"}>
                      {viewMode === "card" && <span className="text-xs text-muted-foreground mb-1">Purchase Price</span>}
                      <div className={`flex items-center ${viewMode === "list" ? "justify-end text-xs" : "gap-2 font-mono"}`} data-testid={`text-purchase-price-${item.id}`}>
                        <span className="text-foreground">${formatNumber(parseFloat(item.purchasePriceUsd))}</span>
                        {viewMode === "card" && <ArrowRight className="w-3 h-3 text-muted-foreground" />}
                        {viewMode === "card" && <span className="text-muted-foreground">{formatNumber(item.purchasePriceKrw)}원</span>}
                      </div>
                    </div>

                    <div className={viewMode === "list" ? "w-32 text-right" : "flex flex-col items-start md:items-center"}>
                      {viewMode === "card" && <span className="text-xs text-muted-foreground mb-1">Target Sell Price</span>}
                      <span className={`font-semibold text-emerald-600 dark:text-emerald-400 font-mono ${viewMode === "list" ? "text-sm" : "text-lg"}`} data-testid={`text-target-price-${item.id}`}>
                        {formatNumber(item.targetSellPriceKrw)}원
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusToggle(item);
                        }}
                        className="cursor-pointer"
                        data-testid={`button-status-toggle-${item.id}`}
                      >
                        {viewMode === "list" 
                          ? <div className={`w-2 h-2 rounded-full ${item.status === 'selling' ? 'bg-emerald-500' : item.status === 'sold' ? 'bg-blue-500' : 'bg-gray-300'}`} />
                          : getStatusBadge(item.status)}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`rounded-full transition-all ${viewMode === "list" ? "h-8 w-8" : ""} ${item.status === 'sold' ? 'text-blue-500 bg-blue-500/10' : 'text-muted-foreground hover:text-blue-500 hover:bg-blue-500/5'}`}
                        onClick={(e) => handleSoldToggle(item, e)}
                        data-testid={`button-sold-check-${item.id}`}
                      >
                        {item.status === 'sold' ? <CheckCircle2 className={viewMode === "list" ? "w-4 h-4" : "w-6 h-6"} /> : <Circle className={viewMode === "list" ? "w-4 h-4" : "w-6 h-6"} />}
                      </Button>
                    </div>

                    {viewMode === "card" && (
                      <div className="text-sm text-muted-foreground font-mono whitespace-nowrap" data-testid={`text-purchase-date-${item.id}`}>
                        {formatDate(item.purchaseDate)}
                      </div>
                    )}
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
            data-testid="button-add-item"
          >
            <Plus className="w-6 h-6" />
          </motion.button>
        </DialogTrigger>
        <DialogContent className="glassmorphism border-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Add New Item</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newItem.itemName && (newItem.priceUsd > 0 || newItem.priceKrw > 0)) {
                createMutation.mutate(newItem);
              }
            }}
            className="space-y-4 pt-4"
          >
            <div className="space-y-2">
              <Label htmlFor="itemName">Item Name</Label>
              <Input
                id="itemName"
                value={newItem.itemName}
                onChange={(e) => setNewItem({ ...newItem, itemName: e.target.value })}
                placeholder="e.g., Marshall Speaker"
                data-testid="input-item-name"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quantity">Quantity</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="1"
                  value={newItem.quantity}
                  onChange={(e) => setNewItem({ ...newItem, quantity: parseInt(e.target.value) || 1 })}
                  data-testid="input-quantity"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="price">{currency === "KRW" ? "Price (KRW)" : "Price (USD)"}</Label>
                  <Button 
                    type="button" 
                    variant="ghost" 
                    size="sm" 
                    className="h-6 px-2 text-[10px]"
                    onClick={() => setCurrency(currency === "KRW" ? "USD" : "KRW")}
                  >
                    Switch to {currency === "KRW" ? "USD" : "KRW"}
                  </Button>
                </div>
                <Input
                  id="price"
                  type="text"
                  inputMode="decimal"
                  value={displayValue()}
                  onChange={(e) => {
                    const val = e.target.value.replace(/,/g, "");
                    if (val === "" || /^\d*\.?\d*$/.test(val)) {
                      handlePriceChange(val);
                    }
                  }}
                  placeholder={currency === "KRW" ? "218,700" : "162"}
                  data-testid="input-price"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Item Image (Optional)</Label>
              <div className="flex flex-col gap-2">
                {newItem.imageUrl && (
                  <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                    <img src={newItem.imageUrl} className="w-full h-full object-cover" />
                    <Button 
                      type="button"
                      variant="destructive" 
                      size="icon" 
                      className="absolute top-2 right-2 h-8 w-8 rounded-full"
                      onClick={() => setNewItem({ ...newItem, imageUrl: null })}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )}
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
                        setNewItem({ ...newItem, imageUrl });
                      }
                    }
                  }}
                  buttonClassName="w-full h-10 border-dashed border-2 hover:border-primary/50"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {newItem.imageUrl ? "Change Image" : "Upload Image"}
                </ObjectUploader>
              </div>
            </div>
            {(newItem.priceUsd > 0 || newItem.priceKrw > 0) && (
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{currency === "KRW" ? "USD Equivalent:" : "KRW Equivalent:"}</span>
                  <span className="font-mono">
                    {currency === "KRW" ? `$${formatNumber(newItem.priceUsd)}` : formatNumber(newItem.priceKrw)}
                  </span>
                </div>
                <div className="flex justify-between mt-1 items-center">
                  <span className="text-muted-foreground">Target Price (+{formatNumber(newItem.targetProfit)}):</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {formatNumber(newItem.priceKrw + newItem.targetProfit)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 rounded-full hover:bg-rose-500/10 hover:text-rose-500"
                      onClick={() => setNewItem({ ...newItem, targetProfit: 0 })}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setIsAddDialogOpen(false)}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 rainbow-gradient-bg text-white border-0"
                disabled={!newItem.itemName || (newItem.priceUsd <= 0 && newItem.priceKrw <= 0) || createMutation.isPending}
                data-testid="button-save"
              >
                {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Item"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="glassmorphism border-0">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-xl font-bold">{selectedItem?.itemName} Details</DialogTitle>
              <div className="flex items-center gap-2">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="rounded-full hover:bg-emerald-500/10 hover:text-emerald-500"
                  onClick={() => {
                    if (selectedItem) {
                      setEditingItem(selectedItem);
                      setInputValue(currency === "KRW" ? String(selectedItem.purchasePriceKrw) : selectedItem.purchasePriceUsd);
                      setIsEditDialogOpen(true);
                      setIsDetailsOpen(false);
                    }
                  }}
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="rounded-full hover:bg-rose-500/10 hover:text-rose-500"
                  onClick={() => {
                    if (selectedItem && window.confirm("Are you sure you want to delete this item?")) {
                      deleteMutation.mutate(selectedItem.id);
                      setIsDetailsOpen(false);
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                <p className="text-xs text-muted-foreground mb-1 font-medium">Quantity</p>
                <p className="text-lg font-bold">{selectedItem?.quantity} Units</p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                <p className="text-xs text-muted-foreground mb-1 font-medium">Status</p>
                <div className="flex items-center mt-1">
                  {selectedItem && getStatusBadge(selectedItem.status)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                <p className="text-xs text-muted-foreground mb-1 font-medium">Purchase Price</p>
                <p className="text-lg font-bold font-mono">{formatNumber(selectedItem?.purchasePriceKrw || 0)}원</p>
                <p className="text-xs text-muted-foreground font-mono">${formatNumber(parseFloat(selectedItem?.purchasePriceUsd || "0"))}</p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-1 font-medium">Target Profit</p>
                <p className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  +{formatNumber((selectedItem?.targetSellPriceKrw || 0) - (selectedItem?.purchasePriceKrw || 0))}원
                </p>
                <p className="text-xs text-muted-foreground font-mono">Total: {formatNumber(selectedItem?.targetSellPriceKrw || 0)}원</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Item Image</Label>
              <div className="flex flex-col gap-2">
                {selectedItem?.imageUrl && (
                  <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                    <img src={selectedItem.imageUrl} className="w-full h-full object-cover" />
                    <Button 
                      variant="destructive" 
                      size="icon" 
                      className="absolute top-2 right-2 h-8 w-8 rounded-full"
                      onClick={() => {
                        if (selectedItem) {
                          updateMutation.mutate({ ...selectedItem, imageUrl: null });
                        }
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )}
                <ObjectUploader
                  onGetUploadParameters={async (file) => ({
                    method: "PUT" as const,
                    url: "/api/uploads/supabase-uppy",
                    headers: { "Content-Type": file.type || "application/octet-stream" },
                  })}
                  onComplete={(result) => {
                    if (selectedItem && result.successful && result.successful.length > 0) {
                      const resBody = result.successful[0].response?.body as any;
                      const imageUrl = resBody?.uploadURL || result.successful[0].uploadURL?.split('?')[0];
                      if (imageUrl) {
                        updateMutation.mutate({ ...selectedItem, imageUrl });
                      }
                    }
                  }}
                  buttonClassName="w-full h-10 border-dashed border-2 hover:border-primary/50"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {selectedItem?.imageUrl ? "Change Image" : "Upload Image"}
                </ObjectUploader>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Notes / Additional Info</Label>
              <textarea
                className="w-full h-32 p-3 rounded-lg bg-white/50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                placeholder="Add purchase details, condition, or other notes..."
                value={noteValue}
                onChange={(e) => setNoteValue(e.target.value)}
              />
            </div>
            <Button 
              className="w-full rainbow-gradient-bg text-white border-0"
              onClick={() => {
                if (selectedItem) {
                  updateNoteMutation.mutate({ id: selectedItem.id, notes: noteValue });
                  setIsDetailsOpen(false);
                }
              }}
              disabled={updateNoteMutation.isPending}
            >
              {updateNoteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Notes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="glassmorphism border-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Edit Item</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingItem) {
                updateMutation.mutate(editingItem);
              }
            }}
            className="space-y-4 pt-4"
          >
            <div className="space-y-2">
              <Label htmlFor="editItemName">Item Name</Label>
              <Input
                id="editItemName"
                value={editingItem?.itemName || ""}
                onChange={(e) => editingItem && setEditingItem({ ...editingItem, itemName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="editQuantity">Quantity</Label>
                <Input
                  id="editQuantity"
                  type="number"
                  min="1"
                  value={editingItem?.quantity || 1}
                  onChange={(e) => editingItem && setEditingItem({ ...editingItem, quantity: parseInt(e.target.value) || 1 })}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="editPrice">{currency === "KRW" ? "Price (KRW)" : "Price (USD)"}</Label>
                </div>
                <Input
                  id="editPrice"
                  type="text"
                  inputMode="decimal"
                  value={displayValue(true)}
                  onChange={(e) => {
                    const val = e.target.value.replace(/,/g, "");
                    if (val === "" || /^\d*\.?\d*$/.test(val)) {
                      handlePriceChange(val, true);
                    }
                  }}
                />
              </div>
            </div>
            <div className="space-y-3">
              <Label>Target Profit Adjust (+/- 10,000원)</Label>
              <div className="flex items-center gap-4 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="rounded-full h-10 w-10 shrink-0"
                  onClick={() => {
                    if (editingItem) {
                      setEditingItem({
                        ...editingItem,
                        targetSellPriceKrw: editingItem.targetSellPriceKrw - 10000
                      });
                    }
                  }}
                >
                  <Minus className="w-4 h-4" />
                </Button>
                
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-tighter mb-1">Target Profit</p>
                  <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    +{formatNumber((editingItem?.targetSellPriceKrw || 0) - (editingItem?.purchasePriceKrw || 0))}원
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    Total: {formatNumber(editingItem?.targetSellPriceKrw || 0)}원
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="rounded-full h-10 w-10 shrink-0"
                  onClick={() => {
                    if (editingItem) {
                      setEditingItem({
                        ...editingItem,
                        targetSellPriceKrw: editingItem.targetSellPriceKrw + 10000
                      });
                    }
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setIsEditDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 rainbow-gradient-bg text-white border-0"
                disabled={updateMutation.isPending}
              >
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}