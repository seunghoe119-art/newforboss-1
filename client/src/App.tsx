import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Resell from "@/pages/resell";
import Basketball from "@/pages/basketball";
import BasketballTraining from "@/pages/basketball-training";
import MemoPage from "@/pages/memo";
import StudyPage from "@/pages/study";
import CalendarPage from "@/pages/calendar";
import DrillCounter from "@/pages/drill-counter";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/resell" component={Resell} />
      <Route path="/basketball" component={Basketball} />
      <Route path="/basketball/:category" component={BasketballTraining} />
      <Route path="/memo" component={MemoPage} />
      <Route path="/study" component={StudyPage} />
      <Route path="/calendar" component={CalendarPage} />
      <Route path="/drill">
        {(props) => <DrillCounter />}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
