import { useLocation } from "wouter";
import { Home, BarChart2, User, PlusCircle } from "lucide-react";

const tabs = [
  { path: "/", label: "Главная", icon: Home },
  { path: "/stats", label: "Статистика", icon: BarChart2 },
  { path: "/profile", label: "Профиль", icon: User },
];

export function TabBar() {
  const [location, navigate] = useLocation();

  return (
    <div
      className="tab-bar fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-background/95 backdrop-blur-md border-t border-border z-50"
      style={{ boxShadow: "0 -1px 0 0 hsl(var(--border))" }}
    >
      <div className="flex items-center justify-around px-2 pt-2">
        {tabs.map((tab, i) => {
          if (i === 1) {
            // Center: add button
            return [
              <button
                key="stats"
                onClick={() => navigate(tab.path)}
                className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                  location === tab.path
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`tab-${tab.label}`}
              >
                <tab.icon size={22} />
                <span className="text-[10px] font-medium">{tab.label}</span>
              </button>,
              <button
                key="add"
                onClick={() => navigate("/add")}
                className="flex flex-col items-center gap-0.5 -mt-5 px-4 py-1.5"
                data-testid="tab-add"
              >
                <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/40">
                  <PlusCircle size={28} className="text-primary-foreground" />
                </div>
                <span className="text-[10px] font-medium text-muted-foreground mt-0.5">Добавить</span>
              </button>,
            ];
          }
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                location === tab.path
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`tab-${tab.label}`}
            >
              <tab.icon size={22} />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
