import { Switch, Route, Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { Home } from "@/pages/Home";
import { AddMeal } from "@/pages/AddMeal";
import { Stats } from "@/pages/Stats";
import { Profile } from "@/pages/Profile";
import { Templates } from "@/pages/Templates";
import { TabBar } from "@/components/TabBar";
import NotFound from "@/pages/not-found";

function AppContent() {
  return (
    <div className="min-h-dvh bg-background flex flex-col max-w-md mx-auto relative">
      <div className="flex-1 overflow-y-auto pb-20">
        <Router hook={useHashLocation}>
          <Switch>
            <Route path="/" component={Home} />
            <Route path="/add/:mealType?" component={AddMeal} />
            <Route path="/stats" component={Stats} />
            <Route path="/profile" component={Profile} />
            <Route path="/templates" component={Templates} />
            <Route component={NotFound} />
          </Switch>
        </Router>
      </div>
      <TabBar />
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}
