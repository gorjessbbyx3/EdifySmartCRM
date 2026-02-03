import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import Dashboard from "@/pages/dashboard";
import Leads from "@/pages/leads";
import LeadDetail from "@/pages/lead-detail";
import Clients from "@/pages/clients";
import ClientDetail from "@/pages/client-detail";
import Assets from "@/pages/assets";
import Agents from "@/pages/agents";
import AgentDetail from "@/pages/agent-detail";
import Events from "@/pages/events";
import Analytics from "@/pages/analytics";
import External from "@/pages/external";
import Conversations from "@/pages/conversations";
import Config from "@/pages/config";
import Settings from "@/pages/settings";
import Nurturing from "@/pages/nurturing";
import SampleSites from "@/pages/sample-sites";
import ApprovalQueue from "@/pages/approval-queue";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/leads" component={Leads} />
      <Route path="/leads/:id" component={LeadDetail} />
      <Route path="/clients" component={Clients} />
      <Route path="/clients/:id" component={ClientDetail} />
      <Route path="/assets" component={Assets} />
      <Route path="/agents" component={Agents} />
      <Route path="/agents/:id" component={AgentDetail} />
      <Route path="/events" component={Events} />
      <Route path="/analytics" component={Analytics} />
      <Route path="/external" component={External} />
      <Route path="/conversations" component={Conversations} />
      <Route path="/config" component={Config} />
      <Route path="/settings" component={Settings} />
      <Route path="/nurturing" component={Nurturing} />
      <Route path="/sample-sites" component={SampleSites} />
      <Route path="/approval-queue" component={ApprovalQueue} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3.5rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="crm-ui-theme">
        <TooltipProvider>
          <SidebarProvider style={style as React.CSSProperties}>
            <div className="flex h-screen w-full overflow-hidden">
              <AppSidebar />
              <div className="flex flex-col flex-1 min-w-0">
                <header className="flex items-center justify-between gap-2 px-4 py-2 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
                  <SidebarTrigger data-testid="button-sidebar-toggle" />
                  <ThemeToggle />
                </header>
                <main className="flex-1 overflow-auto">
                  <Router />
                </main>
              </div>
            </div>
          </SidebarProvider>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
